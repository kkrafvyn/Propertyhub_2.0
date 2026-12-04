#!/usr/bin/env node
/**
 * Execute one CDP invoke JSON file via Playwright CDP.
 * Usage: CURSOR_BROWSER_WS=ws://... node asc-cdp-run-invoke-file.mjs /tmp/next_cdp_invoke.json
 * Writes result JSON to path in ASC_CDP_RESULT or /tmp/next_cdp_result.json
 * Exit 2 if CURSOR_BROWSER_WS unset (caller should use browser MCP).
 */
import fs from 'fs';
import { createRequire } from 'module';

const require = createRequire(
  new URL('../../node_modules/@playwright/test/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');

const invokePath = process.argv[2];
const outPath = process.env.ASC_CDP_RESULT || '/tmp/next_cdp_result.json';
const ws = process.env.CURSOR_BROWSER_WS;
if (!invokePath || !fs.existsSync(invokePath)) {
  console.error('missing invoke json path');
  process.exit(1);
}
if (!ws) process.exit(2);

const inv = JSON.parse(fs.readFileSync(invokePath, 'utf8'));
const browser = await chromium.connectOverCDP(ws);
const page =
  browser.contexts()[0]?.pages().find((p) => p.url().includes('6826415308')) ||
  browser.contexts()[0]?.pages().find((p) => p.url().includes('appstoreconnect')) ||
  browser.contexts()[0]?.pages()[0];
if (!page) {
  console.error('no page');
  process.exit(1);
}
const { expression, awaitPromise, returnByValue } = inv.params;
const value = await page.evaluate(
  async ({ expression, awaitPromise }) => {
    // eslint-disable-next-line no-eval
    const v = eval(expression);
    return awaitPromise ? await v : v;
  },
  { expression, awaitPromise: !!awaitPromise },
);
const payload = {
  result: { type: typeof value, value },
};
fs.writeFileSync(outPath, JSON.stringify(payload));
await browser.disconnect().catch(() => {});
console.log(JSON.stringify({ ok: true, outPath, valuePreview: String(value).slice(0, 120) }));
