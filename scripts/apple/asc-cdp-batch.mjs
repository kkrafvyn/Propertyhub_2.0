#!/usr/bin/env node
/** Emit shell-friendly batches: one JSON file per step for external CDP driver */
import fs from 'fs';
const jsonl = process.argv[2] || '/tmp/asc-upload-iphone.jsonl';
const start = parseInt(process.argv[3] || '2', 10);
const end = parseInt(process.argv[4] || '77', 10);
const lines = fs.readFileSync(jsonl, 'utf8').trim().split('\n');
for (let i = start; i <= end && i <= lines.length; i++) {
  const o = JSON.parse(lines[i - 1]);
  const out = `/tmp/asc-mcp-step-${String(i).padStart(3, '0')}.json`;
  fs.writeFileSync(
    out,
    JSON.stringify({
      method: 'Runtime.evaluate',
      params: {
        expression: o.expression,
        returnByValue: true,
        ...(o.awaitPromise ? { awaitPromise: true } : {}),
      },
    })
  );
  console.log(i, o.step || '', fs.statSync(out).size);
}
