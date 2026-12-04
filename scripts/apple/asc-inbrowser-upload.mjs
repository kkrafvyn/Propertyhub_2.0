#!/usr/bin/env node
/**
 * Upload ASC media by driving the Cursor Simple Browser tab via CDP.
 * Usage: CURSOR_BROWSER_WS=ws://... node scripts/apple/asc-inbrowser-upload.mjs /tmp/asc-upload-iphone.jsonl
 *
 * If CURSOR_BROWSER_WS is unset, prints CDP steps count and exits (use manual MCP loop).
 */
import fs from 'fs';
import { chromium } from '@playwright/test';

const jsonl = process.argv[2];
const ws = process.env.CURSOR_BROWSER_WS;
if (!jsonl || !fs.existsSync(jsonl)) {
  console.error('Usage: CURSOR_BROWSER_WS=ws://... node asc-inbrowser-upload.mjs <jsonl>');
  process.exit(1);
}

const lines = fs.readFileSync(jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

if (!ws) {
  console.log('No CURSOR_BROWSER_WS —', lines.length, 'steps in', jsonl);
  process.exit(0);
}

const browser = await chromium.connectOverCDP(ws);
const page = browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) || browser.contexts()[0]?.pages()[0];
if (!page) {
  console.error('No ASC page in browser');
  process.exit(1);
}

for (let i = 0; i < lines.length; i++) {
  const { step, expression, awaitPromise } = lines[i];
  process.stdout.write(`[${i + 1}/${lines.length}] ${step}… `);
  const result = await page.evaluate(async (expr) => {
    // eslint-disable-next-line no-eval
    return await eval(expr);
  }, expression);
  if (awaitPromise && result && typeof result === 'object') console.log(JSON.stringify(result));
  else console.log('ok');
}

await browser.disconnect().catch(() => {});
