import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd());

const base = process.env.APP_TEST_BASE_URL || "http://localhost:3000";
const initialUser = process.env.ADMIN_TEST_USERNAME || "9961895075";
const initialPass = process.env.ADMIN_TEST_PASSWORD || "nandistartech@gmail.com";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  // 1. Check PWA manifest & Home hub branding
  const manifestRes = await fetch(`${base}/manifest.webmanifest`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert(manifest.name.includes("നമ്മുടെ നാട്"), "Manifest name must include നമ്മുടെ നാട്");
  assert.equal(manifest.short_name, "നമ്മുടെ നാട്");

  await page.goto(base);
  // First visit prompts town selection modal automatically
  const modal = page.getByRole("dialog");
  await modal.waitFor();
  const modalText = await modal.innerText();
  assert(modalText.includes("Payyoli"), "Payyoli must be listed");
  assert(!modalText.toLowerCase().includes("meladi"), "Meladi must NOT be listed");
  assert(modalText.includes("Moodadi"), "Moodadi must be listed");
  assert(modalText.includes("Thikkodi"), "Thikkodi must be listed");
  assert(modalText.includes("Nandi Bazar"), "Nandi Bazar must be listed");

  // Select Nandi Bazar twice and Moodadi once -> Nandi Bazar becomes #1 Most visited
  await modal.getByRole("button", { name: /Nandi Bazar/ }).click();
  await modal.waitFor({ state: "detached" });
  await page.waitForTimeout(400);

  await page.getByRole("button", { name: "Select town or village" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Moodadi/ }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForTimeout(400);

  await page.getByRole("button", { name: "Select town or village" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Nandi Bazar/ }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.waitForTimeout(400);

  await page.getByRole("button", { name: "Select town or village" }).click();
  const openedModal = page.getByRole("dialog");
  await openedModal.waitFor();
  const firstTownBtn = openedModal.locator("button").filter({ hasText: /Nandi Bazar|Moodadi|Thikkodi|Payyoli/ }).first();
  const firstTownText = await firstTownBtn.innerText();
  assert(firstTownText.includes("Nandi Bazar"), `Expected Nandi Bazar first, got: ${firstTownText}`);
  assert(firstTownText.includes("Most visited"), "Most visited badge expected on top frequent town");
  await openedModal.getByRole("button", { name: "Close" }).click();
  await openedModal.waitFor({ state: "detached" });
  console.log("PASS: Town selection popup auto-closes, excludes Meladi, and prioritizes most visited town");

  // 2. Verify Home page displays both Town-Specific and Common Across All Towns sections
  await page.getByText("Nandi Bazar Services", { exact: false }).waitFor();
  await page.getByText("Common Across All Towns", { exact: false }).waitFor();

  // Check compact home layout fits sections without tall scrolling
  const homeBox = await page.locator("main").boundingBox();
  assert(homeBox && homeBox.height < 700, `Expected compact home main height < 700px, got ${homeBox?.height}`);

  // Check town-specific Shops for Nandi Bazar vs Payyoli
  await page.getByRole("link", { name: /Shops & Stores/ }).click();
  await page.waitForURL((u) => u.pathname === "/directory/shops");
  await page.getByText("Malabar Provision & Super Store").waitFor();
  assert.equal(await page.getByText("Payyoli Town Hypermarket").count(), 0, "Payyoli shop must not appear under Nandi Bazar");

  await page.getByRole("button", { name: "Select town or village" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Payyoli/ }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByText("Payyoli Town Hypermarket").waitFor();
  assert.equal(await page.getByText("Malabar Provision & Super Store").count(), 0, "Nandi shop must not appear under Payyoli");
  await page.getByRole("link", { name: /Home/ }).click();
  await page.waitForURL((u) => u.pathname === "/");
  console.log("PASS: Compact home layout & town-specific Shops strictly filter by selected town");

  // 3. Verify Global / Common categories & alternating White / Light-Blue cards
  await page.getByRole("link", { name: /Emergency/ }).click();
  await page.waitForURL((u) => u.pathname === "/directory/emergency");
  await page.getByText("Common across all towns:").waitFor();
  await page.getByText("Ambulance Service (108)").waitFor();
  await page.locator('a[href="tel:108"]').waitFor();
  const emItems = page.locator("main ul > li");
  assert((await emItems.count()) >= 2, "Need at least 2 emergency items to verify alternating backgrounds");
  const bg0 = await emItems.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor);
  const bg1 = await emItems.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.equal(bg0, "rgb(255, 255, 255)", `Expected item 0 white (#FFFFFF), got ${bg0}`);
  assert.equal(bg1, "rgb(239, 246, 255)", `Expected item 1 light-blue (#EFF6FF), got ${bg1}`);
  await page.getByRole("link", { name: /Home/ }).click();
  await page.waitForURL((u) => u.pathname === "/");

  await page.getByRole("link", { name: /Hospitals/ }).click();
  await page.waitForURL((u) => u.pathname === "/directory/hospitals");
  // Both Nandi and Payyoli hospitals are visible because Hospitals is Global/Common!
  await page.getByText("Nandi Co-operative Clinic & Lab").waitFor();
  await page.getByText("Payyoli Taluk Co-operative Hospital").waitFor();
  await page.getByRole("link", { name: /Home/ }).click();
  await page.waitForURL((u) => u.pathname === "/");
  console.log("PASS: Global categories & alternating White / Light-Blue backgrounds verified");

  // 4. Admin Login & verify Global vs Town-Specific creation
  await page.goto(`${base}/admin/login`);
  await page.locator('input[name="username"]').fill(initialUser);
  await page.locator('input[name="password"]').fill(initialPass);
  await page.getByRole("button", { name: "Login as Admin", exact: true }).click();
  await page.getByRole("link", { name: "Towns", exact: true }).waitFor();

  // Add a dynamic town: Koyilandy Test
  await page.getByRole("link", { name: "Towns", exact: true }).click();
  await page.getByRole("button", { name: /Add Town/ }).click();
  await page.getByRole("dialog").locator("input").first().fill("Koyilandy Test");
  await page.getByRole("dialog").locator("input").nth(1).fill("കൊയിലാണ്ടി ടെസ്റ്റ്");
  await page.getByRole("dialog").getByRole("button", { name: "Add Town", exact: true }).click();
  await page.getByText("Koyilandy Test", { exact: false }).first().waitFor();

  // Add a Global Hospital (no town dropdown needed!)
  await page.getByRole("link", { name: "Directory", exact: true }).click();
  await page.getByRole("button", { name: /Add Listing/ }).click();
  let dlg = page.getByRole("dialog");
  await dlg.locator("select").first().selectOption("hospital");
  await dlg.getByText("Common / Global Item:").waitFor();
  await dlg.locator('input[placeholder*="Payyoli Taluk Hospital"]').fill("Global Coastal Medical Care");
  await dlg.locator('input[type="tel"]').fill("04962620100");
  await dlg.locator("textarea").fill("NH-66 Main Road");
  await dlg.getByRole("button", { name: "Add Listing", exact: true }).click();
  await page.getByRole("heading", { name: "Global Coastal Medical Care" }).waitFor();

  // Add a Town-Specific Shop under Koyilandy Test
  await page.getByRole("button", { name: /Add Listing/ }).click();
  dlg = page.getByRole("dialog");
  await dlg.locator("select").first().selectOption("shop");
  await dlg.locator("select").nth(1).selectOption({ label: "📍 Koyilandy Test (കൊയിലാണ്ടി ടെസ്റ്റ്)" });
  await dlg.locator('input[placeholder*="Malabar Super Store"]').fill("Koyilandy Test Bakery");
  await dlg.locator('input[type="tel"]').fill("9846555555");
  await dlg.locator("textarea").fill("Koyilandy Test Junction");
  await dlg.getByRole("button", { name: "Add Listing", exact: true }).click();
  await page.getByRole("heading", { name: "Koyilandy Test Bakery" }).waitFor();

  // Verify on user side:
  // A) Under Payyoli, Global Coastal Medical Care IS visible, Koyilandy Test Bakery is NOT visible
  await page.goto(`${base}/directory/hospitals?town=payyoli`);
  await page.getByText("Global Coastal Medical Care").waitFor();

  await page.goto(`${base}/directory/shops?town=payyoli`);
  assert.equal(await page.getByText("Koyilandy Test Bakery").count(), 0);

  // B) Under Koyilandy Test, BOTH Koyilandy Test Bakery and Global Coastal Medical Care are visible
  await page.goto(`${base}/directory/shops?town=koyilandy-test`);
  await page.getByText("Koyilandy Test Bakery").waitFor();
  await page.goto(`${base}/directory/hospitals?town=koyilandy-test`);
  await page.getByText("Global Coastal Medical Care").waitFor();
  console.log("PASS: Admin Global items appear in all towns; Town-specific Shops filter strictly by town");

  // 5. Test Services (സർവീസുകൾ) – Admin Add, Edit, Common across all towns, Service Type filter, Delete
  await page.goto(`${base}/admin/listings`);
  await page.getByRole("button", { name: /Add Service/ }).click();
  const svcDlg = page.getByRole("dialog");
  await svcDlg.locator("select").first().selectOption("service");
  await svcDlg.locator("select").nth(1).selectOption("ac");
  await svcDlg.locator('input[placeholder*="CoolTech"]').fill("Test Breeze AC Care");
  await svcDlg.locator('input[type="tel"]').fill("9846777888");
  await svcDlg.locator("textarea").fill("Near Bus Stand, Covers all towns");
  await svcDlg.getByRole("button", { name: "Add Listing", exact: true }).click();
  await page.getByRole("heading", { name: "Test Breeze AC Care" }).waitFor();

  // Edit the new service entry (verifies Admin session stays valid on Edit & Save)
  const svcAdminCard = page.locator("div.rounded-2xl").filter({ hasText: "Test Breeze AC Care" }).first();
  await svcAdminCard.getByRole("button", { name: /Edit/ }).click();
  const editDlg = page.getByRole("dialog");
  await editDlg.locator("select").nth(1).selectOption("cctv");
  await editDlg.locator('input[placeholder*="CoolTech"]').fill("Test Vision CCTV & AC");
  await editDlg.getByRole("button", { name: "Save Changes", exact: true }).click();
  await page.getByRole("heading", { name: "Test Vision CCTV & AC" }).waitFor();

  // Also test Edit & Save on Drivers & Towns (without being kicked back to login!)
  await page.getByRole("link", { name: "Drivers", exact: true }).click();
  await page.getByRole("button", { name: /Edit/ }).first().click();
  await page.getByRole("dialog", { name: "Edit Driver" }).getByRole('button', { name: 'Save Changes', exact: true }).click();
  await page.getByText(/updated\./).waitFor();

  await page.getByRole("link", { name: "Towns", exact: true }).click();
  await page.getByRole("button", { name: /Edit/ }).first().click();
  await page.getByRole("dialog", { name: "Edit Town / Village" }).getByRole('button', { name: 'Save Changes', exact: true }).click();
  await page.getByText(/updated\./).waitFor();

  // Verify Home -> Services (/services) across multiple towns + filtering + tel: + Home link
  await page.goto(`${base}/?town=payyoli`);
  await page.getByRole("link", { name: /Services/ }).click();
  await page.waitForURL((u) => u.pathname === "/services");
  await page.getByText("Common across all towns:").waitFor();
  await page.getByRole("heading", { name: "Test Vision CCTV & AC" }).waitFor();
  await page.getByRole("heading", { name: "Nandi Auto & Car Care Workshop" }).waitFor();
  await page.locator('a[href="tel:+919846777888"]').waitFor();

  // Filter by CCTV chip and confirm workshop hides while CCTV remains visible
  await page.getByRole("button", { name: /സിസിടിവി സർവീസ്/ }).click();
  await page.getByRole("heading", { name: "Test Vision CCTV & AC" }).waitFor();
  assert.equal(await page.getByRole("heading", { name: "Nandi Auto & Car Care Workshop" }).count(), 0);

  // Switch town to Moodadi and confirm the Common service still appears
  await page.getByRole("button", { name: "Select town or village" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Moodadi/ }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("heading", { name: "Test Vision CCTV & AC" }).waitFor();

  // Navigate back Home via header Home link
  // Verify alternating White / Light-Blue backgrounds on Services list
  await page.getByRole("button", { name: /All \(/ }).click();
  const svcItems = page.locator("main ul > li");
  assert((await svcItems.count()) >= 2);
  assert.equal(await svcItems.nth(0).evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
  assert.equal(await svcItems.nth(1).evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(239, 246, 255)");

  await page.getByRole("link", { name: /Home/ }).click();
  await page.waitForURL((u) => u.pathname === "/");
  console.log("PASS: Dedicated /services page, sub-category filters, common visibility, alternating colors & Home nav work");

  // Clean up test global hospital, test service, & test town
  await page.goto(`${base}/admin/listings`);
  await page.getByRole("heading", { name: "Global Coastal Medical Care" }).waitFor();
  page.on("dialog", (d) => d.accept());

  const globalCard = page.locator("div.rounded-2xl").filter({ hasText: "Global Coastal Medical Care" }).first();
  await globalCard.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText('Deleted "Global Coastal Medical Care".').waitFor();

  const testSvcCard = page.locator("div.rounded-2xl").filter({ hasText: "Test Vision CCTV & AC" }).first();
  await testSvcCard.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText('Deleted "Test Vision CCTV & AC".').waitFor();

  await page.getByRole("link", { name: "Towns", exact: true }).click();
  const koyCard = page.locator("div.rounded-2xl").filter({ hasText: "Koyilandy Test" }).first();
  await koyCard.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText('Town "Koyilandy Test" deleted.').waitFor();
  console.log("PASS: Test data cleaned up cleanly");

  assert.deepEqual(errors, [], "No unexpected browser JS/hydration errors");
  await context.close();
} finally {
  await browser.close();
}
