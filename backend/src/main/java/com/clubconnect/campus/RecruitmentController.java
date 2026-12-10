package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.clubconnect.notifications.LiveNotifications;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.OffsetDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
class RecruitmentController {
    private final JdbcClient sql;
    private final CampusService campus;
    private final LiveNotifications notices;

    RecruitmentController(JdbcClient sql,CampusService campus,LiveNotifications notices) {this.sql=sql;this.campus=campus;this.notices=notices;}

    @GetMapping("/public/{institution}/recruitment")
    List<Opportunity> open(@PathVariable String institution) {return opportunities(campus.institution(institution),null);}

    @GetMapping("/management/recruitment")
    List<Opportunity> managed(@AuthenticationPrincipal Jwt jwt) {
        var actor=campus.account(jwt.getSubject());
        if(actor.getRole()!=Account.Role.CLUB_HEAD)throw error(HttpStatus.FORBIDDEN,"Club-head access is required.");
        return opportunities(actor.getInstitutionId(),actor.getId());
    }

    private List<Opportunity> opportunities(UUID institution,UUID head) {
        return sql.sql("""
                select o.id,o.club_id,c.name as club_name,o.title,o.description,o.skills,o.eligibility,o.questions,o.vacancies,o.deadline
                from recruitment_opportunities o join clubs c on c.id=o.club_id where o.institution_id=:i
                and ((cast(:head as uuid) is null and o.deadline>now()) or exists(
                select 1 from club_assignments a where a.club_id=o.club_id and a.account_id=:head))
                order by o.deadline,id limit 100
                """).param("i",institution).param("head",head).query(Opportunity.class).list();
    }

    @PostMapping("/management/recruitment")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> create(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Opening input) {
        var actor=campus.account(jwt.getSubject());
        campus.assigned(actor,input.clubId(),Account.Role.CLUB_HEAD);
        UUID id=UUID.randomUUID();
        sql.sql("""
                insert into recruitment_opportunities(id,institution_id,club_id,title,description,skills,eligibility,questions,vacancies,deadline)
                values(:id,:i,:c,:t,:d,:s,:e,:q,:v,:until)
                """).param("id",id).param("i",actor.getInstitutionId()).param("c",input.clubId()).param("t",input.title())
                .param("d",input.description()).param("s",input.skills()).param("e",input.eligibility()).param("q",input.questions())
                .param("v",input.vacancies()).param("until",input.deadline()).update();
        return Map.of("id",id);
    }

    @PostMapping("/recruitment/{id}/applications")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> submit(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody Submission input) {
        var actor=campus.account(jwt.getSubject());
        if(actor.getRole()!=Account.Role.STUDENT)throw error(HttpStatus.FORBIDDEN,"Student access is required.");
        UUID application=UUID.randomUUID();
        int saved=sql.sql("""
                insert into recruitment_applications(id,institution_id,opportunity_id,account_id,answers,status)
                select :id,o.institution_id,o.id,:a,:answers,'SUBMITTED' from recruitment_opportunities o
                where o.id=:o and o.institution_id=:i and o.deadline>now()
                on conflict(opportunity_id,account_id) do nothing
                """).param("id",application).param("a",actor.getId()).param("answers",input.answers()).param("o",id)
                .param("i",actor.getInstitutionId()).update();
        if(saved==0)throw error(HttpStatus.CONFLICT,"Recruitment is closed or you already applied.");
        return Map.of("id",application);
    }

    @GetMapping("/me/recruitment")
    List<StudentApplication> mine(@AuthenticationPrincipal Jwt jwt) {
        var actor=campus.account(jwt.getSubject());
        return sql.sql("""
                select a.id,o.title,a.status,a.interview_at,a.interview_location
                from recruitment_applications a join recruitment_opportunities o on o.id=a.opportunity_id
                where a.account_id=:a order by a.created_at desc
                """).param("a",actor.getId()).query(StudentApplication.class).list();
    }

    @PostMapping("/me/recruitment/{id}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdraw(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) {
        var actor=campus.account(jwt.getSubject());
        if(sql.sql("""
                update recruitment_applications set status='WITHDRAWN' where id=:id and account_id=:a
                and status in ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','INTERVIEW_SCHEDULED')
                """).param("id",id).param("a",actor.getId()).update()==0)
            throw error(HttpStatus.CONFLICT,"This application cannot be withdrawn.");
    }

