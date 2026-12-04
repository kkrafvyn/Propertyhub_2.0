#!/usr/bin/env node
/** Emit one combined Runtime.evaluate expression for the next queue chunk (<= maxBytes). */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const runDir = path.join(root, '.asc-cdp-run');
const queueDir = path.join(runDir, 'cdp-queue');
const pointerPath = path.join(runDir, 'cdp-queue-pointer.txt');
const maxBytes = Number(process.env.ASC_CHUNK_MAX || 90000);

function readPtr() {
  return Number(fs.readFileSync(pointerPath, 'utf8').trim()) || 0;
}

const header = `(async () => {
  const target = 'https://appstoreconnect.apple.com/apps/6826415308/distribution/ios/version/inflight/media-manager/iphone';
  const ensure = async () => {
    if (!location.href.includes('6826415308') || !location.href.includes('media-manager/iphone')) {
      location.href = target;
      await new Promise(r => { let n=0; const t=()=>{ const b=document.body?.innerText||''; if(b.includes('Drag and drop to add an asset')) r(); else if(++n>120) r(); else setTimeout(t,500);}; t(); });
    }
  };
  const uploads = [];
  await ensure();
`;

const footer = `
  return { uploads, shots: document.body.innerText.match(/(\\d+) of (\\d+) App Screenshots/)?.[0], href: location.href };
})()`;

let ptr = readPtr();
const lines = [];
let body = '';
while (true) {
  const qpath = path.join(queueDir, `${String(ptr).padStart(5, '0')}.json`);
  if (!fs.existsSync(qpath)) break;
  const q = JSON.parse(fs.readFileSync(qpath, 'utf8'));
  const { expression } = q.params;
  const awaitPromise = !!q.params.awaitPromise;
  const line = awaitPromise
    ? `uploads.push({ index: ${q.batchIndex}, result: await (${expression}) });\n`
    : `${expression};\n`;
  if (header.length + body.length + line.length + footer.length > maxBytes && body.length > 0) break;
  body += line;
  ptr += 1;
}

if (!body.length) {
  console.error('no steps');
  process.exit(1);
}

const full = header + body + footer;
const outPath = path.join(runDir, 'chunk-expr.txt');
fs.writeFileSync(outPath, full);
fs.writeFileSync(path.join(runDir, 'chunk-end-ptr.txt'), String(ptr));
console.log(JSON.stringify({ bytes: full.length, endPtr: ptr, outPath }));
