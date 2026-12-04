#!/usr/bin/env python3
"""Prepare one merged CDP step; print meta JSON (agent runs browser_cdp then mark-many/mark-done)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
BATCH = ROOT / "scripts/apple/asc-cdp-mcp-batch-invoke.py"
INVOKE = ROOT / ".asc-cdp-run/cdp-invoke.json"


def main():
    cur = json.loads(subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True))
    if cur.get("done"):
        print(json.dumps({"done": True, "progress": cur.get("progress")}))
        return 0
    meta = json.loads(subprocess.check_output([sys.executable, str(BATCH)], cwd=ROOT, text=True))
    inv = json.loads(INVOKE.read_text())
    print(
        json.dumps(
            {
                "done": False,
                "steps": meta["steps"],
                "ptr": meta["ptr"],
                "awaitPromise": inv["params"].get("awaitPromise", False),
                "invokePath": str(INVOKE),
                "exprLen": len(inv["params"]["expression"]),
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
