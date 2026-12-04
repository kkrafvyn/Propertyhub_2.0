#!/usr/bin/env node
/**
 * Rebuild .asc-cdp-batches + CDP queue from apple-store-assets/workspace/upload-ready
 * (correct order: 01…06 screenshots, then app preview).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UPLOAD = path.resolve(ROOT, "../apple-store-assets/workspace/upload-ready");
const BATCH_DIR = path.join(ROOT, ".asc-cdp-batches");
const CACHE_JSONL = path.join(ROOT, ".asc-cdp-cache/iphone.jsonl");
const CHUNK_B64 = 2800;

const FILES = [
  ...["01-brag-t1-5.jpg", "02-brag-t4-5.jpg", "03-brag-t7-5.jpg", "04-brag-t10-5.jpg", "05-brag-t13-5.jpg", "06-brag-t16.jpg"].map(
    (n) => ({ file: path.join(UPLOAD, "iphone-67-screenshots", n), mime: "image/jpeg", name: n }),
  ),
  {
    file: path.join(UPLOAD, "iphone-preview/app-preview-886x1920.mp4"),
    mime: "video/mp4",
    name: "app-preview-886x1920.mp4",
  },
];

function uploadExpr(name, mime) {
  return `(async () => {
      const bin = window.__ascB64;
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const b = new Blob([arr], { type: ${JSON.stringify(mime)} });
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
    })()`;
}

function chunkExpr(parts, reset) {
  const body = parts.map((p) => `window.__ascB64+=atob(${JSON.stringify(p)});`).join("");
  const init = reset ? 'window.__ascB64="";' : "";
  return `(function(){ ${init}${body} return window.__ascB64.length; })()`;
}

function batchesForFile(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error(`Missing ${filePath}`);
    process.exit(1);
  }
  const b64 = fs.readFileSync(filePath).toString("base64");
  const parts = [];
  for (let i = 0; i < b64.length; i += CHUNK_B64) parts.push(b64.slice(i, i + CHUNK_B64));
  const batches = [];
  for (let i = 0; i < parts.length; i++) {
    batches.push({ chunk: chunkExpr([parts[i]], i === 0) });
  }
  return batches;
}

function main() {
  for (const f of FILES) {
    if (!fs.existsSync(f.file)) {
      console.error("Run asc-verify-workspace-iphone-media.mjs first; missing", f.file);
      process.exit(1);
    }
  }

  fs.mkdirSync(BATCH_DIR, { recursive: true });
  for (const f of fs.readdirSync(BATCH_DIR)) {
    if (f.startsWith("batch-")) fs.unlinkSync(path.join(BATCH_DIR, f));
  }

  const jsonlLines = [];
  let batchIndex = 0;

  for (const spec of FILES) {
    const chunkBatches = batchesForFile(spec.file);
    for (const { chunk } of chunkBatches) {
      const pad = String(batchIndex).padStart(3, "0");
      fs.writeFileSync(path.join(BATCH_DIR, `batch-${pad}.txt`), chunk);
      jsonlLines.push(JSON.stringify({ step: "chunk", batchIndex, expression: chunk }));
      batchIndex += 1;
    }
    const pad = String(batchIndex).padStart(3, "0");
    const up = uploadExpr(spec.name, spec.mime);
    fs.writeFileSync(path.join(BATCH_DIR, `batch-${pad}.txt`), up);
    fs.writeFileSync(path.join(BATCH_DIR, `batch-${pad}.meta.json`), "{}");
    jsonlLines.push(JSON.stringify({ step: "upload", batchIndex, expression: up, awaitPromise: true }));
    batchIndex += 1;
  }

  fs.mkdirSync(path.dirname(CACHE_JSONL), { recursive: true });
  fs.writeFileSync(CACHE_JSONL, jsonlLines.join("\n") + "\n");

  execFileSync("python3", [path.join(ROOT, "scripts/apple/asc-cdp-mcp-runner.py"), "build", "0"], {
    cwd: ROOT,
    stdio: "inherit",
  });

  fs.writeFileSync(
    path.join(ROOT, ".asc-cdp-run/PAUSE_DRAIN"),
    "Clear invalid ASC assets and re-upload from rebuilt queue (verified upload-ready).\n",
  );

  console.log(JSON.stringify({ batches: batchIndex, files: FILES.map((f) => f.name) }));
}

main();
