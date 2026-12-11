package com.clubconnect.auth;

import com.clubconnect.security.SecurityConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Instant;
import java.time.Duration;
import java.util.*;

@Service
public class AuthService {
    private static final SecureRandom RANDOM = new SecureRandom();
    public static final Duration REFRESH_LIFETIME = Duration.ofDays(14);
    private final AccountRepository accounts;
    private final JdbcClient sql;
    private final BCryptPasswordEncoder passwords;
    private final JwtEncoder jwt;
    private final JavaMailSender mail;
    private final String publicUrl;
    private final String from;
    private final String dummyHash;

    public AuthService(AccountRepository accounts, JdbcClient sql, BCryptPasswordEncoder passwords,
                       JwtEncoder jwt, JavaMailSender mail, @Value("${clubconnect.public-url}") String publicUrl,
                       @Value("${clubconnect.smtp-from}") String from) {
        this.accounts = accounts;
        this.sql = sql;
        this.passwords = passwords;
        this.jwt = jwt;
        this.mail = mail;
        this.publicUrl = publicUrl.replaceAll("/$", "");
        this.from = from;
        dummyHash = passwords.encode(randomToken());
    }

    @Transactional
    void register(String slug, String rawEmail, String name, String password) {
        String email = normalize(rawEmail);
        enforcePassword(password);
        record Institution(UUID id, String domain) {}
        var institution = sql.sql("select id,email_domain from institutions where slug=:slug")
                .param("slug", slug).query((rs, row) -> new Institution(rs.getObject("id", UUID.class), rs.getString("email_domain")))
                .optional().orElseThrow(() -> problem(HttpStatus.BAD_REQUEST, "Unknown institution."));
        if (institution.domain() != null && !email.endsWith("@" + institution.domain())) {
            throw problem(HttpStatus.BAD_REQUEST, "Use your institution email address.");
        }
        var existing = accounts.findByEmail(email);
        if (existing.isPresent()) {
            Account account = existing.get();
            if (!account.isVerified() && account.getInstitutionId().equals(institution.id()))
                issueMail(account, "VERIFY", "/verify", "Verify your Club Connect account");
            return;
        }
        var account = accounts.saveAndFlush(new Account(institution.id(), email, name.strip(), passwords.encode(password),
                Account.Role.STUDENT, false));
        issueMail(account, "VERIFY", "/verify", "Verify your Club Connect account");
    }

    @Transactional
    void verify(String token) {
        var account = consume(token, "VERIFY");
        account.verifyEmail();
        sql.sql("delete from action_tokens where account_id=:id and purpose='VERIFY'").param("id", account.getId()).update();
    }

    @Transactional
    void forgot(String email) {
        accounts.findByEmail(normalize(email)).filter(a -> a.isVerified() && a.isEnabled())
                .ifPresent(a -> issueMail(a, "RESET", "/reset", "Reset your Club Connect password"));
    }

    @Transactional
    void reset(String token, String password) {
        enforcePassword(password);
        Account account = consume(token, "RESET");
        account.changePassword(passwords.encode(password));
        sql.sql("delete from action_tokens where account_id=:id and purpose='RESET'").param("id", account.getId()).update();
        sql.sql("update auth_sessions set revoked_at=now() where account_id=:id and revoked_at is null")
                .param("id", account.getId()).update();
    }

