import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { interceptAdmin, removeAdminIntercept, adminRequestToken } from "./lib/admin-browser-routing.mjs";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());

const baseURL = process.env.ADMIN_TEST_BASE_URL || "http://localhost:3000";
const username = process.env.ADMIN_TEST_USERNAME || process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_TEST_PASSWORD || process.env.ADMIN_PASSWORD;
assert(username && password, "Set ADMIN_TEST_USERNAME/ADMIN_TEST_PASSWORD or the server's admin environment variables.");

// UI tests create/revoke their own sessions. No driver, booking, password or other business record is modified.
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const results = [];

async function caseWithBrowser(name, run, contextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", ...contextOptions });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await run({ context, page });
    assert.deepEqual(errors, [], "Unexpected browser JavaScript/hydration errors");
    results.push({ test: name, result: "PASS" });
    console.log(`PASS: ${name}`);
  } catch (error) {
    await page.screenshot({ path: `/tmp/admin-test-${name.replace(/[^a-z0-9]/gi, "-")}.png`, fullPage: true }).catch(() => {});
    results.push({ test: name, result: "FAIL" });
    console.error(`FAIL: ${name}: ${error.message}`);
  } finally {
    await context.close();
  }
}

async function enterCredentials(scope, inputName = username, inputPassword = password) {
  await scope.locator('input[name="username"]').fill(inputName);
  await scope.locator('input[name="password"]').fill(inputPassword);
}
async function submit(scope) {
  await scope.getByRole("button", { name: "Login as Admin", exact: true }).click();
}
async function panel(scope) {
  await scope.getByRole("link", { name: "Overview", exact: true }).waitFor();
  await scope.getByText("Total drivers", { exact: true }).waitFor();
}
async function driversTab(scope) {
  await scope.getByRole("link", { name: "Drivers", exact: true }).click();
  await scope.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
  await scope.getByRole("button", { name: /Add Driver/ }).first().waitFor();
}

// Reissue login outside the browser cookie jar, intentionally discarding
// Set-Cookie. Unlike overriding Cookie on route.continue, this really prevents
// cookies and exercises the Bearer fallback.
async function blockLoginCookie(page) {
  await page.route("**/api/admin/login", async (route) => {
    const res = await fetch(`${baseURL}/api/admin/login`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: route.request().postData(),
    });
    await route.fulfill({ status: res.status, contentType: "application/json", body: await res.text() });
  });
}

