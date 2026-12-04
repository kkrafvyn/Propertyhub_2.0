#!/usr/bin/env node
/**
 * Run CDP queue batches 0..224 in a persistent Chromium context (fallback when MCP loop is too slow).
 * Uses Playwright persistent profile — may require ASC login in that profile first.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const queueDir = path.join(root, '.asc-cdp-run/cdp-queue');
const progressPath = path.join(root, '.asc-cdp-run/progress.txt');
const pointerPath = path.join(root, '.asc-cdp-run/cdp-queue-pointer.txt');
const url =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';

const from = Number(process.argv[2] ?? 0);
const to = Number(process.argv[3] ?? 224);
const userDataDir =
  process.env.ASC_PW_USER_DATA ||
  path.join(root, '.asc-cdp-run/pw-user-data');

function writeProgress(n) {
  fs.writeFileSync(progressPath, String(n));
}
function writePointer(n) {
  fs.writeFileSync(pointerPath, String(n));
}

const context = await chromium.launchPersistentContext(userDataDir, {
  headless: false,
  viewport: { width: 1400, height: 900 },
});
const page = context.pages()[0] || (await context.newPage());
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(
  () => document.body?.innerText?.includes('Drag and drop to add an asset'),
  { timeout: 120000 },
);

const uploads = [];
for (let index = from; index <= to; index++) {
  const qfiles = fs.readdirSync(queueDir).filter((f) => f.endsWith('.json'));
  const qpath = path.join(queueDir, `${String(index).padStart(5, '0')}.json`);
  if (!fs.existsSync(qpath)) {
    const pad = String(index).padStart(3, '0');
    const batchPath = path.join(root, '.asc-cdp-batches', `batch-${pad}.txt`);
    if (!fs.existsSync(batchPath)) continue;
    const expression = fs.readFileSync(batchPath, 'utf8');
    const meta = fs.existsSync(path.join(root, '.asc-cdp-batches', `batch-${pad}.meta.json`));
    const result = await page.evaluate(
      async ({ expression, awaitPromise }) => {
        // eslint-disable-next-line no-eval
        const v = eval(expression);
        return awaitPromise ? await v : v;
      },
      { expression, awaitPromise: meta },
    );
    if (meta) {
      console.log(JSON.stringify({ index, result }));
      uploads.push({ index, result });
    } else {
      process.stdout.write(`[${index}] len ${result}\n`);
    }
    writeProgress(index + 1);
    continue;
  }
}

const shots = await page.evaluate(() =>
  document.body.innerText.match(/(\d+) of (\d+) App Screenshots/)?.[0],
);
console.log(JSON.stringify({ done: true, shots, uploads, href: page.url() }));
await context.close();
