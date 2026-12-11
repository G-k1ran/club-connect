package com.clubconnect.campus;

import com.clubconnect.auth.Account;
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
@RequestMapping("/api/v1/admin")
class AdministrationController {
    private final CampusService campus;
    private final JdbcClient sql;

    AdministrationController(CampusService campus,JdbcClient sql) {this.campus=campus;this.sql=sql;}

    @GetMapping("/accounts")
    List<AccountRow> accounts(@AuthenticationPrincipal Jwt jwt) {
        Account admin=admin(jwt);
        return sql.sql("""
                select a.id,a.email,a.display_name,a.role,a.enabled,a.verified,
                       coalesce(x.club_access_count,0) as club_access_count,
                       coalesce(x.club_access,'') as club_access,
                       coalesce(x.club_access_ids,'') as club_access_ids
                from accounts a
                left join lateral (
                    select count(*)::integer as club_access_count,
                           string_agg(c.name,', ' order by c.name) as club_access,
                           string_agg(c.id::text,',' order by c.name) as club_access_ids
                    from club_assignments ca join clubs c on c.id=ca.club_id and c.institution_id=ca.institution_id
                    where ca.account_id=a.id and ca.institution_id=a.institution_id
                ) x on true
                where a.institution_id=:i order by a.display_name,a.id
                """).param("i",admin.getInstitutionId()).query(AccountRow.class).list();
    }

    @GetMapping("/audit")
    List<AuditRow> audit(@AuthenticationPrincipal Jwt jwt) {
        Account admin=admin(jwt);
        return sql.sql("""
                select l.action,l.target_id,
                       coalesce(target_account.email,target_club.name,l.target_id::text) as target,
                       l.detail,l.created_at,l.request_id,a.display_name as actor
                from audit_logs l join accounts a on a.id=l.actor_id
                left join accounts target_account on target_account.id=l.target_id and target_account.institution_id=l.institution_id
                left join clubs target_club on target_club.id=l.target_id and target_club.institution_id=l.institution_id
                where l.institution_id=:i order by l.created_at desc limit 100
                """).param("i",admin.getInstitutionId()).query(AuditRow.class).list();
    }

    @PostMapping("/clubs")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Map<String,UUID> club(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody ClubInput input) {
        Account admin=admin(jwt);
        UUID id=UUID.randomUUID();
        sql.sql("insert into clubs(id,institution_id,name,description,category) values(:id,:i,:n,:d,:c)")
                .param("id",id).param("i",admin.getInstitutionId()).param("n",input.name().strip())
                .param("d",input.description()).param("c",input.category().strip()).update();
        log(admin,"CLUB_CREATED",id,"Created club "+input.name().strip()+".");
        return Map.of("id",id);
    }

    @PutMapping("/clubs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void updateClub(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody ClubEdit input) {
        Account admin=admin(jwt);
        int changed=sql.sql("""
                update clubs set name=:n,description=:d,category=:c,featured=:f
                where id=:id and institution_id=:i
                """).param("n",input.name().strip()).param("d",input.description())
                .param("c",input.category().strip()).param("f",input.featured())
                .param("id",id).param("i",admin.getInstitutionId()).update();
        if(changed==0) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Club not found.");
        log(admin,"CLUB_UPDATED",id,"Updated club name, category, description, or featured status.");
    }

