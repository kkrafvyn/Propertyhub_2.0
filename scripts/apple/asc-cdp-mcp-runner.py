#!/usr/bin/env python3
"""
Build CDP invoke queue from progress through batch 224.
Agent runs browser_cdp for each queue file, then: python3 asc-cdp-mcp-runner.py mark-done
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BATCH_DIR = ROOT / ".asc-cdp-batches"
RUN_DIR = ROOT / ".asc-cdp-run"
QUEUE = RUN_DIR / "cdp-queue"
PROGRESS = RUN_DIR / "progress.txt"
POINTER = RUN_DIR / "cdp-queue-pointer.txt"
def batch_total():
    if not BATCH_DIR.exists():
        return 0
    indices = []
    for p in BATCH_DIR.glob("batch-*.txt"):
        try:
            indices.append(int(p.stem.split("-")[1]))
        except ValueError:
            continue
    return max(indices) + 1 if indices else 0


def read_progress():
    if not PROGRESS.exists():
        return 0
    return int(PROGRESS.read_text().strip() or "0")


def write_progress(n):
    RUN_DIR.mkdir(parents=True, exist_ok=True)
    PROGRESS.write_text(str(n))


def split_twin_atob(expr):
    m = re.search(
        r'window\.__ascB64\+=atob\("([^"]+)"\);\s*window\.__ascB64\+=atob\("([^"]+)"\)',
        expr,
    )
    if not m:
        return None
    a, b = m.group(1), m.group(2)
    return [
        f'(function(){{ window.__ascB64+=atob({json.dumps(a)}); return window.__ascB64.length; }})()',
        f'(function(){{ window.__ascB64+=atob({json.dumps(b)}); return window.__ascB64.length; }})()',
    ]


def build_queue(from_index=None):
    start = read_progress() if from_index is None else from_index
    QUEUE.mkdir(parents=True, exist_ok=True)
    for old in QUEUE.glob("*.json"):
        old.unlink()
    POINTER.write_text("0")
    seq = 0
    total = batch_total()
    for index in range(start, total):
        pad = f"{index:03d}"
        expr = (BATCH_DIR / f"batch-{pad}.txt").read_text()
        meta = (BATCH_DIR / f"batch-{pad}.meta.json").exists()
        parts = [expr.strip()]
        if not meta and len(expr) > 5000:
            split = split_twin_atob(expr)
            if split:
                parts = split
        for pi, expression in enumerate(parts):
            params = {"expression": expression, "returnByValue": True}
            if meta and pi == len(parts) - 1:
                params["awaitPromise"] = True
            payload = {
                "seq": seq,
                "batchIndex": index,
                "part": pi,
                "viewId": "bba7e1",
                "method": "Runtime.evaluate",
                "params": params,
            }
            (QUEUE / f"{seq:05d}.json").write_text(json.dumps(payload))
            seq += 1
    print(json.dumps({"start": start, "steps": seq, "queue": str(QUEUE)}))


def current():
    ptr = int(POINTER.read_text().strip() or "0") if POINTER.exists() else 0
    path = QUEUE / f"{ptr:05d}.json"
    if not path.exists():
        print(json.dumps({"done": True, "progress": read_progress()}))
        return
    data = json.loads(path.read_text())
    print(json.dumps({"done": False, "ptr": ptr, "file": str(path), "batchIndex": data["batchIndex"], "part": data["part"], "awaitPromise": data["params"].get("awaitPromise", False)}))


def mark_done():
    ptr = int(POINTER.read_text().strip() or "0")
    path = QUEUE / f"{ptr:05d}.json"
    if not path.exists():
        sys.exit(1)
    data = json.loads(path.read_text())
    next_ptr = ptr + 1
    next_path = QUEUE / f"{next_ptr:05d}.json"
    POINTER.write_text(str(next_ptr))
    if not next_path.exists():
        write_progress(data["batchIndex"] + 1)
    else:
        next_data = json.loads(next_path.read_text())
        if next_data["batchIndex"] != data["batchIndex"]:
            write_progress(data["batchIndex"] + 1)
    print(json.dumps({"advancedPtr": next_ptr, "progress": read_progress(), "completedBatch": data["batchIndex"], "part": data["part"]}))


def fix_upload_expression(expr: str) -> str:
    """Avoid fetch(data:...) which fails for large JPEG payloads on ASC."""
    if "fetch('data:" not in expr and 'fetch("data:' not in expr:
        return expr
    m = re.search(r'new File\(\[b\],\s*"([^"]+)"', expr)
    name = m.group(1) if m else "upload.jpg"
    mime = "image/jpeg"
    if name.lower().endswith(".mp4"):
        mime = "video/mp4"
    return f"""(async () => {{
      const bin = window.__ascB64;
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const b = new Blob([arr], {{ type: {json.dumps(mime)} }});
      const file = new File([b], {json.dumps(name)}, {{ type: {json.dumps(mime)} }});
      const input = document.querySelector('input[type=file]');
      if (!input) return {{ ok: false, file: {json.dumps(name)} }};
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', {{ bubbles: true }}));
      await new Promise(x => setTimeout(x, 7000));
      return {{
        ok: true,
        file: {json.dumps(name)},
        prev: document.body.innerText.match(/(\\d+) of (\\d+) App Previews/)?.[0],
        shots: document.body.innerText.match(/(\\d+) of (\\d+) App Screenshots/)?.[0],
      }};
    }})()"""


def resolve_view_id(fallback: str) -> str:
    import os

    env = os.environ.get("ASC_BROWSER_VIEW_ID", "").strip()
    if env:
        return env
    vid_file = RUN_DIR / "browser-view-id.txt"
    if vid_file.exists():
        return vid_file.read_text().strip() or fallback
    return fallback


def invoke_path():
    ptr = int(POINTER.read_text().strip() or "0")
    path = QUEUE / f"{ptr:05d}.json"
    if not path.exists():
        sys.exit(1)
    payload = json.loads(path.read_text())
    params = dict(payload["params"])
    params["expression"] = fix_upload_expression(params["expression"])
    view_id = resolve_view_id(payload["viewId"])
    out = RUN_DIR / "cdp-invoke.json"
    out.write_text(
        json.dumps({"viewId": view_id, "method": payload["method"], "params": params})
    )
    print(str(out))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "build"
    if cmd == "build":
        build_queue(int(sys.argv[2]) if len(sys.argv) > 2 else None)
    elif cmd == "current":
        current()
    elif cmd == "mark-done":
        mark_done()
    elif cmd == "invoke-path":
        invoke_path()
    else:
        print("commands: build [from] | current | mark-done | invoke-path", file=sys.stderr)
        sys.exit(1)
