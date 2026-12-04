#!/usr/bin/env node
/**
 * Upload Apple-required screenshot sizes and continue App Store Connect submission.
 *
 * Required iPhone slot is Dynamic Island medium (1179x2556 / 1206x2622).
 * 1290x2796 belongs on the optional 6.9" large-display slot.
 *
 *   node scripts/apple/asc-playwright-submit.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const REPO = path.resolve(import.meta.dirname, "../..");
const PROFILE = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, ".asc-playwright-profile");
const OUT = path.join(REPO, ".tmp/asc-submit");
const WS_ASSETS = path.join(ROOT, "apple-store-assets/workspace/upload-ready");
const CS_ASSETS = path.join(ROOT, "apple-store-assets/consumer/upload-ready");

const REVIEW = {
  firstName: "Prosper",
  lastName: "Ocloo",
  phone: "+233535806980",
  email: "support@baytmiftah.com",
};

const APPS = [
  {
    key: "workspace",
    name: "BaytMiftah Workspace",
    id: "6826415308",
    ios: "https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight",
    macos: "https://appstoreconnect.apple.com/apps/6826415308/distribution/macos/version/inflight",
    iphone63: globSorted(path.join(WS_ASSETS, "iphone-63-screenshots")),
    iphone67: globSorted(path.join(WS_ASSETS, "iphone-67-screenshots")),
    ipad13: globSorted(path.join(WS_ASSETS, "ipad-13-screenshots")),
    preview: path.join(WS_ASSETS, "iphone-preview/app-preview-886x1920.mp4"),
    reviewFile: path.join(REPO, "secrets/app-review/workspace.json"),
    notes:
      "Demo org: BaytMiftah Review Demo (fictional sample data). Sign in, open Properties & Listings and CRM Leads. All listings are private drafts. No real customers or payments.",
  },
  {
    key: "consumer",
    name: "BaytMiftah",
    id: "6811717467",
    ios: "https://appstoreconnect.apple.com/apps/6811717467/distribution/ios/version/inflight",
    macos: "https://appstoreconnect.apple.com/apps/6811717467/distribution/macos/version/inflight",
    iphone63: globSorted(path.join(CS_ASSETS, "iphone-63-screenshots")),
    iphone67: globSorted(path.join(CS_ASSETS, "iphone-67-screenshots")),
    ipad13: globSorted(path.join(CS_ASSETS, "ipad-13-screenshots")),
    preview: path.join(CS_ASSETS, "iphone-preview/app-preview-886x1920.mp4"),
    reviewFile: path.join(REPO, "secrets/app-review/consumer.json"),
    notes:
      "BaytMiftah consumer — iPhone and iPad only (no Mac build for this app).\n\nWithout sign-in: open Discover or Search and browse three fictional “App Review Sample” listings in Accra (public catalog).\n\nSign in with the demo account. If onboarding appears, choose Ghana / Greater Accra / Resident; optional banners may be dismissed. Test Saved and the consumer hub.\n\nAll listings are fictional; no payments or real transactions.",
    skipMacos: true,
  },
];

function globSorted(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => /\.(jpe?g|png)$/i.test(n))
    .sort()
    .map((n) => path.join(dir, n));
}

function loadReview(file) {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function countsFromText(text) {
  return {
    prev: text.match(/(\d+) of (\d+) App Previews/)?.[0] ?? null,
    shots: text.match(/(\d+) of (\d+) App Screenshots/)?.[0] ?? null,
    errors: [...text.matchAll(/dimensions|wrong size|must be|required|invalid/gi)].slice(0, 8).map((m) => m[0]),
  };
}

async function shot(page, name) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true }).catch(() => page.screenshot({ path: file }));
  return file;
}

async function dump(page, name) {
  const file = await shot(page, name);
  const text = await page.locator("body").innerText().catch(() => "");
  fs.writeFileSync(path.join(OUT, `${name}.txt`), `${page.url()}\n\n${text}`);
  return { url: page.url(), file, counts: countsFromText(text), text };
}

async function ensureSignedIn(page) {
  if (!page.url().includes("appstoreconnect.apple.com")) {
    await page.goto("https://appstoreconnect.apple.com/apps", { waitUntil: "domcontentloaded", timeout: 120_000 });
  }
  if (page.url().includes("/login") || page.url().includes("idmsa.apple.com")) {
    console.log("ASC session needs sign-in. Complete login in the Chrome window (10 min)…");
    await page.waitForURL((u) => !String(u).includes("/login") && !String(u).includes("idmsa.apple.com"), {
      timeout: 600_000,
    });
  }
}

async function openIos(page, app) {
  await page.goto(app.ios, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(2500);
  await ensureSignedIn(page);
  if (!page.url().includes("/ios/")) {
    await page.goto(app.ios, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForTimeout(2500);
  }
}

async function clickText(page, patterns, timeout = 8000) {
  for (const pattern of patterns) {
    const loc = page.getByText(pattern, { exact: false }).first();
    if (await loc.count()) {
      try {
        await loc.click({ timeout });
        await page.waitForTimeout(1200);
        return String(pattern);
      } catch {
        /* try next */
      }
    }
  }
  return null;
}

