#!/usr/bin/env node
/**
 * Run one CDP step file via Playwright page.evaluate (external Chrome profile).
 * In-app uploads use browser MCP instead; this is a fallback when CURSOR_BROWSER_WS is unset.
 *
 *   node asc-run-small-cdp.mjs <stepDir> <from> <to>
 */
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const stepDir = process.argv[2];
const from = Number(process.argv[3] || 1);
const to = Number(process.argv[4] || from);
const url =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';
const PROFILE = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, '.asc-playwright-profile');

if (!stepDir) {
  console.error('Usage: node asc-run-small-cdp.mjs <stepDir> <from> [to]');
  process.exit(1);
}

const context = await chromium.launchPersistentContext(PROFILE, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1920, height: 1080 },
});
const page = context.pages()[0] || (await context.newPage());
if (!page.url().includes('appstoreconnect')) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });

const uploads = [];
for (let i = from; i <= to; i++) {
  const pad = String(i).padStart(3, '0');
  const exprPath = path.join(stepDir, `asc-cdp-${pad}.txt`);
  if (!fs.existsSync(exprPath)) break;
  const expression = fs.readFileSync(exprPath, 'utf8');
  const awaitPromise = fs.existsSync(path.join(stepDir, `asc-cdp-${pad}.meta.json`));
  process.stdout.write(`[${pad}] `);
  const result = await page.evaluate(
    async ({ expression, awaitPromise }) => {
      // eslint-disable-next-line no-eval
      const v = eval(expression);
      return awaitPromise ? await v : v;
    },
    { expression, awaitPromise },
  );
  if (awaitPromise) {
    console.log(JSON.stringify(result));
    uploads.push(result);
  } else console.log('ok');
}

await context.close().catch(() => {});
console.log('UPLOADS', JSON.stringify(uploads));
