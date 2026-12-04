#!/usr/bin/env node
/**
 * Verify workspace iPhone 6.7" media matches store-submission-manifest before ASC upload.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UPLOAD = path.resolve(ROOT, "../apple-store-assets/workspace/upload-ready");
const MARKETING = path.join(ROOT, "marketing/apple/workspace/screenshots/iphone-6.7");
const MANIFEST = path.join(ROOT, "marketing/store-submission-manifest.json");

const EXPECTED_SHOTS = [
  "01-brag-t1-5.jpg",
  "02-brag-t4-5.jpg",
  "03-brag-t7-5.jpg",
  "04-brag-t10-5.jpg",
  "05-brag-t13-5.jpg",
  "06-brag-t16.jpg",
];
const PREVIEW = "iphone-preview/app-preview-886x1920.mp4";
const APPLE_W = 1290;
const APPLE_H = 2796;

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function jpegSize(file) {
  const out = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], {
    encoding: "utf8",
  });
  const w = /pixelWidth:\s*(\d+)/.exec(out)?.[1];
  const h = /pixelHeight:\s*(\d+)/.exec(out)?.[1];
  return { w: Number(w), h: Number(h) };
}

function main() {
  const errors = [];
  const shotDir = path.join(UPLOAD, "iphone-67-screenshots");
  if (!fs.existsSync(shotDir)) {
    errors.push(`Missing ${shotDir}`);
  }
  for (const name of EXPECTED_SHOTS) {
    const up = path.join(shotDir, name);
    const mk = path.join(MARKETING, name);
    if (!fs.existsSync(up)) errors.push(`Missing upload-ready screenshot: ${name}`);
    else {
      const { w, h } = jpegSize(up);
      if (w !== APPLE_W || h !== APPLE_H) {
        errors.push(`${name}: expected ${APPLE_W}x${APPLE_H}, got ${w}x${h}`);
      }
      if (fs.existsSync(mk) && sha256(up) !== sha256(mk)) {
        errors.push(`${name}: SHA-256 differs from marketing/apple/workspace source`);
      }
    }
  }
  const prev = path.join(UPLOAD, PREVIEW);
  if (!fs.existsSync(prev)) errors.push(`Missing preview: ${PREVIEW}`);
  else if (fs.statSync(prev).size < 100_000) {
    errors.push(`Preview suspiciously small: ${PREVIEW}`);
  }

  let manifestOk = true;
  if (fs.existsSync(MANIFEST)) {
    const m = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
    const listed = m?.variants?.workspace?.apple?.iphone67Screenshots?.map((p) => path.basename(p));
    if (listed && JSON.stringify(listed) !== JSON.stringify(EXPECTED_SHOTS)) {
      errors.push("store-submission-manifest workspace screenshot list mismatch");
      manifestOk = false;
    }
  }

  const ok = errors.length === 0;
  console.log(
    JSON.stringify(
      {
        ok,
        uploadReady: UPLOAD,
        screenshots: EXPECTED_SHOTS,
        preview: PREVIEW,
        manifestChecked: manifestOk,
        errors,
      },
      null,
      2,
    ),
  );
  process.exit(ok ? 0 : 1);
}

main();
