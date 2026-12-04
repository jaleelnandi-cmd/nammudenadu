import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { randomInt, randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const base = process.env.ADMIN_TEST_BASE_URL || "http://localhost:3000";
const username = process.env.ADMIN_TEST_USERNAME || process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_TEST_PASSWORD || process.env.ADMIN_PASSWORD;
assert(username && password, "Configure server-side admin test credentials.");

async function rpc(sessionToken, operation, extraHeaders = {}) {
  return fetch(`${base}/api/admin/rpc`, {
    method: "POST", headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify({ sessionToken, ...operation }),
  });
}
const login = await fetch(`${base}/api/admin/login`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }),
});
assert.equal(login.status, 200);
const { token, admin } = await login.json();
assert(typeof token === "string" && token.startsWith("nv4_"));
let temporaryDriverId = null;

try {
  const checked = await rpc(token, { action: "session.check" });
  assert.equal(checked.status, 200);
  assert.equal((await checked.json()).admin.id, admin.id);
  assert.equal((await rpc(token, { action: "overview" })).status, 200);
  assert.equal((await rpc(token, { action: "drivers.list", category: "auto" })).status, 200);
  console.log("PASS: session, overview and driver list work with no cookies or auth headers");

  const forged = "nv4_" + "A".repeat(43);
  assert.equal((await rpc(forged, { action: "drivers.list" })).status, 401);
  const mixed = await rpc(forged, { action: "drivers.list" }, { Cookie: `nv_admin_session_v4=${token}`, Authorization: `Bearer ${token}` });
  assert.equal(mixed.status, 401, "Invalid explicit body credential cannot inherit another ambient session");
  assert.equal((await rpc(token, { action: "fetch", url: "https://example.invalid" })).status, 400);
  assert.equal((await rpc(token, { action: "drivers.list", url: "https://example.invalid" })).status, 400);
  assert.equal((await rpc(undefined, { action: "drivers.list" })).status, 400);
  const form = await fetch(`${base}/api/admin/rpc`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" });
  assert.equal(form.status, 415);
  const tooLarge = await rpc(token, { action: "drivers.create", payload: { notes: "x".repeat(33000) } });
  assert.equal(tooLarge.status, 413);
  console.log("PASS: forged/missing tokens, arbitrary destinations, non-JSON and oversized requests rejected");

  const concurrent = await Promise.all(Array.from({ length: 18 }, async (_, index) => {
    const valid = index % 2 === 0;
    const response = await rpc(valid ? token : forged, { action: "session.check" });
    assert.equal(response.status, valid ? 200 : 401, "Session context must not leak between concurrent requests");
  }));
  assert.equal(concurrent.length, 18);
  assert.equal((await fetch(`${base}/api/admin/drivers`)).status, 401);
  console.log("PASS: concurrent valid/invalid sessions are isolated; REST endpoints remain protected");

  const suffix = randomUUID().slice(0, 8);
  const create = await rpc(token, { action: "drivers.create", payload: {
    name: `Transport test ${suffix}`,
    mobile: `9${String(randomInt(0, 1000000000)).padStart(9, "0")}`,
    password: `Test-${randomUUID()}`,
    vehicleCategory: "auto", vehicleNumber: `QA-${suffix}`, vehicleNotes: "Temporary test record", isActive: false,
  } });
  assert.equal(create.status, 201);
  const created = await create.json();
  temporaryDriverId = created.driver.id;
  assert(Number.isInteger(temporaryDriverId));
  assert.equal(created.driver.isActive, false, "Test driver must not be advertised in public directory");
  const edit = await rpc(token, { action: "drivers.update", driverId: temporaryDriverId, payload: {
    name: `Updated transport test ${suffix}`, vehicleNotes: "Edited through authenticated body transport",
  } });
  assert.equal(edit.status, 200);
  assert.equal((await edit.json()).driver.name, `Updated transport test ${suffix}`);
  assert.equal((await rpc(token, { action: "drivers.password", driverId: temporaryDriverId, payload: { password: `Reset-${randomUUID()}` } })).status, 200);
  assert.equal((await rpc(forged, { action: "drivers.delete", driverId: temporaryDriverId })).status, 401);
  assert.equal((await rpc(token, { action: "drivers.delete", driverId: temporaryDriverId })).status, 200);
  temporaryDriverId = null;
  console.log("PASS: create, edit, password reset and delete work for a disposable inactive driver");

  const invalidBooking = await rpc(token, { action: "bookings.update", bookingId: randomUUID(), payload: { action: "unknown" } });
  assert.equal(invalidBooking.status, 400, "Existing booking-action validation must still run");
  assert.equal((await rpc(token, { action: "bookings.update", bookingId: randomUUID(), payload: { action: "cancel" } })).status, 409);
  console.log("PASS: booking business rules retained; no real bookings modified");

  assert.equal((await rpc(token, { action: "session.end" })).status, 200);
  assert.equal((await rpc(token, { action: "session.check" })).status, 401);
  assert.equal((await rpc("old.invalid.token", { action: "session.end" })).status, 200, "Reset may clear an obsolete credential without exposing data");
  console.log("PASS: logout/reset revokes body-transport sessions and tolerates obsolete saved tokens");
} finally {
  if (temporaryDriverId !== null) {
    // The account is inactive, unique, created by this test, and never used for a trip.
    const cleanup = await rpc(token, { action: "drivers.delete", driverId: temporaryDriverId });
    if (!cleanup.ok) console.error("Temporary inactive test-driver cleanup requires retry.");
  }
  await rpc(token, { action: "session.end" }).catch(() => {});
}
