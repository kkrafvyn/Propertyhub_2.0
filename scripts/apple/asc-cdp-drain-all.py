#!/usr/bin/env python3
"""
Drain ASC CDP queue by writing step payloads to .asc-cdp-run/drain-steps/
Agent (or automation) calls browser_cdp per step file, then mark-done.
This script only prepares sequential step JSON files from current pointer to end.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
QUEUE = ROOT / ".asc-cdp-run/cdp-queue"
POINTER = ROOT / ".asc-cdp-run/cdp-queue-pointer.txt"
OUT = ROOT / ".asc-cdp-run/drain-steps"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    ptr = int(POINTER.read_text().strip() or "0")
    n = 0
    while True:
        path = QUEUE / f"{ptr:05d}.json"
        if not path.exists():
            break
        data = json.loads(path.read_text())
        payload = {k: data[k] for k in ("viewId", "method", "params")}
        (OUT / f"step-{ptr:05d}.json").write_text(json.dumps(payload))
        ptr += 1
        n += 1
    print(json.dumps({"prepared": n, "fromPtr": int(POINTER.read_text().strip() or "0"), "out": str(OUT)}))


if __name__ == "__main__":
    main()
