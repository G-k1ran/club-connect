package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.clubconnect.auth.AccountRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.OffsetDateTime;
import java.util.*;

@Service
class CampusService {
    private final JdbcClient sql;
    private final AccountRepository accounts;

    private final com.clubconnect.notifications.LiveNotifications live;

    CampusService(JdbcClient sql, AccountRepository accounts, com.clubconnect.notifications.LiveNotifications live) {
        this.sql = sql; this.accounts = accounts; this.live = live;
    }

    Account account(String subject) { return accounts.findById(UUID.fromString(subject)).orElseThrow(); }

    UUID institution(String slug) {
        return sql.sql("select id from institutions where slug=:s").param("s",slug).query(UUID.class)
                .optional().orElseThrow(() -> failure(HttpStatus.NOT_FOUND,"Institution not found."));
    }

    List<Club> clubs(UUID institution, String q, String category, int page) {
        return sql.sql("""
                select id,name,description,category,featured from clubs where institution_id=:i
                  and (strpos(lower(name),lower(:q)) > 0 or strpos(lower(description),lower(:q)) > 0)
                  and (:category='' or category=:category)
                order by featured desc,name,id limit 24 offset :offset
                """).param("i",institution).param("q",q).param("category",category).param("offset",page * 24L)
                .query(Club.class).list();
    }

    List<Event> publicEvents(UUID institution) {
        return sql.sql("""
                select e.*,c.name as club_name from events e join clubs c on c.id=e.club_id
                where e.institution_id=:i and e.status='PUBLISHED' and e.ends_at>now() order by e.starts_at,e.id limit 100
                """).param("i",institution).query(Event.class).list();
    }

    List<Club> managed(Account actor) {
        manager(actor);
        return sql.sql("""
                select c.id,c.name,c.description,c.category,c.featured from clubs c
                where c.institution_id=:i and (:admin or exists(select 1 from club_assignments a
                    where a.club_id=c.id and a.account_id=:a)) order by c.name
                """).param("i",actor.getInstitutionId()).param("a",actor.getId()).param("admin",actor.getRole()==Account.Role.SUPER_ADMIN)
                .query(Club.class).list();
    }

    List<Event> managedEvents(Account actor) {
        manager(actor);
        return sql.sql("""
                select e.*,c.name as club_name from events e join clubs c on c.id=e.club_id
                where e.institution_id=:i and (:admin or exists(select 1 from club_assignments a
                    where a.club_id=e.club_id and a.account_id=:a)) order by e.created_at desc limit 100
                """).param("i",actor.getInstitutionId()).param("a",actor.getId()).param("admin",actor.getRole()==Account.Role.SUPER_ADMIN)
                .query(Event.class).list();
    }

    @Transactional
    UUID draft(Account actor, ClubController.EventForm input) {
        manageClub(actor,input.clubId());
        if (!input.endsAt().isAfter(input.startsAt()) || input.deadline().isAfter(input.startsAt())
                || !input.startsAt().isAfter(OffsetDateTime.now()))
            throw failure(HttpStatus.BAD_REQUEST,"Check the event start, end and registration deadline.");
        UUID id = UUID.randomUUID();
        sql.sql("""
                insert into events(id,institution_id,club_id,title,description,venue,category,starts_at,ends_at,deadline,
                capacity,points,certificate,status) values(:id,:i,:club,:t,:d,:v,:c,:s,:e,:r,:cap,:p,:cert,'DRAFT')
                """).param("id",id).param("i",actor.getInstitutionId()).param("club",input.clubId()).param("t",input.title())
                .param("d",input.description()).param("v",input.venue()).param("c",input.category()).param("s",input.startsAt())
                .param("e",input.endsAt()).param("r",input.deadline()).param("cap",input.capacity())
                .param("p",input.points()).param("cert",input.certificate()).update();
        return id;
    }

