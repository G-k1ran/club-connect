package com.clubconnect.campus;

import com.clubconnect.auth.Account;
import com.clubconnect.security.AttemptLimiter;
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
import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
class CommunityController {
    private final CampusService campus;
    private final JdbcClient sql;
    private final AttemptLimiter limiter;

    CommunityController(CampusService campus,JdbcClient sql,AttemptLimiter limiter) {
        this.campus=campus;this.sql=sql;this.limiter=limiter;
    }

    @PutMapping("/events/{id}/feedback")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void feedback(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody Feedback input) {
        Account user=actor(jwt);
        if(user.getRole()!=Account.Role.STUDENT)throw error(HttpStatus.FORBIDDEN,"Student access is required.");
        int changed=sql.sql("""
                insert into event_feedback(event_id,account_id,anonymous,rating,organization,quality,venue,comment,suggestions)
                select e.id,:a,:anon,:rating,:org,:quality,:venue,:comment,:suggestions from events e
                join attendance_records a on a.event_id=e.id and a.account_id=:a
                where e.id=:e and e.institution_id=:i and e.status='COMPLETED'
                on conflict(event_id,account_id) do update set anonymous=excluded.anonymous,rating=excluded.rating,
                  organization=excluded.organization,quality=excluded.quality,venue=excluded.venue,comment=excluded.comment,suggestions=excluded.suggestions
                """).param("a",user.getId()).param("e",id).param("i",user.getInstitutionId()).param("anon",input.anonymous())
                .param("rating",input.rating()).param("org",input.organization()).param("quality",input.quality())
                .param("venue",input.venue()).param("comment",input.comment()).param("suggestions",input.suggestions()).update();
        if(changed==0)throw error(HttpStatus.FORBIDDEN,"Feedback requires verified attendance at a completed event.");
    }

    @GetMapping("/management/events/{id}/feedback")
    FeedbackReport feedbackReport(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) {
        Account user=actor(jwt);
        UUID club=sql.sql("select club_id from events where id=:e and institution_id=:i").param("e",id)
                .param("i",user.getInstitutionId()).query(UUID.class).optional().orElseThrow(()->error(HttpStatus.NOT_FOUND,"Event not found."));
        if(!manager(user,club))throw error(HttpStatus.FORBIDDEN,"This event is outside your management scope.");
        var statistics=sql.sql("""
                select count(*) as responses,avg(rating) as average,avg(organization) as organization,avg(quality) as quality,avg(venue) as venue
                from event_feedback where event_id=:e
                """).param("e",id).query(Statistics.class).single();
        var distribution=sql.sql("select rating,count(*) as total from event_feedback where event_id=:e group by rating order by rating")
                .param("e",id).query(RatingCount.class).list();
        var comments=sql.sql("""
                select f.rating,f.comment,f.suggestions,case when f.anonymous then null else a.display_name end as author
                from event_feedback f join accounts a on a.id=f.account_id where f.event_id=:e order by f.created_at desc limit 100
                """).param("e",id).query(Review.class).list();
        return new FeedbackReport(statistics,distribution,comments);
    }

    @GetMapping("/clubs/{club}/discussions")
    List<Post> posts(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,
                     @RequestParam(defaultValue="") @Size(max=120) String search) {
        Account user=actor(jwt);
        requireClub(user,club);
        return sql.sql("""
                select p.id,p.club_id,p.title,p.body,p.pinned,p.public as public_visible,p.created_at,a.display_name as author,
                  p.author_id,(select count(*) from discussion_reactions r where r.post_id=p.id) as reactions
                from discussion_posts p join accounts a on a.id=p.author_id
                where p.club_id=:c and p.institution_id=:i and not p.hidden and (p.public or :member)
                 and (strpos(lower(p.title),lower(:q))>0 or strpos(lower(p.body),lower(:q))>0)
                order by p.pinned desc,p.created_at desc limit 60
                """).param("c",club).param("i",user.getInstitutionId()).param("member",member(user,club)||manager(user,club))
                .param("q",search).query(Post.class).list();
    }

