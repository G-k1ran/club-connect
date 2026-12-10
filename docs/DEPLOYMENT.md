# Local infrastructure and deployment

## Compose

Fill a private `.env` from the example. Start everything with `docker compose up --build -d`. For a split host development setup, run `docker compose up -d postgres redis mailpit`, export the corresponding backend environment variables in the terminal, and use:

```powershell
.\mvnw.cmd -f backend/pom.xml spring-boot:run
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

For a previously built frontend, `node scripts/serve.mjs` serves it through a same-origin loopback proxy. Stop Compose with `docker compose down` (keeps PostgreSQL data). For foreground host processes use Ctrl+C. For the workstation PostgreSQL cluster use `.\.local\postgres\bin\pg_ctl.exe stop -D .local/postgres-data -m fast`.

## Workstation preview

Where local Windows script execution is permitted, `.\scripts\restart-workstation-backend.ps1` restarts the already-provisioned PostgreSQL-backed instance using the existing workstation credentials. In a second terminal run `node scripts/serve.mjs` from the repository root after building the frontend.

## Optional local model

```powershell
ollama pull qwen2.5:1.5b
ollama serve
$env:AI_CHAT_MODEL = 'ollama'
$env:OLLAMA_URL = 'http://localhost:11434'
$env:OLLAMA_CHAT_MODEL = 'qwen2.5:1.5b'
```

Restart the backend with those variables. Ollama can already be running as a desktop process. A container needs an explicit internal URL that reaches the host model.

## Production prerequisites

Use a dedicated managed or self-hosted PostgreSQL database and an application role, Redis on a private network with authentication, a verified SMTP sender, and HTTPS at the edge. Set `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD`, `JWT_SECRET`, `PUBLIC_URL`, `SECURE_COOKIE=true`, and the SMTP and Redis variables. Use `SPRING_PROFILES_ACTIVE=prod` and keep the dev profile disabled. Mount persistent private storage at the configured `UPLOAD_DIRECTORY`. At first startup, provision the institution with `BOOTSTRAP_INSTITUTION_SLUG`, `BOOTSTRAP_INSTITUTION_NAME`, `BOOTSTRAP_INSTITUTION_EMAIL_DOMAIN`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD`. Remove bootstrap secrets from the deployment environment after successful initialization. Build the frontend with the matching `VITE_INSTITUTION` slug. Use a reverse proxy that forwards WebSocket upgrades and does not log ticket query strings.

The provided Compose stack is a local development configuration. Review migration, restore, access logs, mail delivery, version pinning, dependency security and health monitoring before exposing a real campus deployment.
