package com.clubconnect.auth;

import com.clubconnect.security.AttemptLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.server.ResponseStatusException;
import java.time.Duration;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private static final String COOKIE = "club_refresh";
    private final AuthService auth;
    private final AccountRepository accounts;
    private final AttemptLimiter limiter;
    private final boolean secure;

    public AuthController(AuthService auth, AccountRepository accounts, AttemptLimiter limiter,
                          @Value("${clubconnect.secure-cookie}") boolean secure) {
        this.auth = auth;
        this.accounts = accounts;
        this.limiter = limiter;
        this.secure = secure;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void register(@Valid @RequestBody Registration input, HttpServletRequest request) {
        limiter.check("registration", request.getRemoteAddr(), 6);
        auth.register(input.institution(), input.email(), input.name(), input.password());
    }

    @PostMapping("/verify")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void verify(@Valid @RequestBody Token input) { auth.verify(input.token()); }

    @PostMapping("/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void forgot(@Valid @RequestBody EmailRequest input, HttpServletRequest request) {
        limiter.check("forgot", request.getRemoteAddr(), 5);
        auth.forgot(input.email());
    }

    @PostMapping("/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@Valid @RequestBody Reset input) { auth.reset(input.token(), input.password()); }

    @PostMapping("/login")
    Session login(@Valid @RequestBody Login input, HttpServletRequest request, HttpServletResponse response) {
        requireMarker(request);
        limiter.check("login", request.getRemoteAddr(), 15);
        return session(auth.login(input.email(), input.password()), response);
    }

    @PostMapping("/refresh")
    Session refresh(@CookieValue(name=COOKIE, required=false) String value,
                    HttpServletRequest request, HttpServletResponse response) {
        requireMarker(request);
        return session(auth.refresh(value), response);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@CookieValue(name=COOKIE, required=false) String value,
                HttpServletRequest request, HttpServletResponse response) {
        requireMarker(request);
        auth.logout(value);
        response.addHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO));
    }

    @GetMapping("/sessions")
    java.util.List<SessionInfo> sessions(@AuthenticationPrincipal Jwt jwt) {
        return auth.sessions(UUID.fromString(jwt.getSubject())).stream()
                .map(session-> new SessionInfo(session.id(),session.lastUsedAt(),session.expiresAt(),
                        session.id().toString().equals(jwt.getClaimAsString("sid")))).toList();
    }

    @DeleteMapping("/sessions/{session}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeSession(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID session,HttpServletResponse response) {
        auth.revoke(UUID.fromString(jwt.getSubject()),session);
        if(session.toString().equals(jwt.getClaimAsString("sid")))
            response.addHeader(HttpHeaders.SET_COOKIE,cookie("",Duration.ZERO));
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody ChangePassword input,HttpServletResponse response) {
        auth.changePassword(UUID.fromString(jwt.getSubject()),input.current(),input.replacement());
        response.addHeader(HttpHeaders.SET_COOKIE,cookie("",Duration.ZERO));
    }

    @GetMapping("/me")
    AuthService.Profile me(@AuthenticationPrincipal Jwt jwt) {
        return accounts.findById(UUID.fromString(jwt.getSubject())).map(AuthService.Profile::from).orElseThrow();
    }

    private Session session(AuthService.Login login, HttpServletResponse response) {
        response.addHeader(HttpHeaders.SET_COOKIE, cookie(login.refresh(), AuthService.REFRESH_LIFETIME));
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        return new Session(login.accessToken(), login.profile());
    }

    private String cookie(String value, Duration life) {
        return ResponseCookie.from(COOKIE, value).secure(secure).httpOnly(true).sameSite("Strict")
                .path("/api/v1/auth").maxAge(life).build().toString();
    }

    private void requireMarker(HttpServletRequest request) {
        if (!"1".equals(request.getHeader("X-Club-Connect")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Missing same-origin request header.");
    }

    public record Registration(@NotBlank @Size(max=60) String institution,
                               @NotBlank @Email @Size(max=254) String email,
                               @NotBlank @Size(max=120) String name,
                               @NotBlank @Size(min=12,max=72) String password) {}
    public record Login(@NotBlank @Email @Size(max=254) String email, @NotBlank @Size(max=72) String password) {}
    public record Token(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {}
    public record EmailRequest(@NotBlank @Email @Size(max=254) String email) {}
    public record Reset(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token,
                        @NotBlank @Size(min=12,max=72) String password) {}
    public record ChangePassword(@NotBlank @Size(max=72) String current,@NotBlank @Size(min=12,max=72) String replacement) {}
    public record SessionInfo(UUID id,java.time.OffsetDateTime lastUsedAt,java.time.OffsetDateTime expiresAt,boolean current) {}
    public record Session(String accessToken, AuthService.Profile profile) {}
}
