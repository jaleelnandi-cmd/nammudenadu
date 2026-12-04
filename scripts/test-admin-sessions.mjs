import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { sql } from "drizzle-orm";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const base = process.env.ADMIN_TEST_BASE_URL || "http://localhost:3000";
const username = process.env.ADMIN_TEST_USERNAME || process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_TEST_PASSWORD || process.env.ADMIN_PASSWORD;
assert(username && password, "Admin test credentials must be configured server-side.");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const tokens = [];
const probeFile = "/tmp/nattu-admin-restart-probe.json";
const api = (path, token, init = {}) => fetch(base + path, {
  ...init, headers: { ...(token ? { "X-Nattu-Vandi-Session": token } : {}), ...init.headers },
});
async function login() {
  const response = await api("/api/admin/login", null, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
  });
  assert.equal(response.status, 200, "Configured admin must be able to sign in");
  const body = await response.json();
  assert(typeof body.token === "string" && /^nv4_[A-Za-z0-9_-]{43}$/.test(body.token), "Expected an opaque v4 token");
  tokens.push(body.token);
  return body.token;
}

if (process.argv.includes("--verify-restart")) {
  const saved = JSON.parse(await readFile(probeFile, "utf8"));
  try {
    const response = await api("/api/admin/me", saved.token);
    assert.equal(response.status, 200, "Persisted session must survive production server restart");
    console.log("PASS: session remains valid after server restart");
    assert.equal((await api("/api/admin/logout", saved.token, { method: "POST" })).status, 200);
  } finally { await unlink(probeFile).catch(() => {}); }
} else {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  let keptForRestart = null;
  try {
    const first = await login();
    const second = await login();
    assert(first !== second, "Rapid successive logins must issue distinct credentials");
    console.log("PASS: every login creates a unique session");

    const staleCookieResponse = await api("/api/admin/me", first, { headers: {
      Cookie: "vt_admin_signed_out=1; vt_admin_session=legacy.invalid.token",
    } });
    assert.equal(staleCookieResponse.status, 200, "An old logout cookie must not veto a new session");
    console.log("PASS: retained logout marker cannot invalidate a fresh login");

    const row = (await db.execute(sql`select token_hash,credential_fingerprint,created_at,expires_at
      from admin_sessions where token_hash=${hash(first)}`)).rows[0];
    assert(row && row.token_hash === hash(first), "Only a token digest is persisted");
    assert(Object.values(row).every((value) => value !== first), "Raw token must not be stored");
    assert.equal(new Date(row.expires_at) - new Date(row.created_at), 7 * 24 * 3600 * 1000);
    console.log("PASS: hashed token storage and database-controlled seven-day lifetime");

    assert.equal((await api("/api/admin/logout", first, { method: "POST" })).status, 200);
    const revoked = await api("/api/admin/me", first);
    assert.equal(revoked.status, 401);
    assert.equal((await revoked.json()).code, "ADMIN_SESSION_REVOKED");
    assert.equal((await api("/api/admin/me", second)).status, 200, "Logout must not revoke an unrelated session");
    const third = await login();
    assert.equal((await api("/api/admin/me", third)).status, 200);
    console.log("PASS: logout revokes its credential, preserves other sessions, and permits a fresh login");

    const expiryToken = await login();
    // Change ONLY the session created by this test. No user credential is modified.
    await db.execute(sql`update admin_sessions set expires_at=now()-interval '1 second' where token_hash=${hash(expiryToken)}`);
    const expired = await api("/api/admin/me", expiryToken);
    assert.equal(expired.status, 401);
    assert.equal((await expired.json()).code, "ADMIN_SESSION_EXPIRED");
    console.log("PASS: actual expired sessions are rejected");

    const fingerprintToken = await login();
    await db.execute(sql`update admin_sessions set credential_fingerprint=${"0".repeat(64)} where token_hash=${hash(fingerprintToken)}`);
    const changed = await api("/api/admin/me", fingerprintToken);
    assert.equal(changed.status, 401);
    assert.equal((await changed.json()).code, "ADMIN_CREDENTIALS_CHANGED");
    console.log("PASS: password-fingerprint mismatch invalidates a session without resetting the real password");

    const invalid = await api("/api/admin/drivers", "nv4_" + "A".repeat(43));
    assert.equal(invalid.status, 401);
    assert.equal((await api("/api/admin/drivers", null)).status, 401);
    console.log("PASS: forged and missing tokens cannot access admin data");

    if (process.argv.includes("--save-restart-probe")) {
      keptForRestart = await login();
      await writeFile(probeFile, JSON.stringify({ token: keptForRestart }), { mode: 0o600 });
      console.log("Restart probe saved privately for verification after production restart.");
    }
  } finally {
    for (const token of tokens) {
      if (token !== keptForRestart) await api("/api/admin/logout", token, { method: "POST" }).catch(() => {});
    }
    await pool.end();
  }
}
