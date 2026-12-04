import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium, webkit, devices } from "playwright";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());
const base = process.env.APP_TEST_BASE_URL || "http://localhost:3000";
const username = process.env.ADMIN_TEST_USERNAME || process.env.ADMIN_USERNAME;
const password = process.env.ADMIN_TEST_PASSWORD || process.env.ADMIN_PASSWORD;
const errors = [];
const trackErrors = (page) => page.on("pageerror", (error) => errors.push(error.message));

const manifestResponse = await fetch(`${base}/manifest.webmanifest`);
assert.equal(manifestResponse.status, 200);
const manifest = await manifestResponse.json();
assert.equal(manifest.display, "standalone");
assert.equal(manifest.id, "/");
assert.equal(manifest.scope, "/");
assert(manifest.icons.some((icon) => icon.purpose === "maskable"));
for (const icon of manifest.icons) {
  const response = await fetch(base + icon.src);
  assert.equal(response.status, 200);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.subarray(1, 4).toString(), "PNG");
  const [width, height] = icon.sizes.split("x").map(Number);
  assert.equal(bytes.readUInt32BE(16), width);
  assert.equal(bytes.readUInt32BE(20), height);
}
const homeHtml = await (await fetch(base)).text();
assert(manifest.name.includes("നമ്മുടെ നാട്"));
assert(homeHtml.includes("നമ്മുടെ നാട്"));
assert(homeHtml.includes("apple-touch-icon") && homeHtml.includes("/icons/apple-touch-icon.png"));
assert(homeHtml.includes("apple-mobile-web-app-capable"));
const swResponse = await fetch(`${base}/sw.js`);
assert.equal(swResponse.status, 200);
assert(swResponse.headers.get("cache-control")?.includes("no-store"));
const zip = await fetch(`${base}/downloads/nattu-vandi-ios-source.zip`);
assert.equal(zip.status, 200);
assert.equal(Buffer.from(await zip.arrayBuffer()).subarray(0, 2).toString(), "PK");
assert.equal((await fetch(`${base}/downloads/nattu-vandi-test.apk`)).status, 200);
console.log("PASS: web manifest, Apple metadata, real PNG icons and both download artifacts");

const chrome = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
try {
  const context = await chrome.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  trackErrors(page);
  await page.goto(`${base}/download`);
  await page.locator("#panel-web").waitFor();
  await page.getByRole("tab", { name: /iPhone/ }).click();
  await page.locator("#panel-ios").waitFor();
  await page.getByText("Add to Home Screen", { exact: true }).waitFor();
  await page.getByText("Native iOS / TestFlight project", { exact: true }).click();
  await page.getByRole("link", { name: "Download iOS source project" }).waitFor();
  await page.getByRole("tab", { name: /Android/ }).click();
  await page.getByRole("link", { name: "Download Android APK" }).waitFor();
  await page.getByRole("tab", { name: "Web", exact: false }).click();
  await page.evaluate(() => {
    window.__installCalls = 0;
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.defineProperty(event, "prompt", { value: async () => { window.__installCalls += 1; } });
    Object.defineProperty(event, "userChoice", { value: Promise.resolve({ outcome: "accepted" }) });
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "Install web app", exact: true }).click();
  assert.equal(await page.evaluate(() => window.__installCalls), 1);
  console.log("PASS: platform tabs, honest iOS source download and functional browser install prompt handler");

  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Worker did not take control")), 10000);
        navigator.serviceWorker.addEventListener("controllerchange", () => { clearTimeout(timer); resolve(); }, { once: true });
      });
    }
  });
  // Send a private request while controlled by the worker; it must NOT be cached.
  let sessionToken;
  if (username && password) {
    const login = await context.request.post(`${base}/api/admin/login`, { data: { username, password } });
    assert.equal(login.status(), 200);
    sessionToken = (await login.json()).token;
    const privateStatus = await page.evaluate(async (token) => (await fetch("/api/admin/rpc", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "overview", sessionToken: token }),
    })).status, sessionToken);
    assert.equal(privateStatus, 200);
  }
  await page.evaluate(() => localStorage.setItem("vt_my_bookings", '["pwa-test-reference"]'));
  await page.goto(`${base}/admin/basic`); // Authenticated HTML must not be cached either.
  const cachedPaths = await page.evaluate(async () => {
    const paths = [];
    for (const name of await caches.keys()) {
      if (!name.startsWith("nattu-public-install-")) continue;
      for (const request of await (await caches.open(name)).keys()) paths.push(new URL(request.url).pathname);
    }
    return paths;
  });
  assert(cachedPaths.includes("/offline.html"));
  assert(cachedPaths.every((path) => path === "/offline.html" || path.startsWith("/icons/")));
  assert(!cachedPaths.some((path) => path.startsWith("/api/") || path.startsWith("/admin")));

  await context.setOffline(true);
  const privateOffline = await page.evaluate(async () => {
    try { await fetch("/api/admin/overview", { cache: "no-store" }); return "response"; }
    catch { return "network-error"; }
  });
  assert.equal(privateOffline, "network-error", "Private APIs must fail offline, not return cached admin data");
  const bookingOffline = await page.evaluate(async () => {
    try { await fetch("/api/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); return "response"; }
    catch { return "network-error"; }
  });
  assert.equal(bookingOffline, "network-error", "Offline mutations must not be queued or acknowledged");
  await page.goto(base);
  await page.getByRole("heading", { name: "Connection unavailable" }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("vt_my_bookings")), '["pwa-test-reference"]');
  await context.setOffline(false);
  await page.getByRole("button", { name: /Try again/ }).click();
  await page.getByRole("heading", { name: /Common Across All Towns/ }).waitFor();
  if (sessionToken) await context.request.post(`${base}/api/admin/rpc`, { data: { action: "session.end", sessionToken } });
  console.log("PASS: offline fallback/retry, no private caching, no offline booking submission, local references retained");
  await context.close();
} finally { await chrome.close(); }

const safari = await webkit.launch({ headless: true });
try {
  const context = await safari.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  trackErrors(page);
  await page.goto(`${base}/download`);
  await page.locator("#panel-ios").waitFor();
  assert.equal(await page.getByRole("tab", { name: /iPhone/ }).getAttribute("aria-selected"), "true");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "Install screen should fit the iPhone viewport");
  await page.goto(`${base}/category/auto/book`);
  await page.locator('form button[type="submit"]').click();
  await page.getByText("Please enter the pickup location", { exact: true }).waitFor();
  if (username && password) {
    await page.goto(`${base}/admin/login`);
    await page.locator('input[name="username"]').fill(username);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole("button", { name: "Login as Admin", exact: true }).click();
    await page.getByRole("link", { name: "Overview", exact: true }).waitFor();
    await page.getByText("Total drivers", { exact: true }).waitFor();
    await page.getByRole("link", { name: "Drivers", exact: true }).click();
    await page.getByRole("heading", { name: "Drivers", exact: true }).waitFor();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.locator('input[name="username"]').waitFor();
  }
  console.log("PASS: iPhone-sized WebKit install guide, booking validation and admin login/Drivers/logout");
  await context.close();
} finally { await safari.close(); }

assert.deepEqual(errors, [], "No JavaScript or hydration errors expected on web or iPhone-sized WebKit");
console.log("Platform browser checks complete. Native Xcode/iPhone binary execution is still required on macOS.");
