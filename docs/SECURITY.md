# Security

Access tokens are short lived and held in browser memory. Each request checks the backing session in PostgreSQL. Refresh credentials are one-way digests and rotate atomically. Email verification and reset links use one-time random tokens represented by hashes in the database. Password changes through reset revoke active sessions. BCrypt rejects input exceeding its supported UTF-8 byte length.

Refresh cookies are HttpOnly and SameSite Strict. HTTPS production instances must keep Secure cookies enabled. Cookie-based operations also require a custom header, and CORS permits the configured application origin. Redis rate limits authentication and assistant entry points. Public registration always creates a student. Server-side role and institution checks precede management operations.

Attendance codes are signed, short-lived, and accepted only for an open session and a registered student. Checking in proves possession of the code, which can be shared. It does not independently prove presence. Certificate verification exposes event information and a document hash without exposing student names.

Never use the demo profile on a public system. Use separately generated database, mail and JWT credentials. The historical v1 checked-in database credential is absent from the current working file but can still exist in Git history. Treat it as compromised if ever used and rotate it outside this repository. Uploads are private by default, with per-target authorization, random storage keys, size, MIME and signature checks. Add antivirus scanning and an operational alerting process before public deployment. A full abuse review, security headers at the production proxy, and broader dependency scanning remain pending.
