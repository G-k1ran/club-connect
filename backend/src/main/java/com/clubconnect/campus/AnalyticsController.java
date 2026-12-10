package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/v1/analytics")
class AnalyticsController {
    private final CampusService campus;
    private final JdbcClient sql;

    AnalyticsController(CampusService campus,JdbcClient sql){this.campus=campus;this.sql=sql;}

    @GetMapping("/management")
    Report management(@AuthenticationPrincipal Jwt jwt,@RequestParam(required=false) LocalDate from,
                      @RequestParam(required=false) LocalDate to,@RequestParam(required=false) UUID club) {
        var actor=campus.account(jwt.getSubject());
        boolean admin=actor.getRole()==Account.Role.SUPER_ADMIN;
        if(actor.getRole()==Account.Role.STUDENT)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Management access is required.");
        DateRange range=range(from,to);
        var rows=sql.sql("""
                select date_trunc('week',e.starts_at at time zone 'Asia/Kolkata')::date as week,
                   count(*) as events,sum((select count(*) from registrations r where r.event_id=e.id and r.status='REGISTERED')) as registrations,
                   sum((select count(*) from attendance_records a where a.event_id=e.id)) as attendance
                from events e where e.institution_id=:i and e.starts_at>=:f and e.starts_at<:t
                  and e.status in ('PUBLISHED','ONGOING','COMPLETED')
                  and (cast(:club as uuid) is null or e.club_id=:club)
                  and (:admin or exists(select 1 from club_assignments a where a.club_id=e.club_id and a.account_id=:a))
                group by 1 order by 1
                """).param("i",actor.getInstitutionId()).param("f",range.from()).param("t",range.to()).param("club",club)
                .param("admin",admin).param("a",actor.getId()).query(Week.class).list();
        return new Report(rows.stream().mapToLong(Week::events).sum(),rows.stream().mapToLong(Week::registrations).sum(),
                rows.stream().mapToLong(Week::attendance).sum(),rows);
    }

    @GetMapping("/student")
    List<PointsWeek> student(@AuthenticationPrincipal Jwt jwt,@RequestParam(required=false) LocalDate from,
                            @RequestParam(required=false) LocalDate to) {
        var actor=campus.account(jwt.getSubject());
        if(actor.getRole()!=Account.Role.STUDENT)throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Student access is required.");
        DateRange range=range(from,to);
        return sql.sql("""
                select date_trunc('week',p.created_at at time zone 'Asia/Kolkata')::date as week,sum(p.points) as points
                from point_transactions p where p.account_id=:a and p.created_at>=:f and p.created_at<:t
                group by 1 order by 1
                """).param("a",actor.getId()).param("f",range.from()).param("t",range.to()).query(PointsWeek.class).list();
    }

    private DateRange range(LocalDate from,LocalDate to){
        ZoneId zone=ZoneId.of("Asia/Kolkata");
        LocalDate last=to==null?LocalDate.now(zone).plusDays(30):to;
        LocalDate first=from==null?last.minusDays(120):from;
        if(first.isAfter(last)||ChronoUnit.DAYS.between(first,last)>366)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a date range of 366 days or fewer.");
        return new DateRange(first.atStartOfDay(zone).toOffsetDateTime(),last.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
    }

    record DateRange(OffsetDateTime from,OffsetDateTime to) {}
    record Week(LocalDate week,long events,long registrations,long attendance) {}
    record PointsWeek(LocalDate week,long points) {}
    record Report(long events,long registrations,long attendance,List<Week> weeks) {}
}
