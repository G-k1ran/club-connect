package com.clubconnect.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.core.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.*;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

@Configuration
public class SecurityConfig {
    public static final String ISSUER = "club-connect";
    private final SecretKeySpec secret;

    public SecurityConfig(@Value("${clubconnect.jwt-secret}") String text) {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 bytes.");
        secret = new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean BCryptPasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean JwtEncoder jwtEncoder() { return new NimbusJwtEncoder(new ImmutableSecret<>(secret)); }

    @Bean JwtDecoder jwtDecoder(JdbcClient sql) {
        var decoder = NimbusJwtDecoder.withSecretKey(secret).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(ISSUER), jwt -> {
            try {
                UUID account = UUID.fromString(jwt.getSubject());
                UUID session = UUID.fromString(jwt.getClaimAsString("sid"));
                boolean active = sql.sql("""
                        select exists(select 1 from auth_sessions s join accounts a on a.id = s.account_id
                        where s.id = :sid and a.id = :id and a.enabled and a.verified
                        and s.revoked_at is null and s.expires_at > now())
                        """).param("sid", session).param("id", account).query(Boolean.class).single();
                if (active) return OAuth2TokenValidatorResult.success();
            } catch (IllegalArgumentException | NullPointerException ignored) {
                // Missing or malformed identifiers invalidate the token.
            }
            return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Session is inactive.", null));
        }));
        return decoder;
    }

    @Bean SecurityFilterChain web(HttpSecurity http) throws Exception {
        return http.cors(cors -> {}).csrf(csrf -> csrf.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(rules -> rules
                        .requestMatchers("/actuator/health", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html",
                                "/api/v1/public/**", "/api/v1/attachments/public/**", "/api/v1/auth/register", "/api/v1/auth/login",
                                "/api/v1/auth/verify", "/api/v1/auth/forgot", "/api/v1/auth/reset",
                                "/api/v1/auth/refresh", "/api/v1/auth/logout").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(oauth -> oauth.jwt(jwt -> {})).build();
    }

    @Bean CorsConfigurationSource cors(@Value("${clubconnect.public-url}") String publicUrl) {
        var source = new UrlBasedCorsConfigurationSource();
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(java.net.URI.create(publicUrl).resolve("/").toString().replaceAll("/$", "")));
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Club-Connect"));
        cors.setAllowCredentials(true);
        source.registerCorsConfiguration("/api/**", cors);
        return source;
    }
}
