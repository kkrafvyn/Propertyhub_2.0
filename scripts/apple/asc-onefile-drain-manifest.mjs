#!/usr/bin/env node
/**
 * Run all one-file manifest CDP steps (asc-cdp-emit-one-file-step.py payloads).
 * Prefer CURSOR_BROWSER_WS (in-app browser / viewId 09a3ac tab).
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifestPath = path.join(root, '.asc-cdp-run/one-file/manifest.json');
const emitPy = path.join(root, 'scripts/apple/asc-cdp-emit-one-file-step.py');
const viewId = process.env.ASC_VIEW_ID || '09a3ac';
const url =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';
const ws = process.env.CURSOR_BROWSER_WS;
const logPath = path.join(root, '.asc-cdp-run/one-file/drain-manifest-log.jsonl');

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
fs.writeFileSync(logPath, '');

function emit(fi, si) {
  const r = spawnSync('python3', [emitPy, viewId, String(fi), String(si)], {
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr || r.stdout || 'emit failed');
  return JSON.parse(r.stdout.trim());
}

let browser;
let page;
if (ws) {
  browser = await chromium.connectOverCDP(ws);
  page =
    browser.contexts()[0]?.pages().find((p) => p.url().includes('6826415308') && p.url().includes('media-manager/iphone')) ||
    browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) ||
    browser.contexts()[0]?.pages()[0];
} else {
  const profile = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, '.asc-playwright-profile');
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    headless: false,
    viewport: { width: 1920, height: 1080 },
  });
  browser = ctx;
  page = ctx.pages()[0] || (await ctx.newPage());
}

if (!page) {
  console.error('No page');
  process.exit(1);
}
if (!page.url().includes('media-manager/iphone')) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
}

const uploads = [];
for (let fi = 0; fi < manifest.length; fi++) {
  const n = manifest[fi].files.length + 1;
  for (let si = 0; si < n; si++) {
    const inv = emit(fi, si);
    const { expression, awaitPromise, returnByValue } = inv.params;
    process.stdout.write(`file ${fi} step ${si} … `);
    const result = await page.evaluate(
      async ({ expression, awaitPromise }) => {
        // eslint-disable-next-line no-eval
        const v = eval(expression);
        return awaitPromise ? await v : v;
      },
      { expression, awaitPromise: !!awaitPromise },
    );
    const line = { file_i: fi, step_i: si, upload: si === n - 1, result };
    fs.appendFileSync(logPath, JSON.stringify(line) + '\n');
    if (awaitPromise) {
      console.log(JSON.stringify(result));
      uploads.push(result);
    } else {
      console.log(typeof result === 'number' ? `b64len=${result}` : 'ok');
    }
  }
}

if (ws) await browser.close().catch(() => {});
else await browser.close().catch(() => {});

console.log(JSON.stringify({ done: true, uploads, logPath }));
