#!/usr/bin/env python3
"""Write browser_cdp step JSON files for ASC screenshot upload (one file per screenshot + final drop)."""
import base64
import json
import os
import sys

DIR = sys.argv[1] if len(sys.argv) > 1 else ""
OUT = sys.argv[2] if len(sys.argv) > 2 else ""
if not DIR or not OUT:
    print("Usage: asc-cdp-write-steps.py <screenshot-dir> <out-dir>", file=sys.stderr)
    sys.exit(1)

os.makedirs(OUT, exist_ok=True)

STORE_FN = """function(item) {
  window.__ascStore = window.__ascStore || {};
  window.__ascStore[item.name] = { mime: item.mime, b64: item.b64 };
  return { stored: item.name, keys: Object.keys(window.__ascStore) };
}"""

DROP_FN = """async function(meta) {
  const store = window.__ascStore || {};
  const names = meta.names;
  const files = names.map((name) => {
    const row = store[name];
    if (!row) return null;
    const bin = atob(row.b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], name, { type: row.mime });
  }).filter(Boolean);
  if (!files.length) return { ok: false, reason: "no files in store", names };
  const dt = new DataTransfer();
  files.forEach((f) => dt.items.add(f));
  const el =
    document.querySelector(".byFAPC") ||
    [...document.querySelectorAll("div")].find((e) => e.textContent?.trim() === "Drag and drop to add an asset.");
  if (!el) return { ok: false, reason: "drop zone not found" };
  for (const type of ["dragenter", "dragover", "drop"]) {
    el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }
  await new Promise((r) => setTimeout(r, 12000));
  const text = document.body.innerText;
  const shots = text.match(/(\\d+) of (\\d+) App Screenshots/);
  return {
    ok: true,
    fileCount: files.length,
    screenshots: shots ? `${shots[1]}/${shots[2]}` : null,
  };
}"""

names = []
step = 0
for name in sorted(os.listdir(DIR)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png")):
        continue
    path = os.path.join(DIR, name)
    mime = "image/png" if name.lower().endswith(".png") else "image/jpeg"
    b64 = base64.b64encode(open(path, "rb").read()).decode()
    names.append(name)
    step += 1
    payload = {
        "method": "Runtime.callFunctionOn",
        "params": {
            "functionDeclaration": STORE_FN,
            "arguments": [{"value": {"name": name, "mime": mime, "b64": b64}}],
            "returnByValue": True,
            "awaitPromise": False,
            "userGesture": True,
        },
    }
    out_path = os.path.join(OUT, f"step-{step:02d}-store-{name}.json")
    with open(out_path, "w") as f:
        json.dump(payload, f)
    print(out_path, os.path.getsize(out_path))

step += 1
drop_path = os.path.join(OUT, f"step-{step:02d}-drop-all.json")
with open(drop_path, "w") as f:
    json.dump(
        {
            "method": "Runtime.callFunctionOn",
            "params": {
                "functionDeclaration": DROP_FN,
                "arguments": [{"value": {"names": names}}],
                "returnByValue": True,
                "awaitPromise": True,
                "userGesture": True,
            },
        },
        f,
    )
print(drop_path, os.path.getsize(drop_path))
