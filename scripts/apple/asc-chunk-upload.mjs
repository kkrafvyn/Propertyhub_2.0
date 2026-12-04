#!/usr/bin/env node
/** Print CDP Runtime.evaluate expressions (JSON lines) for chunked ASC file-input uploads. */
import fs from 'fs';
import path from 'path';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: node asc-chunk-upload.mjs <file> [...]');
  process.exit(1);
}

const chunkSize = 28000;

function linesForFile(filePath) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  const name = path.basename(filePath);
  const mime = filePath.toLowerCase().endsWith('.mp4') ? 'video/mp4' : 'image/jpeg';
  const parts = [];
  for (let i = 0; i < b64.length; i += chunkSize) parts.push(b64.slice(i, i + chunkSize));

  const out = [];
  out.push({ step: 'reset', expression: 'window.__ascB64 = "";' });
  for (const part of parts) {
    out.push({
      step: 'chunk',
      expression: `window.__ascB64 += ${JSON.stringify(part)};`,
    });
  }
  out.push({
    step: 'upload',
    expression: `(async () => {
      const b64 = window.__ascB64;
      const r = await fetch('data:${mime};base64,' + b64);
      const b = await r.blob();
      const file = new File([b], ${JSON.stringify(name)}, { type: ${JSON.stringify(mime)} });
      const input = document.querySelector('input[type=file]');
      if (!input) return { ok: false, file: ${JSON.stringify(name)} };
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(x => setTimeout(x, 7000));
      return {
        ok: true,
        file: ${JSON.stringify(name)},
        prev: document.body.innerText.match(/(\\d+) of (\\d+) App Previews/)?.[0],
        shots: document.body.innerText.match(/(\\d+) of (\\d+) App Screenshots/)?.[0],
      };
    })()`,
    awaitPromise: true,
  });
  return out;
}

for (const f of files) {
  for (const line of linesForFile(f)) {
    console.log(JSON.stringify(line));
  }
}
