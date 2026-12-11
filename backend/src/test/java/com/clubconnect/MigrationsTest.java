package com.clubconnect;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import java.sql.DriverManager;
import static org.junit.jupiter.api.Assertions.*;

@Testcontainers(disabledWithoutDocker = true)
class MigrationsTest {
    @Container
    static final PostgreSQLContainer<?> database = new PostgreSQLContainer<>("postgres:17");

    @Test
    void migratesFreshPostgresAndDoesNotSeedDemoAccounts() throws Exception {
        var flyway=Flyway.configure().dataSource(database.getJdbcUrl(),database.getUsername(),database.getPassword()).load();
        assertEquals(9,flyway.migrate().migrationsExecuted);
        assertEquals(0,flyway.migrate().migrationsExecuted);
        try(var conn=DriverManager.getConnection(database.getJdbcUrl(),database.getUsername(),database.getPassword());
            var stmt=conn.createStatement();var rows=stmt.executeQuery("select count(*) from accounts")){
            assertTrue(rows.next());
            assertEquals(0,rows.getInt(1));
        }
        try(var conn=DriverManager.getConnection(database.getJdbcUrl(),database.getUsername(),database.getPassword());
            var stmt=conn.createStatement();var rows=stmt.executeQuery("select count(*) from information_schema.columns where table_schema='public' and table_name='clubs' and column_name in ('logo_data','logo_mime')")){
            assertTrue(rows.next());
            assertEquals(2,rows.getInt(1));
        }
    }
}
