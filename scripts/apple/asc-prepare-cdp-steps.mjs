#!/usr/bin/env node
/**
 * Write CDP step files under a persistent dir (default: repo .asc-cdp-cache).
 * Usage: node asc-prepare-cdp-steps.mjs <jsonl> [outDir]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const jsonl = process.argv[2];
const outDir =
  process.argv[3] ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.asc-cdp-cache');

if (!jsonl || !fs.existsSync(jsonl)) {
  console.error('Usage: node asc-prepare-cdp-steps.mjs <jsonl> [outDir]');
  process.exit(1);
}

const lines = fs.readFileSync(jsonl, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) {
  if (f.startsWith('asc-cdp-')) fs.unlinkSync(path.join(outDir, f));
}
let n = 0;
for (const line of lines) {
  n++;
  const pad = String(n).padStart(3, '0');
  fs.writeFileSync(path.join(outDir, `asc-cdp-${pad}.txt`), line.expression);
  if (line.awaitPromise) {
    fs.writeFileSync(
      path.join(outDir, `asc-cdp-${pad}.meta.json`),
      JSON.stringify({ awaitPromise: true }),
    );
  }
}
console.log(JSON.stringify({ outDir, steps: n }));
