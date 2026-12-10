# Architecture

```mermaid
flowchart LR
  Browser[React application] --> Proxy[Same-origin proxy]
  Proxy --> API[Spring MVC modular monolith]
  Proxy --> Live[Spring WebSocket]
  API --> PG[(PostgreSQL / Flyway)]
  API --> Redis[(Redis)]
  API --> SMTP[SMTP / Mailpit]
  API --> Ollama[Optional Ollama]
  Live --> Redis
  Live --> PG
```

Controllers accept validated records. Services enforce institution scope and club assignments, perform workflow transitions, and record audit entries. Spring Data JPA maps account identity. JdbcClient handles explicit transactional SQL, composite tenant relationships, ordered waitlists, and PostgreSQL search. Account entities encapsulate verification and password changes. Constructor injection supplies repositories, mail, security, and inference provider abstractions.

```mermaid
sequenceDiagram
  Browser->>API: Credentials and same-origin marker
  API->>Redis: Rate check
  API->>PostgreSQL: Verify account and insert session
  API-->>Browser: Short-lived JWT + HttpOnly refresh cookie
  Browser->>API: Bearer token
  API->>PostgreSQL: Confirm session remains active
  Browser->>API: Refresh cookie and marker
  API->>PostgreSQL: Rotate stored refresh digest
```

```mermaid
flowchart LR
  Draft --> Pending[Pending approval]
  Pending --> Approved
  Pending --> Rejected
  Rejected --> Pending
  Approved --> Published
  Published --> Ongoing
  Ongoing --> Completed
```

Seat booking and cancellation serialize on the event row. Check-in and event completion use the same lock. Point and certificate uniqueness constraints provide a second line of protection against duplicated awards.
