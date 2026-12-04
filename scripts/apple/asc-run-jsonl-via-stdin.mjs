#!/usr/bin/env node
/**
 * Reads JSONL lines from stdin; for each line prints a marker then the expression length.
 * Used with external CDP driver — not standalone.
 */
import readline from 'readline';
const rl = readline.createInterface({ input: process.stdin });
let i = 0;
for await (const line of rl) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  i++;
  process.stdout.write(`STEP ${i} ${o.step || ''} len=${o.expression.length} await=${!!o.awaitPromise}\n`);
}
