#!/usr/bin/env python3
"""Merge consecutive chunk-only queue steps into one cdp-invoke.json (size-capped)."""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QUEUE = ROOT / ".asc-cdp-run/cdp-queue"
POINTER = ROOT / ".asc-cdp-run/cdp-queue-pointer.txt"
OUT = ROOT / ".asc-cdp-run/cdp-invoke.json"
MAX_EXPR = 8200
MAX_STEPS = 8

ATOB = re.compile(r'window\.__ascB64\+=atob\("([^"]+)"\)')


def chunk_atob(expr: str):
    if expr.strip().startswith("(async"):
        return None
    parts = ATOB.findall(expr)
    if not parts:
        return None
    return parts


def main():
    cap = int(sys.argv[1]) if len(sys.argv) > 1 else MAX_STEPS
    ptr = int(POINTER.read_text().strip() or "0")
    merged = []
    steps = 0
    while steps < cap:
        path = QUEUE / f"{ptr + steps:05d}.json"
        if not path.exists():
            break
        data = json.loads(path.read_text())
        if data["params"].get("awaitPromise"):
            break
        chunks = chunk_atob(data["params"]["expression"])
        if chunks is None:
            break
        merged.extend(chunks)
        steps += 1
        trial = "(function(){ " + "".join(f'window.__ascB64+=atob({json.dumps(c)});' for c in merged) + " return window.__ascB64.length; })()"
        if len(trial) > MAX_EXPR and steps > 1:
            merged = merged[: -len(chunks)]
            steps -= 1
            break

    if steps == 0:
        # fall back to single step via invoke-path
        import subprocess

        runner = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
        subprocess.check_call(
            [sys.executable, str(runner), "invoke-path"],
            cwd=ROOT,
            stdout=subprocess.DEVNULL,
        )
        print(json.dumps({"steps": 1, "merged": False, "ptr": ptr}))
        return

    expr = "(function(){ " + "".join(f'window.__ascB64+=atob({json.dumps(c)});' for c in merged) + " return window.__ascB64.length; })()"
    payload = {
        "viewId": "bba7e1",
        "method": "Runtime.evaluate",
        "params": {"expression": expr, "returnByValue": True},
    }
    OUT.write_text(json.dumps(payload))
    print(json.dumps({"steps": steps, "merged": True, "ptr": ptr, "exprLen": len(expr)}))


if __name__ == "__main__":
    main()
