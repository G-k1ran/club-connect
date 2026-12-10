package com.clubconnect.notifications;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.socket.*;
import org.springframework.web.socket.config.annotation.*;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class LiveNotifications extends TextWebSocketHandler {
    private final JdbcClient sql;
    private final StringRedisTemplate redis;
    private final ApplicationEventPublisher events;
    private final Map<String, Connection> connections = new ConcurrentHashMap<>();

    LiveNotifications(JdbcClient sql,StringRedisTemplate redis,ApplicationEventPublisher events) {
        this.sql=sql;this.redis=redis;this.events=events;
    }

    public void create(UUID account,String message) {
        sql.sql("insert into notifications(id,account_id,message) values(:id,:a,:m)")
                .param("id",UUID.randomUUID()).param("a",account).param("m",message).update();
        events.publishEvent(new Added(account));
    }

    @TransactionalEventListener(fallbackExecution=true)
    void onAdded(Added event) {
        for (var connection:connections.values()) {
            if (!connection.account().equals(event.account())) continue;
            var socket=connection.socket();
            try {
                if(active(connection.account(),connection.session())) socket.sendMessage(new TextMessage("{\"type\":\"notifications.changed\"}"));
                else socket.close(CloseStatus.POLICY_VIOLATION);
            } catch (Exception ignored) {
                try {socket.close(CloseStatus.SERVER_ERROR);} catch(java.io.IOException closed) { /* Peer is already unavailable. */ }
            }
        }
    }

    String issue(Jwt jwt) {
        String ticket=UUID.randomUUID().toString();
        redis.opsForValue().set("clubconnect:socket:"+ticket,jwt.getSubject()+":"+jwt.getClaimAsString("sid"),Duration.ofSeconds(25));
        return ticket;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession socket) throws Exception {
        String query=Objects.requireNonNull(socket.getUri()).getQuery();
        if(query==null||!query.matches("ticket=[a-f0-9-]{36}")) {socket.close(CloseStatus.POLICY_VIOLATION);return;}
        String identity=redis.opsForValue().getAndDelete("clubconnect:socket:"+query.substring(7));
        if(identity==null) {socket.close(CloseStatus.POLICY_VIOLATION);return;}
        String[] ids=identity.split(":",-1);
        UUID account=UUID.fromString(ids[0]);
        UUID session=UUID.fromString(ids[1]);
        if(!active(account,session)) {socket.close(CloseStatus.POLICY_VIOLATION);return;}
        connections.put(socket.getId(),new Connection(account,session,new ConcurrentWebSocketSessionDecorator(socket,5000,8192)));
        socket.sendMessage(new TextMessage("{\"type\":\"notifications.connected\"}"));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession socket,CloseStatus status) {connections.remove(socket.getId());}

    private boolean active(UUID account,UUID session) {
        return sql.sql("""
                select exists(select 1 from auth_sessions s join accounts a on a.id=s.account_id
                where s.id=:s and a.id=:a and a.enabled and s.revoked_at is null and s.expires_at>now())
                """).param("s",session).param("a",account).query(Boolean.class).single();
    }

    record Added(UUID account) {}
    record Connection(UUID account,UUID session,WebSocketSession socket) {}
}

@Configuration
@EnableWebSocket
class NotificationSocket implements WebSocketConfigurer {
    private final LiveNotifications live;
    private final String origin;
    NotificationSocket(LiveNotifications live,@Value("${clubconnect.public-url}") String origin) {
        this.live=live;this.origin=origin.replaceAll("/$","");
    }
    @Override public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(live,"/api/v1/public/notifications/socket").setAllowedOrigins(origin);
    }
}

@RestController
class NotificationTicketController {
    private final LiveNotifications live;
    private final com.clubconnect.security.AttemptLimiter limit;

    NotificationTicketController(LiveNotifications live,com.clubconnect.security.AttemptLimiter limit) {
        this.live=live;this.limit=limit;
    }

    @PostMapping("/api/v1/me/notifications/ticket")
    Map<String,String> ticket(@AuthenticationPrincipal Jwt jwt) {
        limit.check("notifications",jwt.getSubject(),15);
        try {return Map.of("ticket",live.issue(jwt));}
        catch (org.springframework.dao.DataAccessException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Live updates are temporarily unavailable.");
        }
    }
}
