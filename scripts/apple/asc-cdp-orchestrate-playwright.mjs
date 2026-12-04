#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../node_modules/@playwright/test/package.json', import.meta.url),
);
const { chromium } = require('@playwright/test');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ORCH = path.join(ROOT, 'scripts/apple/asc-cdp-one-file-orchestrate.py');
const ASC_URL =
  'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';

function orch(cmd) {
  const r = spawnSync('python3', [ORCH, cmd], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    process.exit(r.status || 1);
  }
  return r.stdout.trim();
}

async function evalInvoke(page, inv) {
  const { expression, awaitPromise } = inv.params;
  return page.evaluate(
    async ({ expression, awaitPromise }) => {
      // eslint-disable-next-line no-eval
      const v = eval(expression);
      return awaitPromise ? await v : v;
    },
    { expression, awaitPromise: !!awaitPromise },
  );
}

const userData = process.env.ASC_BROWSER_USER_DATA || path.join(process.env.HOME, '.asc-playwright-profile');
const context = await chromium.launchPersistentContext(userData, {
  channel: 'chrome',
  headless: false,
  viewport: { width: 1920, height: 1080 },
});
let page =
  context.pages().find((p) => p.url().includes('6826415308')) || context.pages()[0] || (await context.newPage());
if (!page.url().includes('6826415308')) {
  await page.goto(
    'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone',
    { waitUntil: 'domcontentloaded', timeout: 120_000 },
  );
}

let substep = 0;
while (true) {
  const progress = parseInt(fs.readFileSync('/tmp/cdp-progress.txt', 'utf8').trim() || '0', 10);
  if (progress >= 53) break;
  const meta = JSON.parse(orch('prepare'));
  if (meta.done) break;
  substep += 1;
  if (substep % 20 === 0) {
    console.log(
      JSON.stringify({
        log_substep: substep,
        progress: fs.readFileSync('/tmp/cdp-progress.txt', 'utf8').trim(),
        meta,
      }),
    );
  }
  const inv = JSON.parse(fs.readFileSync('/tmp/next_cdp_invoke.json', 'utf8'));
  const value = await evalInvoke(page, inv);
  const body = { result: { type: typeof value, value } };
  fs.writeFileSync('/tmp/next_cdp_result.json', JSON.stringify(body));
  orch('finish');
  if (meta.upload) {
    console.log('UPLOAD_RESULT', JSON.stringify(body));
  }
}

console.log(
  JSON.stringify({
    finished: true,
    progress: fs.readFileSync('/tmp/cdp-progress.txt', 'utf8').trim(),
    substeps: substep,
  }),
);
