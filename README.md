# Club Connect 2.0

**Discover. Connect. Participate. Grow.**

Club Connect is a campus engagement platform built around the student journey from discovering a club to receiving a verifiable event certificate. CBIT, Hyderabad is the intended first institution. The supplied local catalogue is clearly labelled demonstration data.

## What runs

- Public club discovery, PostgreSQL search, event listings, and a campus calendar with ICS export.
- Student signup, email verification, password reset, role-specific dashboards, and scoped club assignments.
- Membership applications, event review and publishing, capacity-safe bookings, and automatic waitlists.
- Signed QR attendance, manual marking, participation points, PDF certificates and public verification.
- Persistent notifications with a WebSocket signal and polling fallback.
- Interest-based recommendations and a campus search assistant with optional local Ollama generation.

React and TypeScript run in `frontend/`. Java 21 and Spring Boot run the modular backend in `backend/`. PostgreSQL, Flyway, Redis, and Mailpit provide the local infrastructure. The original MySQL application stays in the repository for migration reference.

## Screenshots

[Desktop homepage](docs/screenshots/home-desktop.png) · [Mobile homepage](docs/screenshots/home-mobile.png)

## Quick start

Requirements are Docker Compose v2, Java 21, and Node 24 for host builds and tests. From the repository root:

```powershell
Copy-Item .env.example .env
notepad .env
docker compose up --build -d
```

Set strong random values for `DATABASE_PASSWORD`, `JWT_SECRET` (32 bytes or longer), and `DEMO_PASSWORD` (16 to 72 ASCII characters). Use the supplied local-only `dev` profile. Open [Club Connect](http://localhost:5173/), [Swagger UI](http://localhost:8090/swagger-ui/index.html), or [Mailpit](http://localhost:8025/).

| Demo role | Email |
| --- | --- |
| Student | `student@demo.clubconnect.test` |
| Club head | `head@demo.clubconnect.test` |
| Faculty coordinator | `faculty@demo.clubconnect.test` |
| Super admin | `admin@demo.clubconnect.test` |

Each account uses the `DEMO_PASSWORD` supplied before the first dev boot. This workstation's generated credentials are stored in ignored `.local/v2.env`. Do not commit or share that file.

```powershell
npm.cmd --prefix frontend ci
.\mvnw.cmd -f backend/pom.xml verify
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
docker compose down
```

The original database is independent. See [migration](docs/MIGRATION.md), [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API](docs/API.md), [security](docs/SECURITY.md), [AI](docs/AI_SYSTEM.md), [deployment](docs/DEPLOYMENT.md), [testing](docs/TESTING.md), and the [user guide](docs/USER_GUIDE.md). [Implementation status](docs/IMPLEMENTATION_STATUS.md) lists verified coverage and work still required.

Contributions should use focused changes, keep database modifications additive through Flyway, include role and tenant checks for new APIs, and run the tests for the affected workflow.
