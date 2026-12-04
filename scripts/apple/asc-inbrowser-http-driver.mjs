#!/usr/bin/env node
/**
 * Local HTTP driver for ASC in-browser CDP batch loop (prepare/advance per step).
 * GET /next -> prepare current index, return { parts, awaitPromise, index }
 * POST /done -> advance
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const batchDir = path.join(root, '.asc-cdp-batches');
const runDir = path.join(root, '.asc-cdp-run');
const progressPath = path.join(runDir, 'progress.txt');
const total = 225;
const port = Number(process.env.ASC_HTTP_PORT || 8765);
const maxIndex = process.env.ASC_MAX_INDEX !== undefined ? Number(process.env.ASC_MAX_INDEX) : total - 1;

function readProgress() {
  if (!fs.existsSync(progressPath)) return 0;
  return Number(fs.readFileSync(progressPath, 'utf8').trim()) || 0;
}

function writeProgress(n) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(progressPath, String(n));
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

function prepareStep(index) {
  const pad = String(index).padStart(3, '0');
  const exprPath = path.join(batchDir, `batch-${pad}.txt`);
  if (!fs.existsSync(exprPath)) return { error: 'missing', index, exprPath };
  const expr = fs.readFileSync(exprPath, 'utf8');
  const metaSrc = path.join(batchDir, `batch-${pad}.meta.json`);
  const awaitPromise = fs.existsSync(metaSrc);
  const splits = expr.length > 5000 ? splitTwinAtob(expr) : null;
  const parts = splits || [expr];
  return { index, parts, awaitPromise, len: expr.length };
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.url === '/status' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    const p = readProgress();
    res.end(JSON.stringify({ progress: p, total, done: p >= total || p > maxIndex }));
    return;
  }
  if (req.url === '/next' && req.method === 'GET') {
    const p = readProgress();
    if (p >= total || p > maxIndex) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ done: true, progress: p }));
      return;
    }
    const step = prepareStep(p);
    if (step.error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(step));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ done: false, ...step, progress: p }));
    return;
  }
  if (req.url === '/done' && req.method === 'POST') {
    const p = readProgress();
    if (p >= total) {
      res.writeHead(400);
      res.end('already complete');
      return;
    }
    writeProgress(p + 1);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ progress: p + 1 }));
    return;
  }
  res.writeHead(404);
  res.end('not found');
});

server.listen(port, '127.0.0.1', () => {
  console.log(JSON.stringify({ listening: port, progress: readProgress(), maxIndex }));
});
