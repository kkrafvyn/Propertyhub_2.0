#!/usr/bin/env node
/** Write CDP step JSON files for App Review reply video attach (chunked b64 + final input assign). */
import fs from "fs";
import path from "path";

const video = process.argv[2];
const outDir = process.argv[3] || path.join(process.cwd(), ".tmp/asc-review-video-cdp");
const chunkSize = Number(process.argv[4] || 48000);
if (!video || !fs.existsSync(video)) {
  console.error("Usage: node asc-cdp-review-video-plan.mjs <mp4> [outDir]");
  process.exit(1);
}

const name = path.basename(video);
const b64 = fs.readFileSync(video).toString("base64");
fs.mkdirSync(outDir, { recursive: true });

const steps = [];
let i = 0;
for (let p = 0; p < b64.length; p += chunkSize) {
  const chunk = b64.slice(p, p + chunkSize);
  const expr = `(function(){ window.__reviewB64=(window.__reviewB64||"")+${JSON.stringify(chunk)}; return window.__reviewB64.length; })()`;
  const file = path.join(outDir, `step-${String(i).padStart(3, "0")}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify({
      method: "Runtime.evaluate",
      params: { expression: expr, returnByValue: true },
    }),
  );
  steps.push(file);
  i++;
}

const attachExpr = `(async () => {
  const b64 = window.__reviewB64;
  if (!b64) return { ok: false, reason: "missing b64" };
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
  const file = new File([u8], ${JSON.stringify(name)}, { type: "video/mp4" });
  const input = document.querySelector('input[type=file]');
  if (!input) return { ok: false, reason: "no file input" };
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 3000));
  const t = document.body.innerText;
  return {
    ok: true,
    name: ${JSON.stringify(name)},
    hasName: t.includes(${JSON.stringify(name.replace(".mp4", ""))}) || t.includes("app-review"),
    snippet: t.slice(0, 800),
  };
})()`;

const attachFile = path.join(outDir, `step-${String(i).padStart(3, "0")}-attach.json`);
fs.writeFileSync(
  attachFile,
  JSON.stringify({
    method: "Runtime.evaluate",
    params: { expression: attachExpr, returnByValue: true, awaitPromise: true, userGesture: true },
  }),
);
steps.push(attachFile);

fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify({ video, name, steps, chunks: i }, null, 2));
console.log(JSON.stringify({ outDir, steps: steps.length, chunks: i }));
