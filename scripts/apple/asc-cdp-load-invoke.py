#!/usr/bin/env python3
"""Print cdp-invoke.json for current queue pointer (stdout)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"


def main():
    subprocess.check_call([sys.executable, str(RUNNER), "invoke-path"], cwd=ROOT)
    inv = json.loads((ROOT / ".asc-cdp-run/cdp-invoke.json").read_text())
    ptr = int((ROOT / ".asc-cdp-run/cdp-queue-pointer.txt").read_text().strip())
    q = json.loads((ROOT / f".asc-cdp-run/cdp-queue/{ptr:05d}.json").read_text())
    sys.stdout.write(json.dumps({k: inv[k] for k in ("viewId", "method", "params")}))
    sys.stderr.write(
        json.dumps(
            {
                "ptr": ptr,
                "batchIndex": q["batchIndex"],
                "part": q.get("part", 0),
                "awaitPromise": inv["params"].get("awaitPromise", False),
            }
        )
        + "\n"
    )


if __name__ == "__main__":
    main()
