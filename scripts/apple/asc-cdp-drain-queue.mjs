#!/usr/bin/env node
/**
 * Drain .asc-cdp-run/cdp-queue via Playwright page.evaluate on ASC tab.
 * Connect with CURSOR_BROWSER_WS (same in-app browser tab).
 *
 *   CURSOR_BROWSER_WS=ws://... node asc-cdp-drain-queue.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const runDir = path.join(root, '.asc-cdp-run');
const queueDir = path.join(runDir, 'cdp-queue');
const pointerPath = path.join(runDir, 'cdp-queue-pointer.txt');
const progressPath = path.join(runDir, 'progress.txt');
const url =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';

const ws = process.env.CURSOR_BROWSER_WS;
if (!ws) {
  console.error('Set CURSOR_BROWSER_WS');
  process.exit(1);
}

function readPointer() {
  if (!fs.existsSync(pointerPath)) return 0;
  return Number(fs.readFileSync(pointerPath, 'utf8').trim()) || 0;
}

function writePointer(n) {
  fs.writeFileSync(pointerPath, String(n));
}

function writeProgress(n) {
  fs.writeFileSync(progressPath, String(n));
}

const browser = await chromium.connectOverCDP(ws);
const page =
  browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) ||
  browser.contexts()[0]?.pages()[0];
if (!page) {
  console.error('No ASC page');
  process.exit(1);
}
if (!page.url().includes('media-manager/iphone')) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
}

const uploads = [];
let ptr = readPointer();
for (;;) {
  const qpath = path.join(queueDir, `${String(ptr).padStart(5, '0')}.json`);
  if (!fs.existsSync(qpath)) break;
  const q = JSON.parse(fs.readFileSync(qpath, 'utf8'));
  const { expression, awaitPromise, returnByValue } = q.params;
  process.stdout.write(`[${ptr}] batch ${q.batchIndex} … `);
  const result = await page.evaluate(
    async ({ expression, awaitPromise }) => {
      // eslint-disable-next-line no-eval
      const v = eval(expression);
      return awaitPromise ? await v : v;
    },
    { expression, awaitPromise: !!awaitPromise },
  );
  if (awaitPromise) {
    console.log(JSON.stringify(result));
    uploads.push(result);
  } else {
    console.log('len', result);
  }
  ptr += 1;
  writePointer(ptr);
  const next = path.join(queueDir, `${String(ptr).padStart(5, '0')}.json`);
  if (!fs.existsSync(next)) {
    writeProgress(q.batchIndex + 1);
    break;
  }
  const nextQ = JSON.parse(fs.readFileSync(next, 'utf8'));
  if (nextQ.batchIndex !== q.batchIndex) writeProgress(q.batchIndex + 1);
}

await browser.disconnect().catch(() => {});
console.log('DONE ptr', ptr, 'uploads', uploads.length);
