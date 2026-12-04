#!/usr/bin/env node
/**
 * Track in-app ASC batch CDP progress (.asc-cdp-batches).
 *
 *   node asc-inbrowser-progress.mjs status
 *   node asc-inbrowser-progress.mjs prepare [index]
 *   node asc-inbrowser-progress.mjs advance
 *
 * prepare writes .asc-cdp-run/next-expr.txt and next-meta.json (if upload step).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const batchDir = path.join(root, '.asc-cdp-batches');
const runDir = path.join(root, '.asc-cdp-run');
const progressPath = path.join(runDir, 'progress.txt');
const total = 225;

function readProgress() {
  if (!fs.existsSync(progressPath)) return 0;
  return Number(fs.readFileSync(progressPath, 'utf8').trim()) || 0;
}

function writeProgress(n) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(progressPath, String(n));
}

const cmd = process.argv[2] || 'status';

if (cmd === 'status') {
  const p = readProgress();
  console.log(JSON.stringify({ progress: p, total, next: p < total ? p : null, done: p >= total }));
  process.exit(0);
}

if (cmd === 'advance') {
  const p = readProgress();
  if (p >= total) {
    console.error('already complete');
    process.exit(1);
  }
  writeProgress(p + 1);
  console.log(JSON.stringify({ progress: p + 1 }));
  process.exit(0);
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

if (cmd === 'prepare') {
  const index = process.argv[3] !== undefined ? Number(process.argv[3]) : readProgress();
  const pad = String(index).padStart(3, '0');
  const exprPath = path.join(batchDir, `batch-${pad}.txt`);
  if (!fs.existsSync(exprPath)) {
    console.error('missing', exprPath);
    process.exit(1);
  }
  fs.mkdirSync(runDir, { recursive: true });
  const expr = fs.readFileSync(exprPath, 'utf8');
  fs.writeFileSync(path.join(runDir, 'next-expr.txt'), expr);
  const metaSrc = path.join(batchDir, `batch-${pad}.meta.json`);
  const metaDst = path.join(runDir, 'next-meta.json');
  if (fs.existsSync(metaSrc)) fs.copyFileSync(metaSrc, metaDst);
  else if (fs.existsSync(metaDst)) fs.unlinkSync(metaDst);

  const splits = expr.length > 5000 ? splitTwinAtob(expr) : null;
  if (splits) {
    fs.writeFileSync(path.join(runDir, 'next-steps.json'), JSON.stringify({ index, parts: splits }));
  } else if (fs.existsSync(path.join(runDir, 'next-steps.json'))) {
    fs.unlinkSync(path.join(runDir, 'next-steps.json'));
  }

  console.log(
    JSON.stringify({
      index,
      len: expr.length,
      awaitPromise: fs.existsSync(metaSrc),
      exprPath,
      parts: splits ? splits.length : 1,
    }),
  );
  process.exit(0);
}

console.error('unknown cmd', cmd);
process.exit(1);
