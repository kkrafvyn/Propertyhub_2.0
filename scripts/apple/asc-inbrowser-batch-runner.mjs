#!/usr/bin/env node
/**
 * Print one batch step for in-app browser CDP (agent passes output to browser_cdp).
 * Usage: node asc-inbrowser-batch-runner.mjs <index>
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const i = Number(process.argv[2]);
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.asc-cdp-batches');
const pad = String(i).padStart(3, '0');
const exprPath = path.join(dir, `batch-${pad}.txt`);
if (!fs.existsSync(exprPath)) {
  console.error('missing', exprPath);
  process.exit(1);
}
const expr = fs.readFileSync(exprPath, 'utf8');
const awaitPromise = fs.existsSync(path.join(dir, `batch-${pad}.meta.json`));
process.stdout.write(JSON.stringify({ index: i, len: expr.length, awaitPromise, expression: expr }));
