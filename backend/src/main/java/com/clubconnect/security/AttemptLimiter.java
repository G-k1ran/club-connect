package com.clubconnect.security;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.List;

@Component
public class AttemptLimiter {
    private static final DefaultRedisScript<Long> INCREMENT = new DefaultRedisScript<>(
            "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 75) end; return n", Long.class);
    private final StringRedisTemplate redis;

    public AttemptLimiter(StringRedisTemplate redis) { this.redis = redis; }

    public void check(String action, String address, int limit) {
        long minute = Instant.now().getEpochSecond() / 60;
        Long attempts;
        try {
            attempts = redis.execute(INCREMENT, List.of("clubconnect:rate:" + action + ":" + address + ":" + minute));
        } catch (org.springframework.dao.DataAccessException unavailable) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Sign-in protection is temporarily unavailable.");
        }
        if (attempts == null || attempts > limit) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many requests. Try again in a minute.");
        }
    }
}
