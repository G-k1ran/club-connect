# Testing

```powershell
.\mvnw.cmd -f backend/pom.xml verify
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend audit --audit-level=high
```

Against the running dev stack, load `DEMO_PASSWORD` into the terminal and run `node scripts/smoke.mjs`. The script uses real PostgreSQL, Redis and Mailpit. It creates labelled development-only accounts and events, exercises concurrent registration, approval, QR attendance, PDF verification and revocation. Use disposable dev infrastructure.

To run browser tests, install Chromium via `npx playwright install chromium` in `frontend`, then run `npx playwright test`. On a machine with Edge, set `E2E_BROWSER_CHANNEL=msedge` as an alternative. Set `CAPTURE_SCREENSHOTS=1` to record actual desktop and mobile screenshots under `docs/screenshots`. See implementation status for commands actually executed and outstanding checks.
