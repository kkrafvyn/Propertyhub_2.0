#!/usr/bin/env node
/** Emit chunk plan for in-app browser CDP uploads (stdout JSON). */
import fs from "fs";
import path from "path";

const dir = process.argv[2];
const chunkSize = Number(process.argv[3] || 48000);
if (!dir) {
  console.error("Usage: node asc-cdp-chunk-plans.mjs <screenshot-dir> [chunkSize]");
  process.exit(1);
}

const files = fs
  .readdirSync(dir)
  .filter((n) => /\.(jpe?g|png)$/i.test(n))
  .sort()
  .map((n) => path.join(dir, n));

const plan = { files: [] };
for (const fp of files) {
  const name = path.basename(fp);
  const mime = /\.png$/i.test(name) ? "image/png" : "image/jpeg";
  const b64 = fs.readFileSync(fp).toString("base64");
  const chunks = [];
  for (let i = 0; i < b64.length; i += chunkSize) chunks.push(b64.slice(i, i + chunkSize));
  plan.files.push({ name, mime, chunks });
}
console.log(JSON.stringify(plan));
