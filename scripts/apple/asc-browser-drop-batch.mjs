#!/usr/bin/env node
/** Emit CDP Runtime.evaluate drop payload for one batch index (stdout JSON). */
import fs from 'node:fs';

const batchPath = process.argv[2];
const index = Number(process.argv[3] ?? 0);
const items = JSON.parse(fs.readFileSync(batchPath, 'utf8'));
const slice = items.slice(index, index + 1);
const expr = `(async () => {
  const items = ${JSON.stringify(slice)};
  const files = items.map(({ name, b64 }) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], name, { type: 'image/jpeg' });
  });
  const dt = new DataTransfer();
  files.forEach((f) => dt.items.add(f));
  const el =
    document.querySelector('.byFAPC') ||
    [...document.querySelectorAll('div')].find((e) => e.textContent?.trim() === 'Drag and drop to add an asset.');
  if (!el) return { ok: false, reason: 'drop zone not found' };
  for (const type of ['dragenter', 'dragover', 'drop']) {
    el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
  await new Promise((r) => setTimeout(r, 8000));
  const text = document.body.innerText;
  const shots = text.match(/(\\d+) of (\\d+) App Screenshots/);
  return { ok: true, screenshots: shots ? shots[0] : null };
})()`;

process.stdout.write(JSON.stringify({ expression: expr, awaitPromise: true }));