    @GetMapping("/clubs/{club}/discussions/access")
    Access access(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club) {
        Account user=actor(jwt);
        requireClub(user,club);
        boolean moderate=manager(user,club);
        return new Access(moderate||member(user,club),moderate);
    }

    @PostMapping("/clubs/{club}/discussions")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> create(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID club,@Valid @RequestBody PostInput input) {
        Account user=actor(jwt);
        requireClub(user,club);
        if(!member(user,club)&&!manager(user,club))throw error(HttpStatus.FORBIDDEN,"Join the club to post.");
        if(input.publicVisible()&&!manager(user,club))throw error(HttpStatus.FORBIDDEN,"Only moderators can publish public posts.");
        limiter.check("community",user.getId().toString(),12);
        UUID id=UUID.randomUUID();
        sql.sql("""
                insert into discussion_posts(id,institution_id,club_id,author_id,title,body,public)
                values(:id,:i,:c,:a,:t,:b,:p)
                """).param("id",id).param("i",user.getInstitutionId()).param("c",club).param("a",user.getId())
                .param("t",input.title()).param("b",input.body()).param("p",input.publicVisible()).update();
        return Map.of("id",id);
    }

    @GetMapping("/discussions/{id}/comments")
    List<Comment> comments(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) {
        accessible(actor(jwt),id);
        return sql.sql("""
                select c.id,c.body,c.created_at,a.display_name as author,a.id as author_id from discussion_comments c
                join accounts a on a.id=c.author_id where c.post_id=:p order by c.created_at limit 100
                """).param("p",id).query(Comment.class).list();
    }

    @PostMapping("/discussions/{id}/comments")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void comment(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody CommentInput input) {
        Account user=actor(jwt);
        var post=accessible(user,id);
        if(!member(user,post.clubId())&&!manager(user,post.clubId()))throw error(HttpStatus.FORBIDDEN,"Join the club to comment.");
        limiter.check("community",user.getId().toString(),12);
        sql.sql("insert into discussion_comments(id,post_id,author_id,body) values(:id,:p,:a,:b)")
                .param("id",UUID.randomUUID()).param("p",id).param("a",user.getId()).param("b",input.body()).update();
    }

    @PutMapping("/discussions/{id}/reaction")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reaction(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody Reaction input) {
        Account user=actor(jwt);
        accessible(user,id);
        String query=input.active()?"insert into discussion_reactions(post_id,account_id) values(:p,:a) on conflict do nothing":
                "delete from discussion_reactions where post_id=:p and account_id=:a";
        sql.sql(query).param("p",id).param("a",user.getId()).update();
    }

