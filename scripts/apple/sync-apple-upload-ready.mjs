#!/usr/bin/env node
/**
 * Copy icons, previews, and screenshots into apple-store-assets/*/upload-ready
 * per App Store Connect requirements (see each upload-ready/README.md).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { exportAppPreview } from "./brag-ffmpeg.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ASSETS = path.resolve(ROOT, "../apple-store-assets");
const BRAG = path.join(ROOT, "brag-output");
const MARKETING = path.join(ROOT, "marketing/apple");

const SHOTS = [
  "01-brag-t1-5.jpg",
  "02-brag-t4-5.jpg",
  "03-brag-t7-5.jpg",
  "04-brag-t10-5.jpg",
  "05-brag-t13-5.jpg",
  "06-brag-t16.jpg",
];

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDirFiles(srcDir, destDir, names) {
  for (const name of names) {
    const src = path.join(srcDir, name);
    if (!fs.existsSync(src)) throw new Error(`Missing ${src}`);
    copyFile(src, path.join(destDir, name));
  }
}

function jpegSize(file) {
  const out = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], {
    encoding: "utf8",
  });
  const w = Number(/pixelWidth:\s*(\d+)/.exec(out)?.[1]);
  const h = Number(/pixelHeight:\s*(\d+)/.exec(out)?.[1]);
  return { w, h };
}

async function syncVariant(key, bragVideo) {
  const upload = path.join(ASSETS, key, "upload-ready");
  const listing = path.join(ASSETS, key);
  const mkt = path.join(MARKETING, key);

  const icon1024 = path.join(listing, "app-store-icon-1024.png");
  const mktIcon = path.join(mkt, "app-store-icon-1024.png");
  if (fs.existsSync(mktIcon)) copyFile(mktIcon, icon1024);
  else if (fs.existsSync(path.join(ROOT, `marketing/apple/${key}/app-store-icon-1024.png`))) {
    copyFile(path.join(ROOT, `marketing/apple/${key}/app-store-icon-1024.png`), icon1024);
  }

  const src67 = path.join(mkt, "screenshots/iphone-6.7");
  if (fs.existsSync(src67)) {
    copyDirFiles(src67, path.join(upload, "iphone-67-screenshots"), SHOTS);
  }
  const src63 = path.join(upload, "iphone-63-screenshots");
  if (!fs.existsSync(path.join(src63, SHOTS[0]))) {
    console.warn(`warn: ${key} missing required iphone-63-screenshots (1179×2556); keep existing or re-run brag export`);
  }

  const iphonePreview = path.join(upload, "iphone-preview/app-preview-886x1920.mp4");
  const bragSrc = path.join(BRAG, bragVideo);
  if (fs.existsSync(bragSrc)) {
    await exportAppPreview({
      input: bragSrc,
      output: iphonePreview,
      width: 886,
      height: 1920,
      minSeconds: 15,
      maxSeconds: 30,
    });
  }

  if (key === "workspace") {
    const macPreview = path.join(upload, "mac-preview/mac-workspace-app-preview-1920x1080.mp4");
    const wsMac = path.join(ASSETS, "workspace/preview/mac-workspace-app-preview-1920x1080.mp4");
    if (fs.existsSync(wsMac)) copyFile(wsMac, macPreview);
    const ipadPrev = path.join(upload, "ipad-preview/workspace-ipad-preview.mp4");
    if (fs.existsSync(iphonePreview)) copyFile(iphonePreview, ipadPrev);
  }

  if (key === "consumer") {
    const reviewMp4 = path.join(ASSETS, "consumer/preview/app-review-submission-recording.mp4");
    const reviewReady = path.join(upload, "app-review-submission-recording.mp4");
    if (fs.existsSync(reviewMp4)) copyFile(reviewMp4, reviewReady);
  }

  const checks = [];
  const req63 = path.join(upload, "iphone-63-screenshots", SHOTS[0]);
  if (fs.existsSync(req63)) {
    const { w, h } = jpegSize(req63);
    checks.push({ file: "iphone-63", w, h, ok: w === 1179 && h === 2556 });
  }
  if (fs.existsSync(iphonePreview)) {
    checks.push({ file: "iphone-preview", bytes: fs.statSync(iphonePreview).size });
  }
  if (fs.existsSync(icon1024)) {
    const { w, h } = jpegSize(icon1024);
    checks.push({ file: "icon", w, h, ok: w === 1024 && h === 1024 });
  }

  return { key, upload, checks };
}

async function main() {
  const results = [];
  results.push(await syncVariant("workspace", "brag-workspace-iphone.mp4"));
  results.push(await syncVariant("consumer", "brag-consumer-iphone.mp4"));
  console.log(JSON.stringify({ ok: true, results }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
