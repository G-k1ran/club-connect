package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.qrcode.QRCodeWriter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;

@Service
class AttendanceService {
    private final JdbcClient sql;
    private final byte[] signingSecret;
    private final String origin;
    private final int lifetime;
    private final com.clubconnect.notifications.LiveNotifications live;

    AttendanceService(JdbcClient sql, com.clubconnect.notifications.LiveNotifications live, @Value("${clubconnect.jwt-secret}") String secret,
                      @Value("${clubconnect.public-url}") String origin,
                      @Value("${ATTENDANCE_TOKEN_SECONDS:60}") int lifetime) {
        this.sql=sql;
        this.live=live;
        this.signingSecret=secret.getBytes(StandardCharsets.UTF_8);
        this.origin=origin.replaceAll("/$","");
        if (lifetime < 15 || lifetime > 180) throw new IllegalArgumentException("QR lifetime must be 15 to 180 seconds.");
        this.lifetime=lifetime;
    }

    @Transactional
    AttendanceCode open(Account actor, UUID eventId) {
        var event=lockEvent(actor,eventId);
        requireManager(actor,event);
        var now=OffsetDateTime.now();
        boolean published="PUBLISHED".equals(event.status()) || "ONGOING".equals(event.status());
        if (!published || now.isBefore(event.startsAt()) || !now.isBefore(event.endsAt()))
            throw error(HttpStatus.CONFLICT,"Attendance can open during the scheduled event.");
        var id=active(eventId).orElseGet(()->{
            UUID created=UUID.randomUUID();
            sql.sql("insert into attendance_sessions(id,event_id,opened_by) values(:s,:e,:a)")
                    .param("s",created).param("e",eventId).param("a",actor.getId()).update();
            audit(actor,eventId,"ATTENDANCE_OPENED");
            return created;
        });
        sql.sql("update events set status='ONGOING' where id=:id").param("id",eventId).update();
        long expires=Instant.now().getEpochSecond()+lifetime;
        String payload=id+"."+expires;
        String token=payload+"."+Base64.getUrlEncoder().withoutPadding().encodeToString(sign(payload));
        return new AttendanceCode(token,Instant.ofEpochSecond(expires),image(origin+"/check-in#token="+token));
    }

    @Transactional
    void close(Account actor, UUID eventId) {
        var event=lockEvent(actor,eventId);
        requireManager(actor,event);
        closeSession(actor,eventId);
    }

    @Transactional
    void checkIn(Account student, String token) {
        if (student.getRole()!=Account.Role.STUDENT)
            throw error(HttpStatus.FORBIDDEN,"Only students can check in.");
        var session=validSession(token);
        UUID eventId=sql.sql("select event_id from attendance_sessions where id=:id")
                .param("id",session).query(UUID.class).optional()
                .orElseThrow(()->error(HttpStatus.BAD_REQUEST,"This attendance code is unavailable."));
        var event=lockEvent(student,eventId);
        if (!"ONGOING".equals(event.status()) || !event.endsAt().isAfter(OffsetDateTime.now())
                || !active(eventId).filter(session::equals).isPresent())
            throw error(HttpStatus.CONFLICT,"Attendance is closed.");
        add(eventId,student.getId(),session,"QR");
    }

    @Transactional
    void manual(Account actor, UUID eventId, UUID student) {
        var event=lockEvent(actor,eventId);
        requireManager(actor,event);
        UUID session=active(eventId).orElseThrow(()->error(HttpStatus.CONFLICT,"Open attendance first."));
        add(eventId,student,session,"MANUAL");
        audit(actor,eventId,"ATTENDANCE_MARKED_MANUALLY");
    }

    @Transactional
    void complete(Account actor, UUID eventId) {
        var event=lockEvent(actor,eventId);
        requireManager(actor,event);
        if ("COMPLETED".equals(event.status())) return;
        if (!"ONGOING".equals(event.status()) &&
                !("PUBLISHED".equals(event.status()) && OffsetDateTime.now().isAfter(event.endsAt())))
            throw error(HttpStatus.CONFLICT,"Start or finish the scheduled event before completing it.");
        closeSession(actor,eventId);
        sql.sql("update events set status='COMPLETED' where id=:id").param("id",eventId).update();
        sql.sql("""
                insert into point_transactions(event_id,account_id,points)
                select a.event_id,a.account_id,e.points from attendance_records a join events e on e.id=a.event_id
                where e.id=:e and e.points>0 on conflict do nothing
                """).param("e",eventId).update();
        if (event.certificate()) {
            var attendees=sql.sql("select account_id from attendance_records where event_id=:e")
                    .param("e",eventId).query(UUID.class).list();
            for (UUID attendee:attendees) {
                sql.sql("insert into certificates(id,event_id,account_id) values(:id,:e,:a) on conflict do nothing")
                        .param("id",UUID.randomUUID()).param("e",eventId).param("a",attendee).update();
                live.create(attendee,"Your certificate for "+event.title()+" is available.");
            }
        }
        audit(actor,eventId,"EVENT_COMPLETED");
    }

