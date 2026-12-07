# Architecture

```
Browser ── Express (server-rendered EJS, no client framework)
              ├─ routes/auth.ts     UC-3 register, verify, resend, SSO hook, logout
              ├─ routes/student.ts  UC-1, UC-2, UC-4, UC-5, UC-6
              ├─ routes/admin.ts    UC-7 directory, pilot metrics
              └─ routes/leader.ts   UC-8 orientation links
           domain/*                 business rules (pure functions over the DB)
           node:sqlite              single file DB (pilot scale)
           Email Delivery Service   any SMTP provider via SMTP_URL
           Campus SSO               OIDC, disabled until SJSU IT grants access
```

## Security and privacy choices

- Verification tokens: 256-bit random, stored only as SHA-256, single use, expire at exactly 24 h.
- Sessions: random id in an HttpOnly, SameSite=Lax cookie (Secure in production); CSRF token on every form.
- Strict Content-Security-Policy, `no-referrer`, `no-store`.
- Same response for new and existing emails at registration (no account probing).
- Deleting a profile cascades to interests, sessions and tokens in one statement.

## Campus SSO (Fawaz)

`/auth/sso` is a placeholder. When SJSU IT approves an OIDC client, set `SSO_ENABLED`, `SSO_ISSUER`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET` and implement the authorization-code flow (for example with `openid-client`), accepting only `@sjsu.edu` identities and reusing `createSession`.

## Scaling past the pilot

Swap `node:sqlite` for Postgres (the SQL is standard) and run more than one instance behind a load balancer.

## Reviewer demo sign-in

`DEMO_LOGIN=true` adds `/login` with one made-up account (`DEMO_EMAIL` / `DEMO_PASSWORD`). The password is stored as a scrypt hash, attempts are limited to 10 per 15 minutes per IP, and the account is recreated at sign-in if a reviewer deleted it. Students never have passwords; F-4 email verification is unchanged. Turn it off for the real pilot.