    @Transactional
    void edit(Account actor,UUID id,ClubController.EventForm input) {
        Event original=eventForUpdate(actor,id);
        manageClub(actor,original.clubId());
        if(!original.clubId().equals(input.clubId())||!Set.of("DRAFT","REJECTED").contains(original.status()))
            throw failure(HttpStatus.CONFLICT,"Only drafts or rejected events can be edited in their original club.");
        if (!input.endsAt().isAfter(input.startsAt()) || input.deadline().isAfter(input.startsAt())
                || !input.startsAt().isAfter(OffsetDateTime.now()))
            throw failure(HttpStatus.BAD_REQUEST,"Check the event start, end and registration deadline.");
        sql.sql("""
                update events set title=:t,description=:d,venue=:v,category=:c,starts_at=:s,ends_at=:e,
                deadline=:r,capacity=:cap,points=:p,certificate=:cert where id=:id
                """).param("id",id).param("t",input.title()).param("d",input.description()).param("v",input.venue())
                .param("c",input.category()).param("s",input.startsAt()).param("e",input.endsAt()).param("r",input.deadline())
                .param("cap",input.capacity()).param("p",input.points()).param("cert",input.certificate()).update();
    }

    @Transactional
    void transition(Account actor, UUID id, String action, String note) {
        Event event = eventForUpdate(actor,id);
        String expected;
        String target;
        switch (action) {
            case "cancel" -> {
                manageClub(actor,event.clubId());
                if (!Set.of("DRAFT","PENDING_APPROVAL","APPROVED","PUBLISHED","REJECTED").contains(event.status()))
                    throw failure(HttpStatus.CONFLICT,"This event cannot be cancelled.");
                if (note==null||note.isBlank()) throw failure(HttpStatus.BAD_REQUEST,"Provide a cancellation reason.");
                expected=event.status();target="CANCELLED";
            }
            case "submit" -> {
                manageClub(actor,event.clubId());
                expected = "REJECTED".equals(event.status()) ? "REJECTED" : "DRAFT"; target = "PENDING_APPROVAL";
            }
            case "approve", "reject" -> {
                assigned(actor,event.clubId(),Account.Role.FACULTY_COORDINATOR);
                expected = "PENDING_APPROVAL"; target = "approve".equals(action) ? "APPROVED" : "REJECTED";
            }
            case "publish" -> {
                manageClub(actor,event.clubId());
                expected = "APPROVED"; target = "PUBLISHED";
                if (!event.deadline().isAfter(OffsetDateTime.now())) throw failure(HttpStatus.CONFLICT,"The registration deadline has passed.");
            }
            default -> throw failure(HttpStatus.BAD_REQUEST,"Unknown event action.");
        }
        if (!expected.equals(event.status())) throw failure(HttpStatus.CONFLICT,"This action is unavailable at the current event stage.");
        if ("REJECTED".equals(target) && (note == null || note.isBlank()))
            throw failure(HttpStatus.BAD_REQUEST,"Provide a rejection reason.");
        sql.sql("update events set status=:s,decision_note=:note where id=:id")
                .param("s",target).param("note",note).param("id",id).update();
        if ("CANCELLED".equals(target)) {
            var affected=sql.sql("""
                    update registrations set status='CANCELLED' where event_id=:e and status in ('REGISTERED','WAITLISTED')
                    returning account_id
                    """).param("e",id).query(UUID.class).list();
            affected.forEach(user->notify(user,event.title()+" was cancelled. See your registrations for the reason."));
        }
        sql.sql("insert into audit_logs(id,institution_id,actor_id,action,target_id,detail,request_id) values(:id,:i,:a,:action,:target,:detail,:requestId)")
                .param("id",UUID.randomUUID()).param("i",actor.getInstitutionId()).param("a",actor.getId())
                .param("action","EVENT_"+target).param("target",id).param("detail",note).param("requestId",org.slf4j.MDC.get("requestId")).update();
    }

