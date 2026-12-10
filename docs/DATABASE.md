# Database

Flyway creates the new PostgreSQL schema. Hibernate validates account mappings and never creates or drops production tables. References carry institution IDs where a cross-tenant write could otherwise succeed. Store event times as PostgreSQL `timestamptz` and render them in Asia/Kolkata.

```mermaid
erDiagram
  INSTITUTIONS ||--o{ ACCOUNTS : contains
  INSTITUTIONS ||--o{ CLUBS : operates
  ACCOUNTS ||--o{ AUTH_SESSIONS : authenticates
  ACCOUNTS ||--o{ ACTION_TOKENS : verifies
  ACCOUNTS ||--o| STUDENT_PROFILES : describes
  ACCOUNTS ||--o{ CLUB_ASSIGNMENTS : assigned
  CLUBS ||--o{ CLUB_ASSIGNMENTS : scopes
  CLUBS ||--o{ MEMBERSHIPS : offers
  CLUBS ||--o{ EVENTS : hosts
  EVENTS ||--o{ REGISTRATIONS : reserves
  ACCOUNTS ||--o{ REGISTRATIONS : registers
  EVENTS ||--o{ ATTENDANCE_SESSIONS : opens
  REGISTRATIONS ||--o| ATTENDANCE_RECORDS : validates
  ATTENDANCE_RECORDS ||--o| CERTIFICATES : qualifies
  ATTENDANCE_RECORDS ||--o| POINT_TRANSACTIONS : earns
  CERTIFICATES ||--o{ CERTIFICATE_DOWNLOADS : tracks
  ACCOUNTS ||--o{ NOTIFICATIONS : receives
  ACCOUNTS ||--o{ AUDIT_LOGS : records
```

V1 adds the campus core and accounts. V2 adds attendance, points and certificates. V3 adds GIN indexes for public full-text search. V4 adds community and feedback tables. V5 adds recruitment and finance, V6 adds private file metadata, and V7 correlates audit entries with requests. Back up before migrations and rehearse restoration in staging. Rolling back application code does not reverse Flyway migrations.
