#!/usr/bin/env node
/**
 * Emit one CDP step for the current batch (supports split parts).
 * Writes .asc-cdp-run/current-expr.txt and prints JSON metadata on stdout.
 *
 *   node asc-next-cdp.mjs status
 *   node asc-next-cdp.mjs emit
 *   node asc-next-cdp.mjs part-done   # advance part or whole batch
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const batchDir = path.join(root, '.asc-cdp-batches');
const runDir = path.join(root, '.asc-cdp-run');
const progressPath = path.join(runDir, 'progress.txt');
const partPath = path.join(runDir, 'part-index.txt');
const total = 225;

function readProgress() {
  if (!fs.existsSync(progressPath)) return 0;
  return Number(fs.readFileSync(progressPath, 'utf8').trim()) || 0;
}

function readPart() {
  if (!fs.existsSync(partPath)) return 0;
  return Number(fs.readFileSync(partPath, 'utf8').trim()) || 0;
}

function splitTwinAtob(expr) {
  const m = expr.match(
    /window\.__ascB64\+=atob\("([^"]+)"\);\s*window\.__ascB64\+=atob\("([^"]+)"\)/,
  );
  if (!m) return null;
  return [
    `(function(){ window.__ascB64+=atob(${JSON.stringify(m[1])}); return window.__ascB64.length; })()`,
    `(function(){ window.__ascB64+=atob(${JSON.stringify(m[2])}); return window.__ascB64.length; })()`,
  ];
}

function loadBatch(index) {
  const pad = String(index).padStart(3, '0');
  const exprPath = path.join(batchDir, `batch-${pad}.txt`);
  const expr = fs.readFileSync(exprPath, 'utf8');
  const awaitPromise = fs.existsSync(path.join(batchDir, `batch-${pad}.meta.json`));
  let parts = [expr];
  if (!awaitPromise && expr.length > 5000) {
    const split = splitTwinAtob(expr);
    if (split) parts = split;
  }
  return { index, pad, expr, awaitPromise, parts };
}

const cmd = process.argv[2] || 'status';

if (cmd === 'status') {
  const batch = readProgress();
  const part = readPart();
  console.log(JSON.stringify({ batch, part, total, done: batch >= total }));
  process.exit(0);
}

if (cmd === 'emit') {
  fs.mkdirSync(runDir, { recursive: true });
  let batch = readProgress();
  if (batch >= total) {
    console.log(JSON.stringify({ done: true }));
    process.exit(0);
  }
  const { pad, parts, awaitPromise } = loadBatch(batch);
  let part = readPart();
  if (part >= parts.length) {
    fs.writeFileSync(partPath, '0');
    part = 0;
  }
  const expression = parts[part];
  fs.writeFileSync(path.join(runDir, 'current-expr.txt'), expression);
  console.log(
    JSON.stringify({
      done: false,
      batch,
      pad,
      part,
      parts: parts.length,
      len: expression.length,
      awaitPromise: awaitPromise && parts.length === 1,
    }),
  );
  process.exit(0);
}

if (cmd === 'part-done') {
  fs.mkdirSync(runDir, { recursive: true });
  let batch = readProgress();
  const { parts } = loadBatch(batch);
  let part = readPart();
  part += 1;
  if (part >= parts.length) {
    fs.writeFileSync(progressPath, String(batch + 1));
    fs.writeFileSync(partPath, '0');
    console.log(JSON.stringify({ batchDone: batch, nextBatch: batch + 1 }));
  } else {
    fs.writeFileSync(partPath, String(part));
    console.log(JSON.stringify({ batch, nextPart: part }));
  }
  process.exit(0);
}

console.error('unknown', cmd);
process.exit(1);