    @Transactional
    Booking book(Account actor, UUID eventId) {
        role(actor,Account.Role.STUDENT);
        Event event = eventForUpdate(actor,eventId);
        if (!"PUBLISHED".equals(event.status()) || !event.deadline().isAfter(OffsetDateTime.now()))
            throw failure(HttpStatus.CONFLICT, "Registration is closed.");
        var existing = sql.sql("select status from registrations where event_id=:e and account_id=:u")
                .param("e",eventId).param("u",actor.getId()).query(String.class).optional();
        if (existing.isPresent() && !"CANCELLED".equals(existing.get())) return new Booking(eventId,existing.get());
        long count = sql.sql("select count(*) from registrations where event_id=:e and status='REGISTERED'")
                .param("e",eventId).query(Long.class).single();
        String status = count < event.capacity() ? "REGISTERED" : "WAITLISTED";
        sql.sql("""
                insert into registrations(institution_id,event_id,account_id,status) values(:i,:e,:u,:s)
                on conflict(event_id,account_id) do update set status=excluded.status,created_at=now()
                """).param("i",actor.getInstitutionId()).param("e",eventId).param("u",actor.getId()).param("s",status).update();
        notify(actor.getId(), ("REGISTERED".equals(status) ? "Registered for " : "Added to the waitlist for ") + event.title());
        return new Booking(eventId,status);
    }

    @Transactional
    void cancel(Account actor, UUID eventId) {
        role(actor,Account.Role.STUDENT);
        var event = eventForUpdate(actor,eventId);
        if (!event.startsAt().isAfter(OffsetDateTime.now())) throw failure(HttpStatus.CONFLICT,"The event has already started.");
        var previous = sql.sql("select status from registrations where event_id=:e and account_id=:u")
                .param("e",eventId).param("u",actor.getId()).query(String.class).optional();
        if (previous.isEmpty() || "CANCELLED".equals(previous.get())) return;
        sql.sql("update registrations set status='CANCELLED' where event_id=:e and account_id=:u")
                .param("e",eventId).param("u",actor.getId()).update();
        if (!"REGISTERED".equals(previous.get()) || !"PUBLISHED".equals(event.status())) return;
        sql.sql("""
                update registrations set status='REGISTERED' where event_id=:e and account_id=(
                    select account_id from registrations where event_id=:e and status='WAITLISTED'
                    order by created_at,account_id limit 1) returning account_id
                """).param("e",eventId).query(UUID.class).optional()
                .ifPresent(user -> notify(user,"A seat opened for " + event.title() + ". Your registration is confirmed."));
    }

    List<MyBooking> bookings(Account actor) {
        return sql.sql("""
                select e.id as event_id,e.club_id,c.name as club_name,e.title,e.starts_at,r.status,
                    case when e.status='CANCELLED' then e.decision_note end as reason
                from registrations r join events e on e.id=r.event_id join clubs c on c.id=e.club_id
                where r.account_id=:a order by e.starts_at desc limit 100
                """).param("a",actor.getId()).query(MyBooking.class).list();
    }

    void apply(Account actor, UUID club) {
        role(actor,Account.Role.STUDENT);
        int result = sql.sql("""
                insert into memberships(institution_id,club_id,account_id,status)
                select institution_id,id,:a,'PENDING' from clubs where id=:c and institution_id=:i
                on conflict(club_id,account_id) do update set status=memberships.status
                """).param("a",actor.getId()).param("c",club).param("i",actor.getInstitutionId()).update();
        if (result == 0) throw failure(HttpStatus.NOT_FOUND,"Club not found.");
    }

    List<MyMembership> memberships(Account actor) {
        return sql.sql("""
                select c.id as club_id,c.name,m.status from memberships m join clubs c on c.id=m.club_id
                where m.account_id=:a order by c.name
                """).param("a",actor.getId()).query(MyMembership.class).list();
    }

    List<Application> applications(Account actor) {
        role(actor,Account.Role.CLUB_HEAD);
        return sql.sql("""
                select m.club_id,m.account_id,a.display_name,c.name as club_name,m.status from memberships m
                join accounts a on a.id=m.account_id join clubs c on c.id=m.club_id
                join club_assignments x on x.club_id=c.id and x.account_id=:actor
                where m.institution_id=:i and m.status='PENDING' order by m.created_at limit 100
                """).param("actor",actor.getId()).param("i",actor.getInstitutionId()).query(Application.class).list();
    }

