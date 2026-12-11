# Club Connect 2.0 implementation status

## Repository and running environment

- Active branch: `feature/club-connect-v2`, created from original commit `839929e`.
- Local branch: `feature/club-connect-v2`. The repository currently has substantial staged implementation work from the previous development session; preserve it when committing.
- The private `G-k1ran/club-connect` repository is deployed from `main`, latest verified commit `a6354b0f6978cdeae2ff6158a132b88f9c5bb50c`.
- Public frontend: https://club-connect-gold.vercel.app. It serves the React application and proxies API calls to Render.
- Render backend `cbit-club-connect-api-gkiran` is live in Singapore on the free plan at https://cbit-club-connect-api-gkiran.onrender.com. `GET /api/v1/public/cbit/clubs` returned HTTP 200 with an empty array before migration V8.
- Local app: http://localhost:5173. API: http://localhost:8090. Swagger: http://localhost:8090/swagger-ui/index.html. Mailpit: http://localhost:8025.
- V2 uses a dedicated PostgreSQL demo database. The smoke-test instance uses a separate PostgreSQL database. The original MySQL application and database were preserved. The legacy app packaged successfully, and its context test failed without MySQL.
- The repository and bundled ZIP contained no verified club catalogue or database export. Local sample clubs are explicitly identified as demonstration data. Migration V8 now seeds the official CBIT directory names and preserves any existing records.

## Implemented

| Area | Working scope |
| --- | --- |
| Infrastructure | Dedicated React/TypeScript and Java 21/Spring Boot applications, PostgreSQL Flyway migrations, Redis, Mailpit, OpenAPI, Dockerfiles, Compose configuration, CI workflow |
| Identity and access | Student signup, email verification, reset, BCrypt, short-lived JWTs, refresh rotation, session revocation, password change, profile editing, four roles, backend tenant and club scope, dev-only demo accounts, environment-based institution bootstrap |
| Campus | Club catalogue, search and pagination, student applications and club-head decisions, scoped staff dashboards, administrator accounts and assignments, audit history and request IDs |
| Events | Drafts, faculty review and rejection, publishing, capacity-safe booking, duplicate prevention, waitlist promotion, cancellation, campus calendar, ICS export |
| Attendance and awards | Expiring signed QR plus manual fallback, duplicate prevention, assigned roster, completed-event points, PDF certificates with SHA-256, verification QR, revocation and download history |
| Community | Membership-scoped discussions, comments, reactions, reporting, pinning and removal. Event feedback includes separate ratings, aggregate distributions and anonymous club reporting |
| Recruitment and finance | Published opportunities, applications, interview schedules and private notes. Annual allocations, scoped faculty approval, expenses, budget limits, CSV export and private attachments |
| Files | Local private storage abstraction, owned or club-scoped retrieval, generated filenames, size and signature checks for resumes, receipts and image attachments |
| Discovery | PostgreSQL public text search, interest-weighted recommendations and explanations, source-based assistant, optional Spring AI/Ollama adapter |
| Analytics and notifications | Actual weekly attendance, registrations and points, date and club filters, charts and tables, persistent notifications with a short-lived WebSocket ticket and REST fallback |

## Verification

