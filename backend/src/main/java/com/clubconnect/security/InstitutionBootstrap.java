package com.clubconnect.security;

import com.clubconnect.auth.Account;
import com.clubconnect.auth.AccountRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.UUID;

@Component
@Profile("!dev")
class InstitutionBootstrap implements ApplicationRunner {
    private final JdbcClient sql;
    private final AccountRepository accounts;
    private final BCryptPasswordEncoder passwords;
    private final String slug, name, domain, email, password;

    InstitutionBootstrap(JdbcClient sql,AccountRepository accounts,BCryptPasswordEncoder passwords,
                         @Value("${BOOTSTRAP_INSTITUTION_SLUG:}") String slug,
                         @Value("${BOOTSTRAP_INSTITUTION_NAME:}") String name,
                         @Value("${BOOTSTRAP_INSTITUTION_EMAIL_DOMAIN:}") String domain,
                         @Value("${BOOTSTRAP_ADMIN_EMAIL:}") String email,
                         @Value("${BOOTSTRAP_ADMIN_PASSWORD:}") String password) {
        this.sql=sql;this.accounts=accounts;this.passwords=passwords;this.slug=slug.strip();this.name=name.strip();
        this.domain=domain.strip().toLowerCase(Locale.ROOT);this.email=email.strip().toLowerCase(Locale.ROOT);this.password=password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if(slug.isBlank()&&name.isBlank()&&domain.isBlank()&&email.isBlank()&&password.isBlank())return;
        if(!slug.matches("[a-z0-9][a-z0-9-]{0,59}")||"demo".equals(slug)||name.isBlank()||name.length()>150
                ||(!domain.isBlank()&&(!domain.matches("[a-z0-9-]+(?:\\.[a-z0-9-]+)+")||domain.length()>120))
                ||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")||email.length()>254
                ||(!domain.isBlank()&&!email.endsWith("@"+domain))
                ||password.length()<18||password.getBytes(StandardCharsets.UTF_8).length>72)
            throw new IllegalStateException("Check the institution bootstrap variables and administrator credentials.");
        sql.sql("insert into institutions(id,slug,name,email_domain) values(:id,:s,:n,:d) on conflict do nothing")
                .param("id",UUID.randomUUID()).param("s",slug).param("n",name)
                .param("d",domain.isBlank()?null:domain).update();
        UUID id=sql.sql("select id from institutions where slug=:s and email_domain is not distinct from :d")
                .param("s",slug).param("d",domain.isBlank()?null:domain).query(UUID.class).optional()
                .orElseThrow(()->new IllegalStateException("Bootstrap institution domain does not match its stored record."));
        var existing=accounts.findByEmail(email);
        if(existing.isPresent()){
            if(!id.equals(existing.get().getInstitutionId())||existing.get().getRole()!=Account.Role.SUPER_ADMIN)
                throw new IllegalStateException("Administrator email is already in use.");
            return;
        }
        accounts.save(new Account(id,email,"Campus administrator",passwords.encode(password),Account.Role.SUPER_ADMIN,true));
    }
}
