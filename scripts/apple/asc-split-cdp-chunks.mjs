#!/usr/bin/env node
/** Split large `window.__ascB64 += "..."` steps into smaller atob appends (max ~4k b64 each). */
import fs from 'fs';
import path from 'path';

const maxB64 = 4000;
const inFrom = Number(process.argv[2] || 1);
const inTo = Number(process.argv[3] || 77);
const inDir = process.argv[4] || '/tmp';
const outDir = process.argv[5] || '/tmp/asc-cdp-small';

fs.mkdirSync(outDir, { recursive: true });

let outIndex = 0;
const metaUploads = [];

for (let i = inFrom; i <= inTo; i++) {
  const pad = String(i).padStart(3, '0');
  const src = path.join(inDir, `asc-cdp-${pad}.txt`);
  if (!fs.existsSync(src)) break;
  const expr = fs.readFileSync(src, 'utf8');
  const meta = fs.existsSync(path.join(inDir, `asc-cdp-${pad}.meta.json`));

  const write = (expression, awaitPromise = false) => {
    outIndex++;
    const opad = String(outIndex).padStart(3, '0');
    fs.writeFileSync(`${outDir}/asc-cdp-${opad}.txt`, expression);
    if (awaitPromise) {
      fs.writeFileSync(`${outDir}/asc-cdp-${opad}.meta.json`, '{"awaitPromise":true}');
      metaUploads.push(opad);
    }
  };

  const m = expr.match(/^window\.__ascB64 \+= "(.*)";$/s);
  if (m) {
    const b64 = m[1];
    for (let o = 0; o < b64.length; o += maxB64) {
      const part = b64.slice(o, o + maxB64);
      write(`window.__ascB64 += atob(${JSON.stringify(part)});`);
    }
  } else {
    write(expr, meta);
  }
}

console.log(JSON.stringify({ outDir, steps: outIndex, uploads: metaUploads.length }));