    List<RosterEntry> roster(Account actor,UUID eventId) {
        var event=sql.sql("select id,club_id,title,starts_at,ends_at,status,certificate from events where id=:id and institution_id=:i")
                .param("id",eventId).param("i",actor.getInstitutionId()).query(AttendanceEvent.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Event not found."));
        requireManager(actor,event);
        return sql.sql("""
                select r.account_id,a.display_name,att.checked_in_at from registrations r join accounts a on a.id=r.account_id
                left join attendance_records att on att.event_id=r.event_id and att.account_id=r.account_id
                where r.event_id=:e and r.status='REGISTERED' order by a.display_name,a.id
                """).param("e",eventId).query(RosterEntry.class).list();
    }

    List<Participation> participation(Account user) {
        return sql.sql("""
                select e.id as event_id,e.title,e.status,a.checked_in_at,coalesce(p.points,0) as points
                from attendance_records a join events e on e.id=a.event_id
                left join point_transactions p on p.event_id=a.event_id and p.account_id=a.account_id
                where a.account_id=:a order by a.checked_in_at desc limit 100
                """).param("a",user.getId()).query(Participation.class).list();
    }

    long points(Account user) {
        return sql.sql("select coalesce(sum(points),0) from point_transactions where account_id=:a")
                .param("a",user.getId()).query(Long.class).single();
    }

    private AttendanceEvent lockEvent(Account actor,UUID eventId) {
        return sql.sql("""
                select id,club_id,title,starts_at,ends_at,status,certificate from events
                where id=:id and institution_id=:i for update
                """).param("id",eventId).param("i",actor.getInstitutionId()).query(AttendanceEvent.class)
                .optional().orElseThrow(()->error(HttpStatus.NOT_FOUND,"Event not found."));
    }

    private void requireManager(Account actor, AttendanceEvent event) {
        if (actor.getRole()!=Account.Role.CLUB_HEAD || !sql.sql("""
                select exists(select 1 from club_assignments where club_id=:c and account_id=:a and institution_id=:i)
                """).param("c",event.clubId()).param("a",actor.getId()).param("i",actor.getInstitutionId()).query(Boolean.class).single())
            throw error(HttpStatus.FORBIDDEN,"Only an assigned club head can manage attendance.");
    }

    private void add(UUID event, UUID account, UUID session, String method) {
        boolean registered=sql.sql("select exists(select 1 from registrations where event_id=:e and account_id=:a and status='REGISTERED')")
                .param("e",event).param("a",account).query(Boolean.class).single();
        if (!registered) throw error(HttpStatus.FORBIDDEN,"A confirmed registration is required.");
        int updated=sql.sql("""
                insert into attendance_records(event_id,account_id,session_id,method) values(:e,:a,:s,:m) on conflict do nothing
                """).param("e",event).param("a",account).param("s",session).param("m",method).update();
        if (updated==0) throw error(HttpStatus.CONFLICT,"Attendance is already recorded.");
    }

    private Optional<UUID> active(UUID event) {
        return sql.sql("select id from attendance_sessions where event_id=:e and closed_at is null")
                .param("e",event).query(UUID.class).optional();
    }

    private void closeSession(Account actor, UUID event) {
        if (sql.sql("update attendance_sessions set closed_at=now() where event_id=:e and closed_at is null")
                .param("e",event).update()>0) audit(actor,event,"ATTENDANCE_CLOSED");
    }

    private UUID validSession(String token) {
        try {
            String[] fields=token.split("\\.",-1);
            if (fields.length!=3 || !MessageDigest.isEqual(sign(fields[0]+"."+fields[1]),Base64.getUrlDecoder().decode(fields[2])))
                throw error(HttpStatus.BAD_REQUEST,"Invalid attendance code.");
            if (Long.parseLong(fields[1])<=Instant.now().getEpochSecond())
                throw error(HttpStatus.BAD_REQUEST,"Attendance code expired. Ask for a fresh code.");
            return UUID.fromString(fields[0]);
        } catch (IllegalArgumentException malformed) { throw error(HttpStatus.BAD_REQUEST,"Invalid attendance code."); }
    }

    private byte[] sign(String payload) {
        try {
            Mac mac=Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingSecret,"HmacSHA256"));
            return mac.doFinal(("club-connect-attendance:"+payload).getBytes(StandardCharsets.UTF_8));
        } catch (java.security.GeneralSecurityException error) { throw new IllegalStateException(error); }
    }

    static String image(String url) {
        try {
            var matrix=new QRCodeWriter().encode(url,BarcodeFormat.QR_CODE,236,236);
            var output=new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix,"PNG",output);
            return Base64.getEncoder().encodeToString(output.toByteArray());
        } catch (Exception error) { throw new IllegalStateException("QR generation failed",error); }
    }

    private void audit(Account actor,UUID event,String action) {
        sql.sql("insert into audit_logs(id,institution_id,actor_id,action,target_id,request_id) values(:id,:i,:a,:s,:e,:requestId)")
                .param("id",UUID.randomUUID()).param("i",actor.getInstitutionId()).param("a",actor.getId())
                .param("s",action).param("e",event).param("requestId",org.slf4j.MDC.get("requestId")).update();
    }

    private static ResponseStatusException error(HttpStatus code,String reason) { return new ResponseStatusException(code,reason); }
    record AttendanceCode(String token,Instant expiresAt,String image) {}
    record AttendanceEvent(UUID id,UUID clubId,String title,OffsetDateTime startsAt,OffsetDateTime endsAt,String status,boolean certificate) {}
    record RosterEntry(UUID accountId,String displayName,OffsetDateTime checkedInAt) {}
    record Participation(UUID eventId,String title,String status,OffsetDateTime checkedInAt,int points) {}
}