- Maven verify passed four tests. The Docker-backed Testcontainers migration test was skipped because no Docker daemon was accessible. All seven Flyway migrations ran independently against the actual local PostgreSQL server.
- Frontend lint, TypeScript/Vite production build, two Vitest tests and a clean npm audit passed. Windows Application Control blocked the Windows Rollup native module. The frontend was built with Linux Node in Ubuntu WSL.
- Ten Playwright checks passed across desktop and mobile, exercising sign-in, route protection, directory and global search, calendar and ICS export. Screenshots are in [desktop](screenshots/home-desktop.png) and [mobile](screenshots/home-mobile.png).
- `scripts/smoke.mjs` exercised real Mailpit verification and reset, four roles, club assignment rules, approval and event publishing, concurrent registration, waitlist promotion, signed QR attendance, duplicate prevention, points, PDF fingerprint, certificate revocation, WebSocket delivery, private review data, anonymous feedback, uploads, budget constraints, scoped analytics, session revocation, draft edits, cancellation and audit request correlation.
- Compose YAML passed `docker-compose config --quiet`. Building and starting the Compose stack and running CI still require a Docker-capable environment. The local app ran with PostgreSQL, Redis, and Mailpit started outside Docker.
- Ollama is installed but has no model on this workstation. The session policy blocked the launch command for a separate project-scoped model process, so only the deterministic search assistant was exercised.
- Production packaging after making the institution email domain optional completed with `mvnw.cmd -B -ntp -f backend/pom.xml -DskipTests package`. Render Blueprint YAML parses and all declared Render resources use the free plan. Automated tests were not run during the current club-directory update.
- Migration V8, category filter options and official-source attribution are implementation changes in progress. It seeds 61 idempotent records from CBIT’s clubs and chapters page. Verify a successful Render deployment and a non-empty public clubs endpoint before calling them live.
- Current update verification: `mvnw.cmd -B -ntp -f backend/pom.xml -DskipTests package` succeeded; `npm.cmd run build` succeeded. Maven tests were skipped; V8 has not yet been applied to the production database.

## Incomplete requirements

| Area | Missing or unverified |
| --- | --- |
| Identity | Google OAuth, security alerts for suspicious sign-in patterns, customizable permission grants, exhaustive cross-institution integration tests |
| Campus administration | Normalized departments, academic years and semesters, editable categories, faculty reporting and institution settings, system-health dashboard |
| Directory and events | Full profiles with executive teams, galleries, contact/social fields; saved events; public asset rendering; optimized full event editing for all lifecycle cases; online event and eligibility fields; reminders and participant CSV. Official CBIT names are in migration V8 but still need production deployment verification. |
| Attendance and awards | Camera test on a physical device, automatic QR refresh and presence validation are unverified; richer correction history and CSV exports, configurable certificate template selection, international font coverage, badges, achievements and opt-in leaderboards |
| Notifications and community | Preferences, reminder scheduling and outbound notification mail, moderator report queue, discussion pagination, announcement-specific tooling and indexing |
| Recruitment and finance | Structured per-question forms and fine-grained interview workflow, faculty recruitment oversight, stronger attachment scanning and S3-compatible provider, richer multi-year finance reports |
| AI and analytics | Confirmed Ollama inference, embeddings, pgvector, semantic retrieval, chat history and streaming, optional external providers, AI drafting, sentiment, deeper personalization and broader cross-domain analytics/report exports |
| Production readiness | Brevo SMTP credentials and verified sender are not configured; external uptime monitoring needs an account-owned monitor; full container runtime and CI validation, cross-browser/device accessibility audit, full Java dependency vulnerability audit, load testing, backup/restore rehearsal and security review |

## Deployment follow-up

- The current Vercel and Render services are live. Render uses GitHub `main` for automatic deploys; verify the new commit reaches `live` before testing the directory feed.
- A personal email can be used because `BOOTSTRAP_INSTITUTION_EMAIL_DOMAIN` is empty. Keep verification enabled. Render Blueprint already declares Brevo SMTP on port 2525, but SMTP username, SMTP password and a verified sender address must be entered as private Render environment variables before signup and password-reset email can work.
- For free wake-up monitoring, add an UptimeRobot HTTP(s) monitor at `https://cbit-club-connect-api-gkiran.onrender.com/api/v1/public/cbit/clubs`, with a five-minute interval and keyword `Chaitanya Sudhee`. The endpoint both wakes the API and verifies that the CBIT data feed is present. Monitoring is not a guarantee of uninterrupted availability.
- Render Free web services spin down after 15 minutes without inbound traffic, and the first request takes about a minute to wake them. Free Render Postgres has a 30-day expiry; uploads use ephemeral local storage. A production launch with real student data needs database backup/retention and durable file storage.

Payment processing is intentionally absent from the V2 default because no legitimate provider was configured. The site is usable locally without any external AI or payment account. Resume from the first unfinished item in implementation phase order, keeping demo and test databases separate from institutional data.
