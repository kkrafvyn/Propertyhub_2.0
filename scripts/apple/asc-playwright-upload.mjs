#!/usr/bin/env node
/**
 * Upload App Store Connect media via file-input injection (Safari/Chrome session).
 *
 *   export PATH="$HOME/.local/node/bin:$PATH"
 *   node scripts/apple/asc-playwright-upload.mjs iphone
 *   node scripts/apple/asc-playwright-upload.mjs ipad
 *
 * First run opens Chrome; sign in to App Store Connect when prompted, then re-run.
 */
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '../../../apple-store-assets/workspace/upload-ready');
const PROFILE = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, '.asc-playwright-profile');

const TARGETS = {
  iphone: {
    url: 'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone',
    files: [
      path.join(ROOT, 'iphone-preview/app-preview-886x1920.mp4'),
      ...fs.readdirSync(path.join(ROOT, 'iphone-67-screenshots')).sort().map((n) => path.join(ROOT, 'iphone-67-screenshots', n)),
    ],
  },
  ipad: {
    url: 'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/ipad',
    files: fs.readdirSync(path.join(ROOT, 'ipad-13-screenshots')).sort().map((n) => path.join(ROOT, 'ipad-13-screenshots', n)),
  },
  mac: {
    url: 'https://appstoreconnect.apple.com/apps/6826415308/distribution/macos/version/inflight',
    files: [path.join(ROOT, 'mac-preview/mac-workspace-app-preview-1920x1080.mp4')],
  },
};

async function uploadOne(page, filePath) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  const name = path.basename(filePath);
  const mime = filePath.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/jpeg';
  return page.evaluate(
    async ({ b64, name, mime }) => {
      const r = await fetch(`data:${mime};base64,` + b64);
      const b = await r.blob();
      const file = new File([b], name, { type: mime });
      const input = document.querySelector('input[type=file]');
      if (!input) return { ok: false, reason: 'no file input' };
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((x) => setTimeout(x, 8000));
      const text = document.body.innerText;
      return {
        ok: true,
        prev: text.match(/(\d+) of (\d+) App Previews/)?.[0] ?? null,
        shots: text.match(/(\d+) of (\d+) App Screenshots/)?.[0] ?? null,
      };
    },
    { b64, name, mime },
  );
}

const key = process.argv[2] || 'iphone';
const target = TARGETS[key];
if (!target) {
  console.error('Usage: node asc-playwright-upload.mjs iphone|ipad|mac');
  process.exit(1);
}

for (const f of target.files) {
  if (!fs.existsSync(f)) {
    console.error('Missing file:', f);
    process.exit(1);
  }
}

const context = await chromium.launchPersistentContext(PROFILE, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1920, height: 1080 },
});
const page = context.pages()[0] || (await context.newPage());
await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 120_000 });

if (page.url().includes('/login')) {
  console.log('Sign in to App Store Connect in the Chrome window (waiting up to 10 min)…');
  await page.waitForURL((u) => !String(u).includes('/login'), { timeout: 600_000 }).catch(() => {});
  await page.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
}

await page.waitForFunction(
  () => document.body.innerText.includes('Drag and drop') || document.querySelector('input[type=file]'),
  { timeout: 120_000 },
);

for (const f of target.files) {
  console.log('Uploading', path.basename(f), '…');
  const result = await uploadOne(page, f);
  console.log(result);
}

console.log('Done. Review counts in the browser, then Save on the version page if needed.');
await context.close().catch(() => {});