    @GetMapping("/management/recruitment/{id}/applications")
    List<ReviewApplication> review(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) {
        var actor=campus.account(jwt.getSubject());
        var opening=scope(actor,id,false);
        return sql.sql("""
                select a.id,u.display_name,a.answers,a.status,a.review_note,a.interview_at,a.interview_location
                from recruitment_applications a join accounts u on u.id=a.account_id
                where a.opportunity_id=:o order by a.created_at limit 100
                """).param("o",opening.id()).query(ReviewApplication.class).list();
    }

    @PostMapping("/management/recruitment/{id}/applications/{application}/decision")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void decide(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@PathVariable UUID application,@Valid @RequestBody Decision input) {
        var opening=scope(campus.account(jwt.getSubject()),id,true);
        var current=sql.sql("select account_id,status from recruitment_applications where id=:a and opportunity_id=:o for update")
                .param("a",application).param("o",id).query(Current.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Application not found."));
        boolean valid=switch(current.status()){
            case "SUBMITTED" -> Set.of("UNDER_REVIEW","REJECTED").contains(input.status());
            case "UNDER_REVIEW" -> Set.of("SHORTLISTED","REJECTED").contains(input.status());
            case "SHORTLISTED" -> Set.of("INTERVIEW_SCHEDULED","SELECTED","REJECTED").contains(input.status());
            case "INTERVIEW_SCHEDULED" -> Set.of("INTERVIEW_SCHEDULED","SELECTED","REJECTED").contains(input.status());
            default -> false;
        };
        if(!valid)throw error(HttpStatus.CONFLICT,"This recruitment transition is unavailable.");
        if("INTERVIEW_SCHEDULED".equals(input.status())&&(input.interviewAt()==null||!input.interviewAt().isAfter(OffsetDateTime.now())
                ||input.interviewLocation()==null||input.interviewLocation().isBlank()))
            throw error(HttpStatus.BAD_REQUEST,"A future time and location are required.");
        if("SELECTED".equals(input.status())&&sql.sql("select count(*) from recruitment_applications where opportunity_id=:o and status='SELECTED'")
                .param("o",id).query(Long.class).single()>=opening.vacancies())
            throw error(HttpStatus.CONFLICT,"This opportunity has filled its vacancies.");
        sql.sql("""
                update recruitment_applications set status=:s,review_note=:n,
                interview_at=coalesce(:t,interview_at),interview_location=coalesce(:l,interview_location) where id=:id
                """).param("s",input.status()).param("n",input.note()).param("t",input.interviewAt())
                .param("l",input.interviewLocation()).param("id",application).update();
        notices.create(current.accountId(),"Your application for "+opening.title()+" is now "+input.status().toLowerCase(Locale.ROOT).replace('_',' ')+".");
    }

    private Scoped scope(Account actor,UUID id,boolean lock) {
        var opening=sql.sql("select id,club_id,title,vacancies from recruitment_opportunities where id=:id and institution_id=:i"+(lock?" for update":""))
                .param("id",id).param("i",actor.getInstitutionId()).query(Scoped.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Opportunity not found."));
        campus.assigned(actor,opening.clubId(),Account.Role.CLUB_HEAD);
        return opening;
    }

    private static ResponseStatusException error(HttpStatus status,String detail){return new ResponseStatusException(status,detail);}
    record Opening(@NotNull UUID clubId,@NotBlank @Size(max=120) String title,@NotBlank @Size(max=3000) String description,
                   @NotNull @Size(max=500) String skills,@NotNull @Size(max=500) String eligibility,
                   @NotNull @Size(max=1500) String questions,@Min(1) @Max(500) int vacancies,@NotNull @Future OffsetDateTime deadline) {}
    record Submission(@NotBlank @Size(max=4000) String answers) {}
    record Decision(@NotBlank @Pattern(regexp="UNDER_REVIEW|SHORTLISTED|INTERVIEW_SCHEDULED|SELECTED|REJECTED") String status,
                    @Size(max=1500) String note,OffsetDateTime interviewAt,@Size(max=200) String interviewLocation) {}
    record Opportunity(UUID id,UUID clubId,String clubName,String title,String description,String skills,String eligibility,String questions,int vacancies,OffsetDateTime deadline) {}
    record StudentApplication(UUID id,String title,String status,OffsetDateTime interviewAt,String interviewLocation) {}
    record ReviewApplication(UUID id,String displayName,String answers,String status,String reviewNote,OffsetDateTime interviewAt,String interviewLocation) {}
    record Scoped(UUID id,UUID clubId,String title,int vacancies) {}
    record Current(UUID accountId,String status) {}
}
