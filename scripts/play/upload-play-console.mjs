#!/usr/bin/env node
/**
 * Upload + submit AAB on Play Console prepare-release (Playwright / Chrome).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const profileDir =
  process.env.PLAY_CONSOLE_PROFILE_DIR ||
  path.join(os.homedir(), "AppData", "Local", "BaytMiftahPlayConsole");
const variant = (process.argv[2] || "consumer").toLowerCase();
const aabPath =
  process.argv[3] ||
  path.join(root, "release", `${variant}-release.aab`);

const consumerPrepare =
  "https://play.google.com/console/u/0/developers/5363371806606087306/app/4972028453048983391/tracks/4701093950722951589/releases/2/prepare";
const url =
  (variant === "workspace"
    ? process.env.PLAY_WORKSPACE_PREPARE_URL
    : process.env.PLAY_CONSUMER_PREPARE_URL) || consumerPrepare;

if (!fs.existsSync(aabPath)) {
  console.error("AAB missing:", aabPath);
  process.exit(1);
}

fs.mkdirSync(profileDir, { recursive: true });

let context;
if (process.env.PLAYWRIGHT_CDP_URL) {
  const browser = await chromium.connectOverCDP(process.env.PLAYWRIGHT_CDP_URL);
  context = browser.contexts()[0] || (await browser.newContext());
} else {
  context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    channel: "chrome",
    acceptDownloads: true,
    viewport: { width: 1400, height: 900 },
  });
}

const page = context.pages()[0] || (await context.newPage());
console.log("Profile:", profileDir);
console.log("Opening", url);
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });

const needsLogin = () =>
  /accounts\.google\.com|ServiceLogin/i.test(page.url());
if (needsLogin()) {
  console.log(
    "\n>>> Sign in to infinitekgroupsllc@gmail.com in Chrome (up to 15 min)…\n",
  );
  await page.waitForURL(/play\.google\.com/, { timeout: 900_000 });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120_000 });
}

async function waitForPrepare() {
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    if (
      page.url().includes("/releases/") &&
      (await page.locator('input[type="file"][accept=".aab"]').count()) > 0
    ) {
      return true;
    }
    await page.waitForTimeout(2000);
  }
  return false;
}

if (!(await waitForPrepare())) {
  const shot = path.join(root, "release", "play-upload-debug.png");
  await page.screenshot({ path: shot, fullPage: true });
  console.error("Not on prepare page. Screenshot:", shot, "URL:", page.url());
  process.exit(1);
}

const fileInput = page.locator('input[type="file"][accept=".aab"]').first();
const already =
  (await page.getByText(/2 \(1\.0\.1\)|version code 2|App bundle.*2/i).count()) >
  0;
if (!already) {
  console.log("Uploading", aabPath);
  await fileInput.setInputFiles(aabPath);
  await page
    .getByText(/2 \(1\.0\.1\)|Processing|Uploaded|App bundle/i)
    .first()
    .waitFor({ timeout: 300_000 })
    .catch(() => page.waitForTimeout(60_000));
} else {
  console.log("Bundle 1.0.1 already on release — skipping upload.");
}

const next = page.getByRole("button", { name: "Next" });
for (let i = 0; i < 60; i++) {
  if (await next.isEnabled().catch(() => false)) break;
  await page.waitForTimeout(2000);
}
if (!(await next.isEnabled().catch(() => false))) {
  console.error("Next disabled — fix errors in Play Console UI.");
  process.exit(1);
}
await next.click();
console.log("Step 2: Preview and confirm");
await page.waitForTimeout(3000);

const rolloutLabels = [
  /^Save$/i,
  /Save changes/i,
  /Start rollout/i,
  /Roll out/i,
  /Send.*review/i,
  /Publish/i,
];
for (const re of rolloutLabels) {
  const btn = page.getByRole("button", { name: re }).first();
  if (await btn.isVisible().catch(() => false)) {
    if (await btn.isEnabled().catch(() => false)) {
      await btn.click();
      console.log("Clicked:", re.source);
      await page.waitForTimeout(5000);
      break;
    }
  }
}

const confirm = page.getByRole("button", { name: /Confirm|Roll out|Save|Publish/i });
if (await confirm.first().isVisible().catch(() => false)) {
  await confirm.first().click().catch(() => {});
  console.log("Confirmed rollout dialog if shown.");
}

console.log("Submitted (verify status in Play Console).");
await page.waitForTimeout(15_000);
if (!process.env.PLAYWRIGHT_CDP_URL) await context.close();