    @PostMapping("/discussions/{id}/reports")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody Report input) {
        Account user=actor(jwt);
        accessible(user,id);
        limiter.check("reports",user.getId().toString(),6);
        sql.sql("""
                insert into discussion_reports(post_id,account_id,reason) values(:p,:a,:r)
                on conflict(post_id,account_id) do update set reason=excluded.reason,resolved_at=null
                """).param("p",id).param("a",user.getId()).param("r",input.reason()).update();
    }

    @PutMapping("/discussions/{id}/post")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void edit(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody PostInput input) {
        Account user=actor(jwt);
        var post=accessible(user,id);
        if(!post.authorId().equals(user.getId()))throw error(HttpStatus.FORBIDDEN,"Only the author can edit this post.");
        if(input.publicVisible()&&!manager(user,post.clubId()))throw error(HttpStatus.FORBIDDEN,"Only moderators can publish public posts.");
        sql.sql("update discussion_posts set title=:t,body=:b,public=:v where id=:id")
                .param("t",input.title()).param("b",input.body()).param("v",input.publicVisible()).param("id",id).update();
    }

    @DeleteMapping("/discussions/{id}/post")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void hide(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id) {
        Account user=actor(jwt);
        var post=accessible(user,id);
        if(!post.authorId().equals(user.getId())&&!manager(user,post.clubId()))
            throw error(HttpStatus.FORBIDDEN,"Only the author or a moderator can remove this post.");
        sql.sql("update discussion_posts set hidden=true where id=:id").param("id",id).update();
        sql.sql("update discussion_reports set resolved_at=now() where post_id=:id").param("id",id).update();
    }

    @PutMapping("/discussions/{id}/pin")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pin(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID id,@Valid @RequestBody Reaction input) {
        Account user=actor(jwt);
        var post=accessible(user,id);
        if(!manager(user,post.clubId()))throw error(HttpStatus.FORBIDDEN,"Only club moderators can pin a post.");
        sql.sql("update discussion_posts set pinned=:p where id=:id").param("p",input.active()).param("id",id).update();
    }

    private Visibility accessible(Account user,UUID id) {
        var post=sql.sql("select club_id,author_id,public as public_visible from discussion_posts where id=:id and institution_id=:i and not hidden")
                .param("id",id).param("i",user.getInstitutionId()).query(Visibility.class).optional()
                .orElseThrow(()->error(HttpStatus.NOT_FOUND,"Discussion not found."));
        if(!post.publicVisible()&&!member(user,post.clubId())&&!manager(user,post.clubId()))
            throw error(HttpStatus.NOT_FOUND,"Discussion not found.");
        return post;
    }

    private boolean member(Account user,UUID club) {
        return sql.sql("select exists(select 1 from memberships where account_id=:a and club_id=:c and status='JOINED')")
                .param("a",user.getId()).param("c",club).query(Boolean.class).single();
    }
    private boolean manager(Account user,UUID club) {
        if(user.getRole()==Account.Role.SUPER_ADMIN)return true;
        return sql.sql("select exists(select 1 from club_assignments where account_id=:a and club_id=:c)")
                .param("a",user.getId()).param("c",club).query(Boolean.class).single();
    }
    private void requireClub(Account user,UUID club) {
        if(!sql.sql("select exists(select 1 from clubs where id=:c and institution_id=:i)").param("c",club)
                .param("i",user.getInstitutionId()).query(Boolean.class).single())throw error(HttpStatus.NOT_FOUND,"Club not found.");
    }
    private Account actor(Jwt jwt){return campus.account(jwt.getSubject());}
    private static ResponseStatusException error(HttpStatus status,String detail){return new ResponseStatusException(status,detail);}
    record Feedback(@Min(1) @Max(5) int rating,@Min(1) @Max(5) int organization,@Min(1) @Max(5) int quality,
                    @Min(1) @Max(5) int venue,boolean anonymous,@Size(max=2000) String comment,@Size(max=2000) String suggestions) {}
    record FeedbackReport(Statistics statistics,List<RatingCount> distribution,List<Review> comments) {}
    record Statistics(long responses,BigDecimal average,BigDecimal organization,BigDecimal quality,BigDecimal venue) {}
    record RatingCount(int rating,long total) {}
    record Review(int rating,String comment,String suggestions,String author) {}
    record Post(UUID id,UUID clubId,String title,String body,boolean pinned,boolean publicVisible,OffsetDateTime createdAt,String author,UUID authorId,long reactions) {}
    record Access(boolean canPost,boolean canModerate) {}
    record Visibility(UUID clubId,UUID authorId,boolean publicVisible) {}
    record PostInput(@NotBlank @Size(max=140) String title,@NotBlank @Size(max=4000) String body,boolean publicVisible) {}
    record Comment(UUID id,String body,OffsetDateTime createdAt,String author,UUID authorId) {}
    record CommentInput(@NotBlank @Size(max=2000) String body) {}
    record Reaction(@NotNull Boolean active) {}
    record Report(@NotBlank @Size(max=500) String reason) {}
}
