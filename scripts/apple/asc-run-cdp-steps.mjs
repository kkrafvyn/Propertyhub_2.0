#!/usr/bin/env node
/**
 * Run /tmp/asc-cdp-*.txt steps via Playwright CDP when CURSOR_BROWSER_WS is set.
 * Does NOT close the browser (disconnect only).
 *
 * Usage:
 *   CURSOR_BROWSER_WS=ws://127.0.0.1:PORT/devtools/browser/... \
 *     node scripts/apple/asc-run-cdp-steps.mjs [from] [to]
 */
import fs from 'fs';
import { chromium } from '@playwright/test';

const from = Number(process.argv[2] || 1);
const to = Number(process.argv[3] || 77);
const ws = process.env.CURSOR_BROWSER_WS;

if (!ws) {
  console.error('Set CURSOR_BROWSER_WS to the Simple Browser CDP WebSocket URL.');
  process.exit(1);
}

const browser = await chromium.connectOverCDP(ws);
const page =
  browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) ||
  browser.contexts()[0]?.pages()[0];
if (!page) {
  console.error('No App Store Connect page found.');
  process.exit(1);
}

const uploads = [];
for (let i = from; i <= to; i++) {
  const pad = String(i).padStart(3, '0');
  const exprPath = `/tmp/asc-cdp-${pad}.txt`;
  const metaPath = `/tmp/asc-cdp-${pad}.meta.json`;
  const expression = fs.readFileSync(exprPath, 'utf8');
  const awaitPromise = fs.existsSync(metaPath);
  process.stdout.write(`[${i}/${to}] ${awaitPromise ? 'upload' : 'expr'}… `);
  const result = await page.evaluate(
    async ({ expression, awaitPromise }) => {
      // eslint-disable-next-line no-eval
      const v = eval(expression);
      return awaitPromise ? await v : v;
    },
    { expression, awaitPromise }
  );
  if (awaitPromise) {
    console.log(JSON.stringify(result));
    uploads.push(result);
  } else {
    console.log('ok');
  }
}

await browser.disconnect().catch(() => {});
console.log('UPLOADS', JSON.stringify(uploads));
