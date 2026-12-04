#!/usr/bin/env node
/**
 * Run /tmp/cdp-inv-{from..to}.json via Playwright persistent profile (logged-in ASC).
 * NOT the in-app viewId tab — use when MCP loop is too slow.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(
  new URL('../../node_modules/@playwright/test/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');

const from = parseInt(process.argv[2] || '1', 10);
const to = parseInt(process.argv[3] || '41', 10);
const userData =
  process.env.ASC_BROWSER_USER_DATA ||
  path.join(process.env.HOME, '.asc-playwright-profile');
const ASC_URL =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';

const uploads = [];
const errors = [];

const context = await chromium.launchPersistentContext(userData, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1920, height: 1080 },
});
let page =
  context.pages().find((p) => p.url().includes('media-manager/iphone')) ||
  context.pages().find((p) => p.url().includes('6826415308')) ||
  context.pages()[0] ||
  (await context.newPage());

if (!page.url().includes('6826415308')) {
  await page.goto(ASC_URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
}
if (!page.url().includes('media-manager/iphone')) {
  await page.goto(ASC_URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForTimeout(4000);
}

for (let i = from; i <= to; i++) {
  const inv = JSON.parse(fs.readFileSync(`/tmp/cdp-inv-${i}.json`, 'utf8'));
  const { expression, awaitPromise } = inv.params;
  try {
    const value = await page.evaluate(
      async ({ expression, awaitPromise }) => {
        // eslint-disable-next-line no-eval
        const v = eval(expression);
        return awaitPromise ? await v : v;
      },
      { expression, awaitPromise: !!awaitPromise },
    );
    if (awaitPromise) uploads.push({ step: i, value });
    console.log(JSON.stringify({ step: i, ok: true, upload: !!awaitPromise, value }));
  } catch (e) {
    errors.push({ step: i, error: String(e) });
    console.log(JSON.stringify({ step: i, ok: false, error: String(e) }));
  }
}

const shots = await page.evaluate(() => {
  const t = document.body?.innerText || '';
  return (t.match(/(\d+) of (\d+) App Screenshots/) || [])[0] || null;
});
console.log(JSON.stringify({ done: true, url: page.url(), shots, uploads, errors }));
await context.close();
