#!/usr/bin/env node
/**
 * Capture Workspace app screens at App Store iPhone 6.3" size (1179×2556)
 * using the App Review demo organization.
 *
 * Usage:
 *   node scripts/apple/capture-workspace-iphone-screens.mjs [--base=http://127.0.0.1:5199] [--pages=leads,listings]
 *
 * Starts `vite` on BRAG_PORT (default 5199) unless --base points at a running server.
 * Output: ../apple-store-assets/workspace/screenshots/iphone-63-app/<page>.jpg
 */
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assetsRoot = path.resolve(root, "../apple-store-assets");
const outDir = path.join(assetsRoot, "workspace/screenshots/iphone-63-app");

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const PORT = Number(process.env.BRAG_PORT || 5199);
const BASE = arg("base") || `http://127.0.0.1:${PORT}`;
const PAGES = (arg("pages") || "leads,listings,leases,maintenance,payments,tasks").split(",");

const WIDTH = 393;
const HEIGHT = 852;
const SCALE = 3;

const REVIEW_MARKET = {
  jurisdictionId: "GH",
  country: "Ghana",
  region: "Greater Accra",
  city: "Accra",
  searchLocation: "Accra, Ghana",
  currency: "GHS",
  timezone: "Africa/Accra",
  suggestedLocale: "en",
  defaultListingMode: "rent",
  completedAt: "2020-01-01T00:00:00.000Z",
};

async function serverReady() {
  try {
    const res = await fetch(BASE, { redirect: "manual" });
    return res.status < 500;
  } catch {
    return false;
  }
}

async function startDevServer() {
  if (await serverReady()) return () => {};
  const server = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
    { cwd: root, stdio: "pipe", env: process.env },
  );
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (await serverReady()) return () => server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 1000));
  }
  server.kill("SIGTERM");
  throw new Error(`dev server did not start on ${BASE}`);
}

async function dismissChrome(page) {
  const essential = page.getByRole("button", { name: /essential only/i }).first();
  if (await essential.isVisible().catch(() => false)) await essential.click({ timeout: 3000 }).catch(() => {});
}

async function login(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await dismissChrome(page);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: /^continue$/i }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 60_000 });
  await dismissChrome(page);
}

async function main() {
  const creds = JSON.parse(await fs.readFile(path.join(root, "secrets/app-review/workspace.json"), "utf8"));
  const slug = creds.slug || "app-review-demo";
  await fs.mkdir(outDir, { recursive: true });

  const stop = await startDevServer();
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      ...devices["iPhone 15 Pro"],
      viewport: { width: WIDTH, height: HEIGHT },
      deviceScaleFactor: SCALE,
    });
    const page = await context.newPage();
    await page.addInitScript((market) => {
      try {
        localStorage.setItem("baytmiftah_user_market", JSON.stringify(market));
        localStorage.setItem("baytmiftah_onboarding_complete", "1");
      } catch {
        /* ignore */
      }
    }, REVIEW_MARKET);
    await login(page, creds.email, creds.password);

    for (const name of PAGES) {
      await page.goto(`${BASE}/workspace/${slug}/${name}`, { waitUntil: "networkidle" }).catch(() => {});
      await dismissChrome(page);
      await page.waitForTimeout(2500);
      const png = await page.screenshot({ type: "png" });
      const out = path.join(outDir, `${name}.jpg`);
      await sharp(png).resize(WIDTH * SCALE, HEIGHT * SCALE).jpeg({ quality: 92, mozjpeg: true }).toFile(out);
      console.log(`✓ ${path.relative(assetsRoot, out)}`);
    }
    await context.close();
  } finally {
    await browser.close();
    stop();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
