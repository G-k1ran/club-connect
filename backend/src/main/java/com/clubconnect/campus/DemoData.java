package com.clubconnect.campus;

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
import java.util.UUID;

@Component
@Profile("dev")
class DemoData implements ApplicationRunner {
    static final UUID INSTITUTION = UUID.fromString("b6929497-407b-4e5f-b125-e2537db21001");
    private final JdbcClient sql;
    private final AccountRepository users;
    private final BCryptPasswordEncoder encoder;
    private final String password;

    DemoData(JdbcClient sql, AccountRepository users, BCryptPasswordEncoder encoder,
             @Value("${clubconnect.demo-password}") String password) {
        this.sql = sql;
        this.users = users;
        this.encoder = encoder;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        sql.sql("insert into institutions(id,slug,name) values(:id,'demo','Club Connect Demo Campus') on conflict do nothing")
                .param("id", INSTITUTION).update();
        UUID computing = addClub("Computing Society (Demo)", "Technical", "Student-led workshops and collaborative software projects.", true);
        UUID arts = addClub("Creative Arts Collective (Demo)", "Cultural", "Meet other storytellers, designers and artists.", true);
        addClub("Sustainability Circle (Demo)", "Social service", "Explore practical community and sustainability projects.", false);
        if (password.length() < 16 || password.length() > 72) return;
        account("student", "Demo Student", Account.Role.STUDENT);
        var head = account("head", "Demo Club Head", Account.Role.CLUB_HEAD);
        var faculty = account("faculty", "Demo Faculty Coordinator", Account.Role.FACULTY_COORDINATOR);
        account("admin", "Demo Super Admin", Account.Role.SUPER_ADMIN);
        assign(computing, head);
        assign(computing, faculty);
        assign(arts, faculty);
        sql.sql("""
                insert into events(id,institution_id,club_id,title,description,venue,category,starts_at,ends_at,deadline,capacity,points,status)
                values('b6929497-407b-4e5f-b125-e2537db21002',:i,:c,'Build Night (Demo)',
                'An open co-working session for student projects.','Demo Innovation Lab','Technical',
                now()+interval '7 days',now()+interval '7 days 2 hours',now()+interval '6 days',40,5,'PUBLISHED')
                on conflict do nothing
                """).param("i", INSTITUTION).param("c", computing).update();
    }

    private UUID addClub(String name, String category, String description, boolean featured) {
        sql.sql("""
                insert into clubs(id,institution_id,name,description,category,featured)
                values(:id,:i,:name,:description,:category,:featured) on conflict do nothing
                """).param("id",UUID.randomUUID()).param("i",INSTITUTION).param("name",name)
                .param("description",description).param("category",category).param("featured",featured).update();
        return sql.sql("select id from clubs where institution_id=:i and name=:name")
                .param("i",INSTITUTION).param("name",name).query(UUID.class).single();
    }

    private Account account(String alias, String name, Account.Role role) {
        String email = alias + "@demo.clubconnect.test";
        return users.findByEmail(email).orElseGet(() ->
                users.saveAndFlush(new Account(INSTITUTION, email, name, encoder.encode(password), role, true)));
    }

    private void assign(UUID club, Account account) {
        sql.sql("insert into club_assignments(institution_id,club_id,account_id) values(:i,:c,:a) on conflict do nothing")
                .param("i",INSTITUTION).param("c",club).param("a",account.getId()).update();
    }
}
