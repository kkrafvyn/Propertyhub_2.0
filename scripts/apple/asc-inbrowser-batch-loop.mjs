#!/usr/bin/env node
/**
 * Run .asc-cdp-batches steps via Playwright CDP (same tab as Cursor in-app browser).
 * Requires CURSOR_BROWSER_WS=ws://127.0.0.1:PORT/devtools/browser/...
 *
 *   CURSOR_BROWSER_WS=... node asc-inbrowser-batch-loop.mjs [fromBatch] [toBatch]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const batchDir = path.join(root, '.asc-cdp-batches');
const runDir = path.join(root, '.asc-cdp-run');
const progressPath = path.join(runDir, 'progress.txt');
const url =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';

const ws = process.env.CURSOR_BROWSER_WS;
if (!ws) {
  console.error('Set CURSOR_BROWSER_WS to the in-app browser CDP WebSocket URL.');
  process.exit(1);
}

function readProgress() {
  if (!fs.existsSync(progressPath)) return 0;
  return Number(fs.readFileSync(progressPath, 'utf8').trim()) || 0;
}

function writeProgress(n) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(progressPath, String(n));
}

function splitTwinAtob(expr) {
  const m = expr.match(
    /window\.__ascB64\+=atob\("([^"]+)"\);\s*window\.__ascB64\+=atob\("([^"]+)"\)/,
  );
  if (!m) return null;
  return [
    `(function(){ window.__ascB64+=atob(${JSON.stringify(m[1])}); return window.__ascB64.length; })()`,
    `(function(){ window.__ascB64+=atob(${JSON.stringify(m[2])}); return window.__ascB64.length; })()`,
  ];
}

function resetExpr() {
  return `(function(){ window.__ascB64=""; return 0; })()`;
}

const from = process.argv[2] !== undefined ? Number(process.argv[2]) : readProgress();
const to = process.argv[3] !== undefined ? Number(process.argv[3]) : 224;

const browser = await chromium.connectOverCDP(ws);
const page =
  browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) ||
  browser.contexts()[0]?.pages()[0];
if (!page) {
  console.error('No App Store Connect page in browser.');
  process.exit(1);
}
if (!page.url().includes('media-manager/iphone')) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
}

async function evaluate(expression, awaitPromise) {
  return page.evaluate(
    async ({ expression, awaitPromise }) => {
      // eslint-disable-next-line no-eval
      const v = eval(expression);
      return awaitPromise ? await v : v;
    },
    { expression, awaitPromise },
  );
}

const uploads = [];
for (let i = from; i <= to; i++) {
  const pad = String(i).padStart(3, '0');
  const exprPath = path.join(batchDir, `batch-${pad}.txt`);
  if (!fs.existsSync(exprPath)) break;

  const expr = fs.readFileSync(exprPath, 'utf8');
  const awaitPromise = fs.existsSync(path.join(batchDir, `batch-${pad}.meta.json`));

  process.stdout.write(`[${i}/224] `);
  if (i === 0 || expr.includes('window.__ascB64=""')) {
    await evaluate(resetExpr(), false);
  }

  let parts = [expr];
  if (!awaitPromise && expr.length > 5000) {
    const split = splitTwinAtob(expr);
    if (split) parts = split;
  }

  let last;
  for (const part of parts) {
    last = await evaluate(part, awaitPromise && parts.length === 1);
  }
  if (awaitPromise) {
    console.log(JSON.stringify(last));
    uploads.push(last);
  } else {
    console.log('len', last);
  }
  writeProgress(i + 1);
}

await browser.disconnect().catch(() => {});
console.log('DONE uploads', JSON.stringify(uploads));
