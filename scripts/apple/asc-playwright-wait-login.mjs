#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const PROFILE = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, ".asc-playwright-profile");
const OUT = path.resolve(import.meta.dirname, "../../.tmp/asc-submit");
fs.mkdirSync(OUT, { recursive: true });

const context = await chromium.launchPersistentContext(PROFILE, {
  channel: "chrome",
  headless: false,
  viewport: { width: 1600, height: 1100 },
});
const page = context.pages()[0] || (await context.newPage());
await page.goto("https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight", {
  waitUntil: "domcontentloaded",
  timeout: 120_000,
});
fs.writeFileSync(path.join(OUT, "chrome-status.json"), JSON.stringify({ url: page.url(), waiting: true }, null, 2));
console.log("opened", page.url());
try {
  await page.waitForURL((u) => !String(u).includes("/login") && !String(u).includes("idmsa.apple.com"), {
    timeout: 600_000,
  });
  await page.goto("https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight", {
    waitUntil: "domcontentloaded",
    timeout: 120_000,
  });
  const text = await page.locator("body").innerText();
  fs.writeFileSync(
    path.join(OUT, "chrome-status.json"),
    JSON.stringify({ url: page.url(), waiting: false, signedIn: true, snippet: text.slice(0, 400) }, null, 2),
  );
  console.log("SIGNED_IN", page.url());
} catch (e) {
  fs.writeFileSync(path.join(OUT, "chrome-status.json"), JSON.stringify({ url: page.url(), error: String(e) }, null, 2));
  console.log("WAIT_FAIL", page.url(), e.message);
}
// Keep Chrome open for the next step.
await new Promise(() => {});