    @Transactional
    void decideMembership(Account actor, UUID club, UUID student, boolean approve) {
        assigned(actor,club,Account.Role.CLUB_HEAD);
        var state = approve ? "JOINED" : "REJECTED";
        int changed = sql.sql("""
                update memberships set status=:s where club_id=:c and account_id=:a and status='PENDING'
                """).param("s",state).param("c",club).param("a",student).update();
        if (changed == 0) throw failure(HttpStatus.CONFLICT,"The application is no longer pending.");
        var name = sql.sql("select name from clubs where id=:id").param("id",club).query(String.class).single();
        notify(student, "Your application to " + name + (approve ? " was approved." : " was declined."));
    }

    List<Notice> notices(Account actor) {
        return sql.sql("select id,message,created_at,read_at from notifications where account_id=:a order by created_at desc limit 100")
                .param("a",actor.getId()).query(Notice.class).list();
    }

    void readNotices(Account actor) {
        sql.sql("update notifications set read_at=now() where account_id=:a and read_at is null").param("a",actor.getId()).update();
    }

    private void notify(UUID account, String message) { live.create(account,message); }

    private Event eventForUpdate(Account actor, UUID event) {
        return sql.sql("""
                select e.*,c.name as club_name from events e join clubs c on c.id=e.club_id
                where e.id=:e and e.institution_id=:i for update of e
                """).param("e",event).param("i",actor.getInstitutionId()).query(Event.class)
                .optional().orElseThrow(() -> failure(HttpStatus.NOT_FOUND,"Event not found."));
    }

    void assigned(Account actor, UUID club, Account.Role expected) {
        role(actor,expected);
        boolean assigned = sql.sql("select exists(select 1 from club_assignments where institution_id=:i and club_id=:c and account_id=:a)")
                .param("i",actor.getInstitutionId()).param("c",club).param("a",actor.getId()).query(Boolean.class).single();
        if (!assigned) throw failure(HttpStatus.FORBIDDEN,"This club is outside your assigned scope.");
    }

    private void manageClub(Account actor,UUID club) {
        if(actor.getRole()==Account.Role.SUPER_ADMIN) {
            boolean inScope=sql.sql("select exists(select 1 from clubs where id=:c and institution_id=:i)")
                    .param("c",club).param("i",actor.getInstitutionId()).query(Boolean.class).single();
            if(!inScope) throw failure(HttpStatus.NOT_FOUND,"Club not found.");
            return;
        }
        assigned(actor,club,Account.Role.CLUB_HEAD);
    }

    private void manager(Account actor) {
        if (actor.getRole()==Account.Role.STUDENT) throw failure(HttpStatus.FORBIDDEN,"Management access is required.");
    }

    private void role(Account actor, Account.Role expected) {
        if (actor.getRole()!=expected) throw failure(HttpStatus.FORBIDDEN,"This action is unavailable for your role.");
    }

    private static ResponseStatusException failure(HttpStatus status, String text) { return new ResponseStatusException(status,text); }

    record Club(UUID id,String name,String description,String category,boolean featured) {}
    record Event(UUID id,UUID clubId,String clubName,String title,String description,String venue,String category,
                 OffsetDateTime startsAt,OffsetDateTime endsAt,OffsetDateTime deadline,int capacity,int points,
                 boolean certificate,String status,String decisionNote) {}
    record Booking(UUID eventId,String status) {}
    record MyBooking(UUID eventId,UUID clubId,String clubName,String title,OffsetDateTime startsAt,String status,String reason) {}
    record MyMembership(UUID clubId,String name,String status) {}
    record Application(UUID clubId,UUID accountId,String displayName,String clubName,String status) {}
    record Notice(UUID id,String message,OffsetDateTime createdAt,OffsetDateTime readAt) {}
}