async function selectIphoneSlot(page, kind) {
  const want =
    kind === "63"
      ? [/6\.3/, /6\.1/, /medium display/i, /iPhone 16 Pro(?! Max)/, /required/i]
      : [/6\.9/, /6\.7/, /large display/i, /Pro Max/];
  const clicked = await clickText(page, want);
  await page.waitForTimeout(800);
  return clicked;
}

async function openMedia(page, device) {
  const url = page.url();
  const base = url.split("/media-manager")[0];
  const target = `${base.replace(/\/$/, "")}/media-manager/${device}`;
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 120_000 }).catch(async () => {
    await clickText(page, [/App Previews and Screenshots/i, /Preview and Screenshot/i, /Media Manager/i]);
    await clickText(page, device === "ipad" ? [/iPad/] : [/iPhone/]);
  });
  await page.waitForTimeout(2000);
}

async function clearScreenshots(page) {
  for (let i = 0; i < 12; i++) {
    const del = page
      .locator(
        'button[aria-label*="Delete" i], button[aria-label*="Remove" i], [data-test-delete], button:has-text("Delete")',
      )
      .first();
    if (!(await del.count()) || !(await del.isVisible().catch(() => false))) {
      const cards = page.locator('[class*="screenshot" i] button, [class*="asset" i] button');
      const n = await cards.count();
      let clicked = false;
      for (let j = 0; j < n; j++) {
        const btn = cards.nth(j);
        const label = ((await btn.getAttribute("aria-label")) || (await btn.innerText().catch(() => ""))).toLowerCase();
        if (label.includes("delete") || label.includes("remove")) {
          await btn.click({ timeout: 2000 }).catch(() => {});
          clicked = true;
          break;
        }
      }
      if (!clicked) break;
    } else {
      await del.click({ timeout: 2000 }).catch(() => {});
    }
    await page.waitForTimeout(700);
    await clickText(page, [/^Delete$/, /^Remove$/, /^OK$/], 1500);
  }
}

async function uploadFiles(page, files) {
  const existing = await page.locator("input[type=file]").count();
  if (!existing) {
    await page.locator("body").click({ position: { x: 400, y: 360 } }).catch(() => {});
    await page.waitForTimeout(400);
  }
  const input = page.locator("input[type=file]").first();
  if (!(await input.count())) {
    return { ok: false, reason: "no file input" };
  }
  await input.setInputFiles(files);
  await page.waitForTimeout(Math.min(4000 + files.length * 2500, 25000));
  const text = await page.locator("body").innerText().catch(() => "");
  return { ok: true, ...countsFromText(text) };
}

async function fillIfEmpty(locator, value) {
  if (!(await locator.count())) return false;
  const current = (await locator.inputValue().catch(() => "")).trim();
  if (current) return false;
  await locator.fill(value);
  return true;
}

