# Admin sessions — persistent, revocable sessions

**Current UI/transport: Admin access v5.** See [admin-body-transport.md](./admin-body-transport.md)
for the fix for "password was accepted, but the sign-in session did not reach the server".
The underlying v4 session table and tokens described below remain in use; no new migration is needed.

## Reproduced screenshot failure

The v3 resolver checked a browser-wide `vt_admin_signed_out=1` cookie **before**
checking the freshly issued credential. A retained/path-scoped logout cookie
could therefore cause this sequence:

1. `/api/admin/login` returns 200 (password correct).
2. `/api/admin/overview` returns 401 (old logout marker vetoes new token).
3. The client discards the new credential and shows "session is no longer valid".

This was reproduced in Chromium by setting the old marker on `/api/admin`.
The new flow no longer reads that marker for authorization.

## Session model

- `admin_sessions` is the only new table. Existing admins, passwords, drivers,
  bookings, calls and reviews are unchanged.
- Each verified login gets a fresh 256-bit random token (`nv4_…`). Only its
  SHA-256 digest is stored in PostgreSQL.
- The session has an admin foreign key, a seven-day expiry, a password-hash
  fingerprint, and an optional revocation timestamp.
- PostgreSQL time is used for both issuance and expiration checks. The browser
  clock and `AUTH_SECRET` do not control admin-session validity.
- Sessions persist across server restarts and are shared by server workers.
- Logout revokes the tokens presented by that browser in the database. It does
  **not** set a global flag that can block subsequent logins. Other devices'
  sessions are not revoked unless their credential is presented to logout.
- Password reset changes the credential fingerprint and invalidates existing
  admin sessions automatically. Deleting an admin cascades to their sessions.
- The HttpOnly cookie is now `nv_admin_session_v4`. The same secret capability
  can be sent using the existing Bearer or `X-Nattu-Vandi-Session` transports
  when browser cookies are unavailable. All transports use identical database
  validation; none bypass authentication.
- Legacy JWTs and logout-marker cookies cannot veto valid v4 sessions. Old
  admin JWTs intentionally require one fresh sign-in after upgrading. Driver
  JWT/session-version behavior remains unchanged.

## Client behavior

- Successful credentials are followed by `/api/admin/me` verification **before**
  displaying the dashboard. If transport fails, the entered form values stay
  present and the error says that session delivery failed, not that it expired.
- Invalid/old saved sessions on initial page load are cleared quietly. An
  unauthenticated visit does not display a red expired-session error.
- A delayed 401 for an older credential cannot erase a newer login. Storage is
  cleared conditionally; an unrelated new token in another tab is preserved.
- **Reset saved sign-in** revokes the current server session and clears only
  admin sign-in artifacts. Customer bookings and profile storage are retained.
- Basic HTML-form login uses the same session table and works without JS.
  `/admin/basic` remains a read-only server-rendered compatibility overview.

## Deploy

```bash
npx drizzle-kit push
npm run build
```

Apply the additive schema before starting v4. `docs/admin-session-v4.sql` is an
SQL alternative for the current PostgreSQL app (not a Supabase Auth migration).
No password reset is required. Optional housekeeping may delete expired session
rows after your audit-retention period; never truncate business tables.

Admin credentials continue to come from the existing admins table. Server-side
`ADMIN_USERNAME`/`ADMIN_PASSWORD` are used only when an empty migrated admins
table is bootstrapped. No credentials are placed on app pages.

## Verify

With the app running:

```bash
npx playwright install --with-deps chromium
node scripts/test-admin-login.mjs
node scripts/test-admin-sessions.mjs
```

Tests read credentials from server environment variables (or test overrides),
never print tokens/passwords, and do not change business data. Session tests
create/revoke their own sessions. Expiry tests only change the expiry of the
specific session created by that test, using Drizzle.

An old deployment/APK URL must point to the updated server. The new screen is
marked **Admin access · v4**. Raw access-protected sandbox URLs may still require
the platform Preview; a platform-level 403 occurs before the application.
