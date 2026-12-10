package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.clubconnect.auth.AccountRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/me/profile")
class ProfileController {
    private final AccountRepository accounts;
    private final JdbcClient sql;

    ProfileController(AccountRepository accounts,JdbcClient sql) {this.accounts=accounts;this.sql=sql;}

    @GetMapping
    Profile get(@AuthenticationPrincipal Jwt jwt) { return profile(account(jwt)); }

    @PutMapping
    @Transactional
    Profile update(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Update input) {
        Account account=account(jwt);
        account.rename(input.displayName().strip());
        sql.sql("""
                insert into student_profiles(account_id,department,interests) values(:id,:d,:i)
                on conflict(account_id) do update set department=excluded.department,interests=excluded.interests
                """).param("id",account.getId()).param("d",input.department()).param("i",input.interests()).update();
        return profile(account);
    }

    private Profile profile(Account account) {
        return sql.sql("select department,interests from student_profiles where account_id=:id").param("id",account.getId())
                .query((rs,row)->new Profile(account.getDisplayName(),account.getEmail(),rs.getString("department"),rs.getString("interests")))
                .optional().orElseGet(()->new Profile(account.getDisplayName(),account.getEmail(),"",""));
    }

    private Account account(Jwt token) {return accounts.findById(UUID.fromString(token.getSubject())).orElseThrow();}
    record Profile(String displayName,String email,String department,String interests) {}
    record Update(@NotBlank @Size(max=120) String displayName,@Size(max=100) String department,@Size(max=500) String interests) {}
}
