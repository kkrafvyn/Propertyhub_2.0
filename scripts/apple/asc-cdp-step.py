#!/usr/bin/env python3
"""Emit CDP step(s) for current progress index (mirrors asc-inbrowser-progress.mjs prepare)."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BATCH_DIR = ROOT / ".asc-cdp-batches"
RUN_DIR = ROOT / ".asc-cdp-run"
PROGRESS = RUN_DIR / "progress.txt"
TOTAL = 225


def read_progress():
    if not PROGRESS.exists():
        return 0
    return int(PROGRESS.read_text().strip() or "0")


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


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "next"
    if cmd == "status":
        p = read_progress()
        print(json.dumps({"progress": p, "total": TOTAL, "next": p if p < TOTAL else None, "done": p >= TOTAL}))
        return
    if cmd == "advance":
        p = read_progress()
        if p >= TOTAL:
            sys.exit(1)
        RUN_DIR.mkdir(parents=True, exist_ok=True)
        PROGRESS.write_text(str(p + 1))
        print(json.dumps({"progress": p + 1}))
        return
    if cmd == "next":
        index = read_progress()
        if index >= TOTAL:
            print(json.dumps({"done": True}))
            return
        pad = f"{index:03d}"
        expr_path = BATCH_DIR / f"batch-{pad}.txt"
        expr = expr_path.read_text()
        meta = (BATCH_DIR / f"batch-{pad}.meta.json").exists()
        splits = split_twin_atob(expr) if len(expr) > 5000 else None
        parts = splits if splits else [expr.strip()]
        out = {
            "index": index,
            "awaitPromise": meta,
            "parts": parts,
            "len": len(expr),
        }
        RUN_DIR.mkdir(parents=True, exist_ok=True)
        (RUN_DIR / "cdp-next.json").write_text(json.dumps(out))
        print(json.dumps({"index": index, "parts": len(parts), "awaitPromise": meta, "len": len(expr)}))
        return
    if cmd == "expr":
        part = int(sys.argv[2]) if len(sys.argv) > 2 else 0
        data = json.loads((RUN_DIR / "cdp-next.json").read_text())
        sys.stdout.write(data["parts"][part])
        return
    if cmd == "meta":
        data = json.loads((RUN_DIR / "cdp-next.json").read_text())
        print(json.dumps({"index": data["index"], "awaitPromise": data["awaitPromise"], "parts": len(data["parts"])}))
        return
    if cmd == "invoke":
        part = int(sys.argv[2]) if len(sys.argv) > 2 else 0
        data = json.loads((RUN_DIR / "cdp-next.json").read_text())
        expression = data["parts"][part]
        params = {"expression": expression, "returnByValue": True}
        if data["awaitPromise"] and part == len(data["parts"]) - 1:
            params["awaitPromise"] = True
        payload = {
            "viewId": "bba7e1",
            "method": "Runtime.evaluate",
            "params": params,
        }
        out = RUN_DIR / "cdp-invoke.json"
        out.write_text(json.dumps(payload))
        print(json.dumps({"written": str(out), "part": part, "exprLen": len(expression), "awaitPromise": params.get("awaitPromise", False)}))
        return
    print("unknown cmd", cmd, file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
