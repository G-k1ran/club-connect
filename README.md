# Club Connect

<p align="center">
  <img src="frontend/public/club-connect-logo.webp" alt="Club Connect chrome emblem under a starry sky" width="180" />
</p>

<h3 align="center">Discover. Connect. Participate. Grow.</h3>

<p align="center">
  A campus engagement and club management platform for CBIT, Hyderabad.
  <br />
  <a href="https://club-connect-gold.vercel.app">Open the live website</a> ·
  <a href="https://club-connect-gold.vercel.app/roadmap">Product status and roadmap</a>
</p>

Club Connect began as a Java campus-club project and has been expanded into a full-stack web application. The aim is to help students discover CBIT clubs, apply for membership, find and register for events, and keep their campus activities in one place. Club heads and administrators have scoped tools for managing clubs, membership, events, and accounts.

## What is included

- Public landing page, searchable CBIT clubs directory, campus event listings, and calendar with downloadable event reminders.
- Student registration, email verification, password recovery, profile pictures, role-aware workspaces, and club membership applications.
- Super admin account directory and club access assignments; club heads are scoped to their assigned clubs.
- Club profile and image management. Club photos sourced from the official CBIT club directory appear as defaults where available. An uploaded club image takes precedence and is used throughout directory and event views.
- Event creation and approval, registration, capacity management, waitlists, QR attendance, notifications, PDF certificates, and public certificate verification.
- Campus search and recommendations, with an optional AI provider and a deterministic search fallback.
- A public roadmap that describes current setup requirements and features still in progress.

## Product status

See the [live product roadmap](https://club-connect-gold.vercel.app/roadmap) for user-facing availability, including event listings that depend on club submissions, mail-provider setup, optional AI configuration, expanded end-to-end coverage, Docker-dependent migration automation, and planned frontend bundle optimization. The website distinguishes these engineering and setup limits from features that are available now.

## Technology

| Area | Technologies |
| --- | --- |
| Frontend | React, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS, Lucide, Motion |
| Backend | Java 21, Spring Boot, Spring MVC, Spring Security, Spring Data JPA, Hibernate |
| Data and local services | PostgreSQL, Flyway, Redis, Mailpit, Docker Compose |
| Testing | JUnit 5, Mockito, Vitest, React Testing Library, Playwright |
| Hosting | Vercel frontend, Render API and PostgreSQL |

The backend is a modular monolith with DTO-based APIs, service and repository layers, database migrations, and backend-enforced authorization. The original MySQL Java project is retained in the repository for migration reference. See [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [API](docs/API.md), [security](docs/SECURITY.md), and [migration](docs/MIGRATION.md).

### Roles

- `STUDENT` — discover clubs, apply, register for events, manage profile and calendar.
- `CLUB_HEAD` — manage assigned club content, members, events, and attendance.
- `FACULTY_COORDINATOR` — review and oversee clubs within assigned scope.
- `SUPER_ADMIN` — manage users, role and club access, and institution-wide settings.

Privileged roles are assigned by authorized administrators, not through open registration.

## Official club photos and image rights

The seven bundled CBIT club photos are publicly displayed alongside the corresponding club names by the [official CBIT Students’ Clubs directory](https://www.cbit.ac.in/campuslife_post/students-clubs/). They are photographs, not official logo artwork. Their original copyright and usage terms belong to their respective owners and are not relicensed by this repository’s MIT license. Each file and original source URL:

- `frontend/public/clubs/sudhee.jpg` — [CBIT image](https://www.cbit.ac.in/wp-content/uploads/2019/01/around-CBIT.jpg)
- `frontend/public/clubs/saahithi.jpg` — [CBIT image](https://www.cbit.ac.in/wp-content/uploads/2019/01/campus-1.jpg)
- `frontend/public/clubs/samskruthi.png` — [CBIT image](https://cbit.ac.in/wp-content/uploads/2019/01/samskruthi.png)
- `frontend/public/clubs/kreeda.jpg` — [CBIT image](https://www.cbit.ac.in/wp-content/uploads/2019/01/sports.jpg)
- `frontend/public/clubs/seva.png` — [CBIT image](https://cbit.ac.in/wp-content/uploads/2021/12/seva.png)
- `frontend/public/clubs/chaaya.png` — [CBIT image](https://www.cbit.ac.in/wp-content/uploads/2019/01/chaaya.png)
- `frontend/public/clubs/smriti.jpg` — [CBIT image](https://www.cbit.ac.in/wp-content/uploads/2019/01/clubs.jpg)

Administrators can replace these displayed photos with club-approved imagery using the logo controls. Uploaded images are stored by the application and take priority over the bundled fallback.

## Screenshots

These are screenshots from the application, not mockups:

| Desktop | Mobile |
| --- | --- |
| ![Club Connect desktop home page](docs/screenshots/home-desktop.png) | ![Club Connect mobile home page](docs/screenshots/home-mobile.png) |

## Run locally

Requirements: Docker Compose v2, Java 21, and Node.js 24 for host builds and tests.

```powershell
Copy-Item .env.example .env
notepad .env
docker compose up --build -d
```

Set strong random values for `DATABASE_PASSWORD`, `JWT_SECRET` (32 bytes or longer), and `DEMO_PASSWORD` (16–72 ASCII characters). The `dev` profile seeds local demonstration accounts. Never enable demo accounts or predictable credentials in production.

- Website: <http://localhost:5173>
- Swagger UI: <http://localhost:8090/swagger-ui/index.html>
- Mailpit: <http://localhost:8025>

Demo account emails are `student@demo.clubconnect.test`, `head@demo.clubconnect.test`, `faculty@demo.clubconnect.test`, and `admin@demo.clubconnect.test`. All use the `DEMO_PASSWORD` set before first development boot. Machine-specific generated values are kept in ignored `.local/v2.env`; do not commit or share them.

### Build and test

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.\mvnw.cmd -f backend/pom.xml verify
```

Run the Docker-dependent migration/integration checks with Docker available. The frontend production build currently emits a bundle-size advisory; see the [roadmap](https://club-connect-gold.vercel.app/roadmap). For complete commands and setup details, see [testing](docs/TESTING.md) and [deployment](docs/DEPLOYMENT.md).

## Deployment

- Live frontend: <https://club-connect-gold.vercel.app>
- Render API: <https://cbit-club-connect-api-gkiran.onrender.com>

The site is deployed from GitHub and frontend changes are published through Vercel. The hosted backend and database use Render. Set production secrets and mail-provider configuration through the hosting dashboards; never commit them. See [deployment documentation](docs/DEPLOYMENT.md).

## Project history and current scope

Work progressed from the original Java club project through a Java/Spring backend and React interface, then added CBIT club data, role-scoped management, account and club image handling, event calendars, membership and event workflows, and a public-facing cover page. Recent usability work aligned directory cards, improved club image reuse, simplified logo controls, and documented which capabilities are ready versus still planned. The original project remains available as reference; the modern app is the deployable product.

This is an evolving campus platform. Live club event availability depends on clubs publishing approved events, email delivery depends on the configured provider, and optional AI generation requires an available model. The roadmap lists known limitations honestly; features marked “Coming soon” are not presented as active.

## License

The software in this repository is provided under the [MIT License](LICENSE). The license applies to project code and does not grant rights to third-party or CBIT-sourced photographs, trademarks, or logos. Refer to the image attribution and rights note above for the bundled club photos.

## Contributing

Use focused changes, preserve existing data, add database changes through additive Flyway migrations, and enforce role and institution scope in backend APIs. Run relevant checks before opening a pull request. Do not include credentials, tokens, student personal data, or unapproved club imagery.
