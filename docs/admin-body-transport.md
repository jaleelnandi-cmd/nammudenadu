# Admin access v5 — session delivery and reset

## Observed failure

The credentials request succeeded, but the subsequent session check returned
`401 ADMIN_SESSION_MISSING` when Cookie, Authorization and
X-Nattu-Vandi-Session were removed by an intermediary. Changing the password or
reissuing the same kind of header token does not solve lost transport.

## Change

The enhanced admin UI now carries its existing opaque v4 session token in the
JSON body of `POST /api/admin/rpc`. This uses the same HTTPS JSON transport that
already delivered the login username/password successfully. The token is never
put in a URL, browser history, referrer, query string, or ordinary access log.
Do not configure servers/APM to log credential-bearing request bodies.

`adminOperationFor()` maps a fixed allowlist of existing admin operations:

- session.check / session.end
- overview
- drivers.list / create / update / delete / password
- bookings.update

The endpoint rejects unknown actions, arbitrary URLs/methods, non-JSON requests,
missing tokens and oversized bodies (32 KiB limit, including streamed bodies).
It does not proxy network requests. It directly reuses the existing route
handlers, input validators, database business rules and admin guards.

The body credential is passed through a request-scoped AsyncLocalStorage context.
An invalid body token never falls back to another user's cookie. Both the RPC
boundary and the reused privileged handler verify the same persisted session
against the database, including expiry, revocation and password fingerprint.
Concurrent requests have isolated contexts. There is no role/identity field
that a client can set to authorize itself.

Logout may clear an invalid/expired token (as the existing logout endpoint did),
but can only revoke the supplied random capability and returns no private data.
All data/mutation operations require a valid session. Mutations are not retried
automatically.

Native HTML-form login, cookie-only clients, and the legacy REST endpoints remain
available. Driver and public-customer flows are unchanged. No schema change is
needed; the existing admin_sessions table remains authoritative. Deployed
networks must use HTTPS (local HTTP is only for development/testing).

## Reset UX

When credential verification succeeds but the subsequent session check fails,
the form now includes **Reset sign-in** directly in the error box and a safe
error reference (never the token/password). The footer reset remains available.
Reset invokes server logout through the body transport, then clears the admin
credential and identity from memory, sessionStorage and localStorage and resets
the login form. It does not change the admin password or touch saved customer
bookings/profile, driver accounts, reviews or trip records.

The current screen is marked **Admin access · v5**. A stale v4 page must reload to
use the new transport. Existing valid v4 sessions can be restored without a
password change.

## Regression verification

With the production app running:

```
node scripts/test-admin-login.mjs
node scripts/test-admin-sessions.mjs
node scripts/test-admin-body-transport.mjs
```

Credentials are read from server environment variables or test overrides, never
embedded in tests. Tests must not print tokens/passwords. The transport test
creates one inactive disposable driver to exercise authenticated CRUD and deletes
it in a finally block. Existing driver/booking records are not modified.

The ordinary browser suite uses a logical-operation adapter so its failure mocks
also apply when calls travel over RPC. It includes header/cookie stripping,
inline reset, stale response handling, no-JavaScript login and preservation of
customer device storage.