    @Transactional
    Login login(String email, String password) {
        Optional<Account> found = accounts.findByEmail(normalize(email));
        String hash = found.map(Account::getPasswordHash).orElse(dummyHash);
        if (password.getBytes(StandardCharsets.UTF_8).length > 72 || !passwords.matches(password, hash) || found.isEmpty())
            throw problem(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        Account account = found.get();
        if (!account.isVerified() || !account.isEnabled()) throw problem(HttpStatus.FORBIDDEN, "This account is not active. Verify your email to sign in.");
        return newSession(account);
    }

    @Transactional
    void changePassword(UUID id,String current,String replacement) {
        enforcePassword(current);
        enforcePassword(replacement);
        var account=accounts.findById(id).orElseThrow();
        if(!passwords.matches(current,account.getPasswordHash()))
            throw problem(HttpStatus.FORBIDDEN,"The current password is incorrect.");
        account.changePassword(passwords.encode(replacement));
        sql.sql("update auth_sessions set revoked_at=now() where account_id=:a and revoked_at is null").param("a",id).update();
        sql.sql("delete from action_tokens where account_id=:a and purpose='RESET'").param("a",id).update();
    }

    List<SessionSummary> sessions(UUID user) {
        return sql.sql("""
                select id,expires_at,last_used_at from auth_sessions
                where account_id=:a and revoked_at is null and expires_at>now()
                order by last_used_at desc limit 50
                """).param("a",user).query(SessionSummary.class).list();
    }

    void revoke(UUID user,UUID session) {
        sql.sql("update auth_sessions set revoked_at=now() where id=:s and account_id=:a and revoked_at is null")
                .param("s",session).param("a",user).update();
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelayString = "PT1H")
    public void cleanup() {
        sql.sql("delete from action_tokens where expires_at<now()").update();
        sql.sql("delete from auth_sessions where expires_at<now()-interval '7 days' or revoked_at<now()-interval '30 days'").update();
    }

    public record SessionSummary(UUID id,java.time.OffsetDateTime expiresAt,java.time.OffsetDateTime lastUsedAt) {}

    private Login newSession(Account account) {
        UUID id = UUID.randomUUID();
        String refresh = randomToken();
        sql.sql("insert into auth_sessions(id,account_id,refresh_digest,expires_at) values(:id,:a,:d,now()+interval '14 days')")
                .param("id", id).param("a", account.getId()).param("d", digest(refresh)).update();
        return access(account, id, refresh);
    }

    @Transactional
    Login refresh(String current) {
        if (current == null || current.isBlank()) throw problem(HttpStatus.UNAUTHORIZED, "Sign in again.");
        record Session(UUID id, UUID account) {}
        String next = randomToken();
        var session = sql.sql("""
                update auth_sessions set refresh_digest=:next,last_used_at=now()
                where refresh_digest=:current and revoked_at is null and expires_at > now()
                returning id,account_id
                """).param("next", digest(next)).param("current", digest(current))
                .query((rs, row) -> new Session(rs.getObject("id",UUID.class), rs.getObject("account_id",UUID.class)))
                .optional().orElseThrow(() -> problem(HttpStatus.UNAUTHORIZED, "Sign in again."));
        Account account = accounts.findById(session.account()).filter(a -> a.isEnabled() && a.isVerified())
                .orElseThrow(() -> problem(HttpStatus.UNAUTHORIZED, "Sign in again."));
        return access(account, session.id(), next);
    }

    void logout(String refresh) {
        if (refresh != null) sql.sql("update auth_sessions set revoked_at=now() where refresh_digest=:digest")
                .param("digest", digest(refresh)).update();
    }

    private Login access(Account account, UUID session, String refresh) {
        Instant now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(SecurityConfig.ISSUER).subject(account.getId().toString())
                .issuedAt(now).expiresAt(now.plus(Duration.ofMinutes(8))).claim("sid",session.toString()).build();
        var token = jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new Login(token, refresh, Profile.from(account));
    }

    private void issueMail(Account account, String purpose, String path, String subject) {
        String token = randomToken();
        sql.sql("insert into action_tokens(digest,account_id,purpose,expires_at) values(:d,:a,:p,now()+interval '30 minutes')")
                .param("d",digest(token)).param("a",account.getId()).param("p",purpose).update();
        var message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(account.getEmail());
        message.setSubject(subject);
        message.setText("Open this link within 30 minutes:\n\n" + publicUrl + path + "#token=" + token);
        try {
            mail.send(message);
        } catch (MailException unavailable) {
            throw problem(HttpStatus.SERVICE_UNAVAILABLE,
                    "Email delivery is temporarily unavailable. Please try again later.");
        }
    }

    private Account consume(String token, String purpose) {
        var id = sql.sql("delete from action_tokens where digest=:d and purpose=:p and expires_at>now() returning account_id")
                .param("d",digest(token)).param("p",purpose).query(UUID.class).optional()
                .orElseThrow(() -> problem(HttpStatus.BAD_REQUEST, "The link is invalid or has expired."));
        return accounts.findById(id).filter(Account::isEnabled)
                .orElseThrow(() -> problem(HttpStatus.BAD_REQUEST, "The link is invalid or has expired."));
    }

    private static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String digest(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    private static String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    private static void enforcePassword(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw problem(HttpStatus.BAD_REQUEST, "Password must fit within 72 UTF-8 bytes.");
    }

    private static ResponseStatusException problem(HttpStatus status, String detail) {
        return new ResponseStatusException(status, detail);
    }

    record Login(String accessToken, String refresh, Profile profile) {}
    public record Profile(UUID id, UUID institutionId, String email, String displayName, Account.Role role) {
        public static Profile from(Account a) {
            return new Profile(a.getId(), a.getInstitutionId(), a.getEmail(), a.getDisplayName(), a.getRole());
        }
    }
}
