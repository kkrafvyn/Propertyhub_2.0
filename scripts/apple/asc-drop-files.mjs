#!/usr/bin/env node
/**
 * Inject App Store Connect media via synthetic drag/drop in a Playwright page.
 * Usage: node scripts/apple/asc-drop-files.mjs <asc-media-manager-url> <file-or-dir> [...]
 * Requires an already-authenticated browser: set ASC_BROWSER_USER_DATA to a Chrome profile dir,
 * or pass ASC_CONNECT_CDP=http://127.0.0.1:9222 to attach to an open Chrome with remote debugging.
 */
import fs from "fs";
import path from "path";
import { chromium } from "@playwright/test";

function collectFiles(args) {
  const files = [];
  for (const arg of args) {
    const st = fs.statSync(arg);
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(arg).sort()) {
        const p = path.join(arg, name);
        if (/\.(jpe?g|png|mp4|mov|m4v)$/i.test(name) && fs.statSync(p).isFile()) files.push(p);
      }
    } else if (st.isFile()) files.push(arg);
  }
  return files;
}

async function dropOnAsc(page, filePaths) {
  await page.waitForFunction(() => document.body.innerText.includes("Drag and drop to add an asset"), {
    timeout: 120_000,
  });
  const buffers = filePaths.map((p) => ({
    name: path.basename(p),
    mime: p.toLowerCase().endsWith(".mp4") ? "video/mp4" : "image/jpeg",
    b64: fs.readFileSync(p).toString("base64"),
  }));
  const result = await page.evaluate(async (items) => {
    const files = items.map(({ name, mime, b64 }) => {
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new File([u8], name, { type: mime });
    });
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    const el =
      document.querySelector(".byFAPC") ||
      [...document.querySelectorAll("div")].find((e) => e.textContent?.trim() === "Drag and drop to add an asset.");
    if (!el) return { ok: false, reason: "drop zone not found" };
    for (const type of ["dragenter", "dragover", "drop"]) {
      el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    }
    await new Promise((r) => setTimeout(r, 10_000));
    const text = document.body.innerText;
    const prev = text.match(/(\d+) of (\d+) App Previews/);
    const shots = text.match(/(\d+) of (\d+) App Screenshots/);
    return {
      ok: true,
      previews: prev ? `${prev[1]}/${prev[2]}` : null,
      screenshots: shots ? `${shots[1]}/${shots[2]}` : null,
    };
  }, buffers);
  return result;
}

const url = process.argv[2];
const inputs = process.argv.slice(3);
if (!url || inputs.length === 0) {
  console.error("Usage: node asc-drop-files.mjs <url> <files-or-dirs...>");
  process.exit(1);
}
const filePaths = collectFiles(inputs);
const cdp = process.env.ASC_CONNECT_CDP;
const userData = process.env.ASC_BROWSER_USER_DATA;

let context;
if (cdp) {
  const browser = await chromium.connectOverCDP(cdp);
  context = browser.contexts()[0];
} else {
  context = await chromium.launchPersistentContext(
    userData || path.join(process.env.HOME, ".asc-playwright-profile"),
    { channel: "chrome", headless: false, viewport: { width: 1920, height: 1080 } },
  );
}
const page = context.pages()[0] || (await context.newPage());
await page.goto(url, { waitUntil: "domcontentloaded" });

console.log("Dropping", filePaths.length, "file(s)…");
console.log(await dropOnAsc(page, filePaths));
if (!cdp) await context.close();
