#!/usr/bin/env node
/** Run /tmp/asc-upload-*.jsonl steps via Playwright (same upload technique as asc-playwright-upload.mjs). */
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';

const jsonl = process.argv[2];
const startUrl = process.argv[3];
if (!jsonl || !startUrl) {
  console.error('Usage: node asc-jsonl-runner.mjs <jsonl> <start-url>');
  process.exit(1);
}

const PROFILE = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, '.asc-playwright-profile');
const lines = fs.readFileSync(jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

const context = await chromium.launchPersistentContext(PROFILE, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1920, height: 1080 },
});
const page = context.pages()[0] || (await context.newPage());
await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
if (page.url().includes('/login')) {
  console.log('Waiting for App Store Connect sign-in…');
  await page.waitForURL((u) => !String(u).includes('/login'), { timeout: 600_000 }).catch(() => {});
  await page.goto(startUrl, { waitUntil: 'domcontentloaded', timeout: 120_000 });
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

await context.close().catch(() => {});
