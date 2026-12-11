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

## Vercel frontend with a hosted Java backend

1. Deploy the Java service with repository root as the Docker build context, `backend/Dockerfile` as the Dockerfile, and `/actuator/health` as the health path. Configure PostgreSQL, Redis, SMTP, and private persistent upload storage before inviting real users.
2. Once the backend has a public HTTPS URL, run `node scripts/configure-vercel.mjs https://YOUR-BACKEND` from the repository root. This creates the Vercel API proxy and React route fallback. Use `--print` to inspect the generated configuration without creating a file.
3. In Vercel, import the GitHub repository with `frontend` as its Root Directory, select Vite, and set `VITE_INSTITUTION` to the same slug as the backend institution. Set backend `PUBLIC_URL` to the chosen frontend origin so verification and password-reset links return to the hosted site.
4. Verify registration and email delivery, sign-in and refresh cookies, booking and cancellations, authenticated uploads, and notification delivery on the hosted deployment. Notifications already poll in the background when a WebSocket connection is unavailable.

### Public frontend preview

For a deployment before the backend is available, set `VITE_FRONTEND_PREVIEW=true` at build time. This shows the visitor guide and service status without presenting sign-in forms or requesting data from an unavailable API. A Vercel build with this setting needs a React route fallback but no API rewrite. Set up the backend and its API rewrite, then remove the preview flag and redeploy to enable the full application.

## Render free backend blueprint

The root `render.yaml` describes a free Spring Boot service, Render PostgreSQL, and Redis in Singapore. The `render` Spring profile adapts Render's PostgreSQL connection string for JDBC. It uses the production security profile and bootstraps a CBIT administrator without creating demo accounts. All three hosting resources are on free plans.

1. Open [Render New Blueprint](https://dashboard.render.com/blueprint/new?repo=https%3A%2F%2Fgithub.com%2FG-k1ran%2Fclub-connect), connect `G-k1ran/club-connect`, and select the `main` branch.
2. At blueprint creation, supply `BOOTSTRAP_ADMIN_EMAIL` using an email address you can access. Student accounts can use personal email addresses; email verification is still required. The generated administrator password is stored in Render's environment settings. Set Brevo SMTP username, SMTP key, and a sender address you can verify. The blueprint uses Brevo's free supported port 2525. Keep secrets in Render, not GitHub or chat. Email delivery will fail until working credentials are set.
3. Apply the blueprint and wait for `/actuator/health` to pass. Copy the service's public HTTPS URL. In the Vercel frontend root, create the API proxy with `node scripts/configure-vercel.mjs https://YOUR-RENDER-SERVICE.onrender.com`. Set `VITE_INSTITUTION=cbit`, remove preview mode, and redeploy the full React application.
4. Check that club listings, registration and inbox verification, role-scoped sign-in, event bookings, cancellation, QR check-in, certificates, uploads, and logout work.

### Keep the free Render API warm and verify its club feed

Render Free web services sleep after 15 minutes without inbound traffic. To reduce cold starts, create a free HTTP(s) monitor in an account you control (for example, UptimeRobot):

- URL: `https://cbit-club-connect-api-gkiran.onrender.com/api/v1/public/cbit/clubs`
- Check interval: 5 minutes
- Expected status: HTTP 200
- Optional keyword check: `Chaitanya Sudhee`

This endpoint reads the CBIT directory from PostgreSQL, so the monitor both wakes the backend and checks that the seeded directory is being served. Monitoring can be delayed or unavailable; it does not make the free service a production availability guarantee. If the response is empty or the keyword is absent, check the latest Render deploy and database migration logs.

### Render email delivery

The Render Blueprint already declares Brevo SMTP on port `2525`. In the Render service’s **Environment** page, configure these private values after creating a Brevo account and verifying a sender address:

- `SMTP_USERNAME`: the SMTP login from Brevo
- `SMTP_PASSWORD`: the Brevo SMTP key (not an account password)
- `SMTP_FROM`: the verified sender address

Save the values and let Render redeploy. Then register with a mailbox you can access and verify that the message arrives. Until those three values work, signup and password-reset requests return a clear temporary email-delivery error; verification remains enabled and is not bypassed.

This configuration costs $0 while providers keep the free plans and the usage stays inside their quotas. Render free web services sleep after 15 minutes of inactivity, use ephemeral filesystems, and free Postgres expires after 30 days. Uploaded files disappear on restart, Redis data can reset, and student data in Render Postgres must be migrated before the 30-day expiry. Render blocks outbound SMTP ports 25, 465 and 587, so the blueprint uses Brevo SMTP on 2525. Brevo can replace free-domain senders with a Brevo sender domain; use a verified sender and check actual delivery before inviting users. Do not treat this free deployment as reliable storage for real student personal data. [Render free-plan limits](https://render.com/docs/free), [Render SMTP limits](https://render.com/articles/can-i-send-email-over-smtp-from-render), [Brevo sender requirements](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders), [Brevo SMTP ports](https://help.brevo.com/hc/en-us/articles/10905415650322-Which-SMTP-port-should-I-use-Port-587-465-or-2525).
