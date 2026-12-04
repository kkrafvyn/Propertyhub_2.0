#!/usr/bin/env node
/**
 * Print CDP Runtime.callFunctionOn params for one ASC screenshot drop (Cursor in-app browser).
 * Usage: node asc-cdp-drop-payload.mjs <image-path>
 */
import fs from "fs";
import path from "path";

const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node asc-cdp-drop-payload.mjs <image-path>");
  process.exit(1);
}

const name = path.basename(filePath);
const mime = /\.png$/i.test(name) ? "image/png" : "image/jpeg";
const b64 = fs.readFileSync(filePath).toString("base64");

const payload = {
  method: "Runtime.callFunctionOn",
  params: {
    functionDeclaration: `async function(items) {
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
      await new Promise((r) => setTimeout(r, 8000));
      const text = document.body.innerText;
      const shots = text.match(/(\\d+) of (\\d+) App Screenshots/);
      return {
        ok: true,
        screenshots: shots ? \`\${shots[1]}/\${shots[2]}\` : null,
        snippet: text.slice(0, 500),
      };
    }`,
    arguments: [
      {
        value: [{ name, mime, b64 }],
      },
    ],
    returnByValue: true,
    awaitPromise: true,
    userGesture: true,
  },
};

process.stdout.write(JSON.stringify(payload));