    @PutMapping("/accounts/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void update(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody ChangeAccount input) {
        Account admin=admin(jwt);
        if(admin.getId().equals(id)) throw new ResponseStatusException(HttpStatus.CONFLICT,"You cannot change your own administrative access.");
        if(input.role()==Account.Role.SUPER_ADMIN) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"This endpoint does not grant super-admin access.");
        var previous=sql.sql("select role from accounts where id=:id and institution_id=:i for update")
                .param("id",id).param("i",admin.getInstitutionId()).query(String.class).optional()
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Account not found."));
        if("SUPER_ADMIN".equals(previous)) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Super-admin accounts are managed out of band.");
        if (!previous.equals(input.role().name())) {
            sql.sql("delete from club_assignments where account_id=:id").param("id",id).update();
        }
        sql.sql("update accounts set role=:r,enabled=:e where id=:id").param("r",input.role().name())
                .param("e",input.enabled()).param("id",id).update();
        sql.sql("update auth_sessions set revoked_at=now() where account_id=:id and revoked_at is null").param("id",id).update();
        log(admin,"ACCOUNT_ACCESS_UPDATED",id,"Set role to "+input.role().name()+"; enabled="+input.enabled()+".");
    }

    @PutMapping("/clubs/{id}/assignments/{account}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void assignment(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@PathVariable UUID account,
                    @Valid @RequestBody Assignment input) {
        Account admin=admin(jwt);
        if(input.assigned()) {
            int changed=sql.sql("""
                    insert into club_assignments(institution_id,club_id,account_id)
                    select c.institution_id,c.id,a.id from clubs c join accounts a on a.institution_id=c.institution_id
                    where c.institution_id=:i and c.id=:c and a.id=:a and a.enabled and a.verified
                    and a.role in ('CLUB_HEAD','FACULTY_COORDINATOR') on conflict(club_id,account_id)
                    do update set account_id=excluded.account_id
                    """).param("i",admin.getInstitutionId()).param("c",id).param("a",account).update();
            if(changed==0) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose an active club head or faculty member in your institution.");
        } else {
            sql.sql("delete from club_assignments where institution_id=:i and club_id=:c and account_id=:a")
                    .param("i",admin.getInstitutionId()).param("c",id).param("a",account).update();
        }
        String clubName=sql.sql("select name from clubs where id=:c and institution_id=:i")
                .param("c",id).param("i",admin.getInstitutionId()).query(String.class).optional()
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Club not found."));
        String email=sql.sql("select email from accounts where id=:a and institution_id=:i")
                .param("a",account).param("i",admin.getInstitutionId()).query(String.class).optional()
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Account not found."));
        log(admin,input.assigned()?"CLUB_SCOPE_GRANTED":"CLUB_SCOPE_REVOKED",account,
                (input.assigned()?"Granted":"Revoked")+" "+clubName+" access for "+email+".");
    }

    private Account admin(Jwt jwt) {
        Account actor=campus.account(jwt.getSubject());
        if(actor.getRole()!=Account.Role.SUPER_ADMIN) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Campus administration access is required.");
        return actor;
    }

    private void log(Account actor,String action,UUID target) {
        log(actor,action,target,null);
    }

    private void log(Account actor,String action,UUID target,String detail) {
        sql.sql("insert into audit_logs(id,institution_id,actor_id,action,target_id,detail,request_id) values(:id,:i,:a,:s,:t,:detail,:requestId)")
                .param("id",UUID.randomUUID()).param("i",actor.getInstitutionId()).param("a",actor.getId())
                .param("s",action).param("t",target).param("detail",detail)
                .param("requestId",org.slf4j.MDC.get("requestId")).update();
    }

    record AccountRow(UUID id,String email,String displayName,String role,boolean enabled,boolean verified,
                      int clubAccessCount,String clubAccess,String clubAccessIds) {}
    record AuditRow(String action,UUID targetId,String target,String detail,OffsetDateTime createdAt,String requestId,String actor) {}
    record ClubInput(@NotBlank @Size(max=120) String name,@NotBlank @Size(max=2000) String description,@NotBlank @Size(max=50) String category) {}
    record ClubEdit(@NotBlank @Size(max=120) String name,@NotBlank @Size(max=2000) String description,
                    @NotBlank @Size(max=50) String category,boolean featured) {}
    record ChangeAccount(@NotNull Account.Role role,@NotNull Boolean enabled) {}
    record Assignment(@NotNull Boolean assigned) {}
}