async function fillReview(page, app) {
  const creds = loadReview(app.reviewFile);
  await page.goto(app.ios, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(2000);
  const reviewHeading = page.getByText("App Review Information", { exact: false }).first();
  if (await reviewHeading.count()) {
    await reviewHeading.scrollIntoViewIfNeeded().catch(() => {});
  } else {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  }
  await page.waitForTimeout(800);

  const byLabel = async (re, value) => {
    const loc = page.getByLabel(re).first();
    return fillIfEmpty(loc, value);
  };
  await byLabel(/first name/i, REVIEW.firstName);
  await byLabel(/last name/i, REVIEW.lastName);
  await byLabel(/phone/i, REVIEW.phone);
  await byLabel(/email/i, REVIEW.email);

  const signIn = page.getByLabel(/sign-?in required/i).first();
  if (await signIn.count()) {
    const checked = await signIn.isChecked().catch(() => false);
    if (!checked) await signIn.check().catch(() => {});
  }
  if (creds?.email) {
    await byLabel(/user name|username/i, creds.email);
    const pw = page.locator('input[type="password"]').first();
    await fillIfEmpty(pw, creds.password);
  }
  const notes = page.getByLabel(/notes/i).first();
  if (await notes.count()) {
    const current = (await notes.inputValue().catch(() => "")).trim();
    if (!current) await notes.fill(app.notes);
  }

  const save = page.getByRole("button", { name: /^Save$/ }).first();
  if (await save.count()) {
    const disabled = await save.isDisabled().catch(() => true);
    if (!disabled) {
      await save.click();
      await page.waitForTimeout(2500);
    }
  }
}

async function addForReview(page, app) {
  await page.goto(app.ios, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(2000);
  const add = page.getByRole("button", { name: /Add for Review|Submit for Review/i }).first();
  if (!(await add.count())) {
    return { ok: false, reason: "Add for Review not found", url: page.url() };
  }
  const disabled = await add.isDisabled().catch(() => false);
  if (disabled) {
    const text = await page.locator("body").innerText();
    return { ok: false, reason: "Add for Review disabled", blockers: extractBlockers(text), url: page.url() };
  }
  await add.click();
  await page.waitForTimeout(2000);
  await clickText(page, [/^Submit$/, /Submit to App Review/i, /Add for Review/i, /^Continue$/], 4000);
  await page.waitForTimeout(3000);
  const text = await page.locator("body").innerText();
  return {
    ok: /Waiting for Review|In Review|Pending Review/.test(text),
    status: text.match(/Waiting for Review|In Review|Prepare for Submission|Rejected|Missing/)?.[0] ?? null,
    blockers: extractBlockers(text),
    url: page.url(),
  };
}

function extractBlockers(text) {
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  return lines
    .filter((l) =>
      /missing|required|must |select a build|screenshot|contact|sign-in|export compliance|cannot|incomplete/i.test(l),
    )
    .slice(0, 20);
}

async function processApp(page, app) {
  const summary = { app: app.key, uploads: {}, review: null, submit: null };
  console.log(`\n=== ${app.name} ===`);
  await openIos(page, app);
  summary.initial = await dump(page, `${app.key}-ios-initial`);
  console.log("initial", summary.initial.url, summary.initial.counts);

  if (/Waiting for Review|In Review/.test(summary.initial.text) && !/Prepare for Submission/.test(summary.initial.text)) {
    console.log(`${app.key} iOS already in review — skipping media changes`);
    summary.submit = { ok: true, status: "already-in-review" };
    return summary;
  }

  await openMedia(page, "iphone");
  await selectIphoneSlot(page, "63");
  await dump(page, `${app.key}-iphone-63-before`);
  await clearScreenshots(page);
  console.log("uploading required 6.3\" set", app.iphone63.length);
  summary.uploads.iphone63 = await uploadFiles(page, app.iphone63);
  await dump(page, `${app.key}-iphone-63-after`);
  console.log("6.3", summary.uploads.iphone63);

  if (fs.existsSync(app.preview)) {
    summary.uploads.preview = await uploadFiles(page, [app.preview]);
    console.log("preview", summary.uploads.preview);
  }

  const large = await selectIphoneSlot(page, "69");
  if (large && app.iphone67.length) {
    await clearScreenshots(page);
    summary.uploads.iphone67 = await uploadFiles(page, app.iphone67);
    console.log("6.9", summary.uploads.iphone67);
    await dump(page, `${app.key}-iphone-69-after`);
  }

  await openMedia(page, "ipad");
  await clickText(page, [/13/, /12\.9/]);
  await dump(page, `${app.key}-ipad-before`);
  await clearScreenshots(page);
  summary.uploads.ipad13 = await uploadFiles(page, app.ipad13);
  await dump(page, `${app.key}-ipad-after`);
  console.log("ipad", summary.uploads.ipad13);

  await fillReview(page, app);
  summary.review = await dump(page, `${app.key}-review`);
  summary.submit = await addForReview(page, app);
  await dump(page, `${app.key}-submit`);
  console.log("submit", summary.submit);
  return summary;
}

const results = [];
const context = await chromium.launchPersistentContext(PROFILE, {
  channel: "chrome",
  headless: false,
  viewport: { width: 1600, height: 1100 },
  args: ["--disable-dev-shm-usage"],
});
const page = context.pages()[0] || (await context.newPage());

try {
  await page.goto("https://appstoreconnect.apple.com/apps", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await ensureSignedIn(page);
  await dump(page, "apps-home");
  for (const app of APPS) {
    try {
      results.push(await processApp(page, app));
    } catch (err) {
      results.push({ app: app.key, error: String(err?.message || err) });
      await dump(page, `${app.key}-error`).catch(() => {});
    }
  }
} finally {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(results, null, 2));
  console.log("\nWrote", path.join(OUT, "summary.json"));
}

await context.close().catch(() => {});