try {
  await caseWithBrowser("mobile login, drivers, refresh and logout", async ({ page }) => {
    await page.goto(`${baseURL}/admin`);
    await page.locator('input[name="username"]').waitFor();
    await enterCredentials(page, ` ${username.toUpperCase()} `);
    await page.getByRole("button", { name: "Show password", exact: true }).click();
    assert.equal(await page.locator('input[name="password"]').getAttribute("type"), "text");
    await page.getByRole("button", { name: "Hide password", exact: true }).click();
    await submit(page);
    await panel(page);
    await driversTab(page);
    await page.getByRole("button", { name: /Add Driver/ }).first().click();
    await page.getByRole("dialog", { name: "Add New Driver" }).waitFor();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
    await page.reload();
    await page.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.locator('input[name="username"]').waitFor();
    assert.equal(await page.evaluate(async () => (await fetch("/api/admin/me")).status), 401);
  });

  await caseWithBrowser("invalid password then autofilled credentials", async ({ page }) => {
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page, username, "not-the-admin-password");
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "Incorrect admin username or password" }).waitFor();
    assert(await page.getByRole("button", { name: "Login as Admin", exact: true }).isEnabled());
    // Password managers can set DOM values without triggering React onChange.
    await page.evaluate(({ u, p }) => {
      document.querySelector('input[name="username"]').value = u;
      document.querySelector('input[name="password"]').value = p;
    }, { u: username, p: password });
    await submit(page);
    await panel(page);
  });

  await caseWithBrowser("cookie-only session without stored token", async ({ context, page }) => {
    const login = await context.request.post(`${baseURL}/api/admin/login`, { data: { username, password } });
    assert.equal(login.status(), 200);
    await page.goto(`${baseURL}/admin/login`);
    await panel(page);
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_admin_token")), null);
    await driversTab(page);
  });

  await caseWithBrowser("blocked cookies and reload without hydration errors", async ({ context, page }) => {
    await blockLoginCookie(page);
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    assert.equal((await context.cookies()).length, 0);
    await page.reload();
    await panel(page);
    await driversTab(page);
  });

  await caseWithBrowser("blocked cookies and blocked browser storage", async ({ context, page }) => {
    await blockLoginCookie(page);
    await page.addInitScript(() => {
      for (const key of ["localStorage", "sessionStorage"]) {
        Object.defineProperty(window, key, { get() { throw new DOMException("Storage blocked", "SecurityError"); } });
      }
    });
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    assert.equal((await context.cookies()).length, 0);
    await driversTab(page);
    // With ALL persistence disabled, refreshing cannot retain authentication.
    // It must display the login form, not hang or expose protected records.
    await page.reload();
    await page.locator('input[name="username"]').waitFor();
  });

  await caseWithBrowser("late expired-session response does not erase new login", async ({ page }) => {
    await blockLoginCookie(page);
    await page.addInitScript(() => {
      if (!localStorage.getItem("test_seeded")) {
        localStorage.setItem("vt_admin_token", "expired.invalid.token");
        localStorage.setItem("test_seeded", "1");
      }
    });
    let resolveOld;
    const releaseOld = new Promise((resolve) => { resolveOld = resolve; });
    let sawOld;
    const oldStarted = new Promise((resolve) => { sawOld = resolve; });
    await interceptAdmin(page, "/api/admin/me", async (route) => {
      if (adminRequestToken(route.request()) === "expired.invalid.token") {
        sawOld();
        await releaseOld;
        await route.fulfill({ status: 401, contentType: "application/json", body: '{"error":"Expired session"}' }).catch(() => {});
      } else await route.continue();
    });
    await page.goto(`${baseURL}/admin/login`);
    await oldStarted;
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    resolveOld();
    await page.waitForTimeout(200);
    await driversTab(page);
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await panel(page);
    assert(await page.evaluate(() => localStorage.getItem("vt_admin_token") !== "expired.invalid.token"));
  });

  await caseWithBrowser("temporary session failure supports Retry", async ({ page }) => {
    await blockLoginCookie(page);
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    const tokenBefore = await page.evaluate(() => localStorage.getItem("vt_admin_token"));
    let fail = true;
    await interceptAdmin(page, "/api/admin/me", async (route) => {
      if (fail) await route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"Temporary service interruption"}' });
      else await route.continue();
    });
    await page.reload();
    await page.getByRole("button", { name: "Retry opening Admin Panel" }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_admin_token")), tokenBefore);
    fail = false;
    await page.getByRole("button", { name: "Retry opening Admin Panel" }).click();
    await panel(page);
  });

  await caseWithBrowser("non-JSON proxy response is not a successful login", async ({ page }) => {
    await page.route("**/api/admin/login", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Proxy unavailable</h1>" }));
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "unexpected response" }).waitFor();
    assert(await page.getByRole("button", { name: "Login as Admin", exact: true }).isEnabled());
    await page.unroute("**/api/admin/login");
    await submit(page);
    await panel(page);
  });

  await caseWithBrowser("hosting gateway restriction has a clear explanation", async ({ page }) => {
    await page.route("**/api/admin/login", (route) => route.fulfill({
      status: 403, contentType: "application/json",
      body: JSON.stringify({ code: 403, message: "Sandbox is secured with traffic access token. Token header is missing" }),
    }));
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "protected by the hosting platform" }).waitFor();
    assert(await page.getByRole("button", { name: "Login as Admin", exact: true }).isEnabled());
  });

  await caseWithBrowser("slow login times out and button can retry", async ({ page }) => {
    page.setDefaultTimeout(20000);
    await page.route("**/api/admin/login", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 16500));
      await route.abort().catch(() => {});
    });
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "took too long" }).waitFor();
    assert(await page.getByRole("button", { name: "Login as Admin", exact: true }).isEnabled());
  });

  await caseWithBrowser("cross-site preview iframe", async ({ page }) => {
    const server = createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html");
      res.end(`<iframe title="App preview" sandbox="allow-scripts allow-forms allow-same-origin allow-popups" src="${baseURL}/admin/login" style="width:500px;height:900px"></iframe>`);
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}`);
      const frame = page.frameLocator('iframe[title="App preview"]');
      await enterCredentials(frame);
      await submit(frame);
      await panel(frame);
      await driversTab(frame);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  await caseWithBrowser("proxy removes all session headers and cookies", async ({ page, context }) => {
    await page.route("**/api/admin/**", async (route) => {
      const req = route.request();
      const headers = { ...req.headers() };
      delete headers.authorization;
      delete headers["x-nattu-vandi-session"];
      delete headers.cookie;
      delete headers.host;
      delete headers["content-length"];
      const res = await fetch(req.url(), { method: req.method(), headers, body: req.postData() || undefined });
      await route.fulfill({ status: res.status, contentType: res.headers.get("content-type") || "application/json", body: await res.text() });
    });
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    assert.equal((await context.cookies()).length, 0);
    await driversTab(page);
    await page.reload();
    await page.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
  });

  await caseWithBrowser("dashboard opens even when router navigation is blocked", async ({ page }) => {
    await page.goto(`${baseURL}/admin/login`);
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname.startsWith("/admin") && (url.searchParams.has("_rsc") || req.resourceType() === "document")) {
        await route.abort();
      } else await route.continue();
    });
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    await driversTab(page);
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.locator('input[name="username"]').waitFor();
  });

  await caseWithBrowser("standard form works without JavaScript", async ({ page, context }) => {
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await page.waitForURL((url) => url.pathname === "/admin/basic" && url.searchParams.get("signedin") === "1");
    await page.getByRole("heading", { name: "Admin overview", exact: true }).waitFor();
    await page.getByText("Total drivers", { exact: true }).waitFor();
    await page.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.getByRole("heading", { name: "Basic admin login", exact: true }).waitFor();
    assert.equal((await context.request.get(`${baseURL}/api/admin/me`)).status(), 401);
    await enterCredentials(page);
    await submit(page);
    await page.getByRole("heading", { name: "Admin overview", exact: true }).waitFor();
  }, { javaScriptEnabled: false });

  await caseWithBrowser("Basic form errors are visible without JavaScript", async ({ page }) => {
    await page.goto(`${baseURL}/admin/basic`);
    await enterCredentials(page, username, "not-the-admin-password");
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "Incorrect admin username or password" }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/admin/basic");
  }, { javaScriptEnabled: false });

  await caseWithBrowser("Basic logout cannot revive an old enhanced session", async ({ page }) => {
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    await page.goto(`${baseURL}/admin/basic`);
    await page.getByRole("heading", { name: "Admin overview", exact: true }).waitFor();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.getByRole("heading", { name: "Basic admin login", exact: true }).waitFor();
    await page.goto(`${baseURL}/admin`);
    await page.locator('input[name="username"]').waitFor();
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole("link", { name: "Overview", exact: true }).count(), 0);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
  });

  await caseWithBrowser("retained legacy logout cookies cannot reject a fresh login", async ({ page, context }) => {
    await blockLoginCookie(page); // Simulate a browser that also drops Set-Cookie cleanup.
    await context.addCookies([
      { name: "vt_admin_signed_out", value: "1", domain: new URL(baseURL).hostname, path: "/api/admin", httpOnly: true, sameSite: "Lax" },
      { name: "vt_admin_signed_out", value: "1", domain: new URL(baseURL).hostname, path: "/api/admin/overview", httpOnly: true, sameSite: "Lax" },
      { name: "vt_admin_session", value: "legacy.invalid.token", domain: new URL(baseURL).hostname, path: "/", httpOnly: true, sameSite: "Lax" },
    ]);
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    await driversTab(page);
    await page.reload();
    await page.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
    assert.equal(await page.getByRole("alert").filter({ hasText: /expired|no longer valid/i }).count(), 0);
  });

  await caseWithBrowser("old saved credentials clear quietly and reset preserves customer data", async ({ page, context }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("session_test_seeded")) {
        localStorage.setItem("vt_admin_token", "obsolete.invalid.token");
        localStorage.setItem("vt_admin_identity", JSON.stringify({ id: 2, username: "old" }));
        localStorage.setItem("vt_my_bookings", '["keep-this-booking-reference"]');
        localStorage.setItem("vt_customer_profile", '{"name":"Keep profile"}');
        sessionStorage.setItem("session_test_seeded", "1");
      }
    });
    await context.addCookies([{ name: "vt_admin_signed_out", value: "1", domain: new URL(baseURL).hostname, path: "/api/admin", httpOnly: true, sameSite: "Lax" }]);
    await page.goto(`${baseURL}/admin/login`);
    await page.waitForFunction(() => localStorage.getItem("vt_admin_token") === null);
    assert.equal(await page.getByRole("alert").filter({ hasText: /expired|no longer valid/i }).count(), 0);
    await page.getByRole("button", { name: "Reset saved sign-in", exact: true }).click();
    await page.getByText("Old sign-in data cleared. Enter your username and password below.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_my_bookings")), '["keep-this-booking-reference"]');
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_customer_profile")), '{"name":"Keep profile"}');
    await enterCredentials(page);
    await submit(page);
    await panel(page);
  });

  await caseWithBrowser("failed session delivery keeps entered credentials and explains the problem", async ({ page }) => {
    await interceptAdmin(page, "/api/admin/me", (route) => route.fulfill({ status: 401, contentType: "application/json",
      body: JSON.stringify({ error: "Please sign in.", code: "ADMIN_SESSION_MISSING" }),
    }));
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    await page.getByRole("alert").filter({ hasText: "Your password was accepted" }).waitFor();
    assert((await page.locator('input[name="username"]').inputValue()) === username, "Username should not be erased after transport failure");
    assert((await page.locator('input[name="password"]').inputValue()) === password, "Entered password should remain masked in the form");
    assert.equal(await page.getByRole("link", { name: "Overview", exact: true }).count(), 0);
    await removeAdminIntercept(page, "/api/admin/me");
    await submit(page);
    await panel(page);
  });

  await caseWithBrowser("inline error reset clears sign-in and preserves customer storage", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("vt_my_bookings", '["keep-customer-booking"]');
      localStorage.setItem("vt_customer_profile", '{"name":"Keep customer"}');
    });
    let rejectSession = true;
    await interceptAdmin(page, "/api/admin/me", async (route) => {
      if (rejectSession) await route.fulfill({ status: 401, contentType: "application/json",
        body: JSON.stringify({ error: "Please sign in", code: "ADMIN_SESSION_MISSING" }),
      });
      else await route.continue();
    });
    await page.goto(`${baseURL}/admin/login`);
    await enterCredentials(page);
    await submit(page);
    const errorBox = page.getByRole("alert").filter({ hasText: "Your password was accepted" });
    await errorBox.waitFor();
    await errorBox.getByRole("button", { name: "Reset sign-in", exact: true }).click();
    await page.getByText("Old sign-in data cleared. Enter your username and password below.", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_admin_token")), null);
    assert.equal(await page.evaluate(() => sessionStorage.getItem("vt_admin_token")), null);
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_my_bookings")), '["keep-customer-booking"]');
    assert.equal(await page.evaluate(() => localStorage.getItem("vt_customer_profile")), '{"name":"Keep customer"}');
    assert.equal(await errorBox.count(), 0);
    rejectSession = false;
    await enterCredentials(page);
    await submit(page);
    await panel(page);
    await driversTab(page);
  });

  const crossSiteForm = await fetch(`${baseURL}/admin/sign-in`, {
    method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: "https://untrusted.example" },
    body: new URLSearchParams({ username, password }),
  });
  assert.equal(crossSiteForm.headers.get("set-cookie"), null, "Cross-site form must not establish a session");
  assert.equal(crossSiteForm.headers.get("location"), "/admin/basic?error=origin");
  const forgedSession = await fetch(`${baseURL}/api/admin/drivers`, { headers: { "X-Nattu-Vandi-Session": "forged.invalid.token" } });
  assert.equal(forgedSession.status, 401, "Custom header must not bypass JWT verification");
  const unauthenticated = await fetch(`${baseURL}/api/admin/drivers`);
  assert.equal(unauthenticated.status, 401, "Admin API must reject unauthenticated access");
  console.table(results);
  if (results.some((row) => row.result === "FAIL")) process.exitCode = 1;
} finally {
  await browser.close();
}
