#!/usr/bin/env python3
"""Print current MCP queue step metadata + full cdp-invoke.json on stdout."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
INVOKE = ROOT / ".asc-cdp-run/cdp-invoke.json"


def main():
    st = json.loads(subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True))
    if st.get("done"):
        print(json.dumps({"done": True}))
        return 0
    subprocess.check_call(
        [sys.executable, str(RUNNER), "invoke-path"],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
    )
    inv = json.loads(INVOKE.read_text())
    print(
        json.dumps(
            {
                "done": False,
                "ptr": st["ptr"],
                "batchIndex": st["batchIndex"],
                "awaitPromise": inv["params"].get("awaitPromise", False),
                "cdp": inv,
            },
            separators=(",", ":"),
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
