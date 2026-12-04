#!/usr/bin/env python3
"""Prepare each CDP step to AGENT_STEP.json; wait for AGENT_RESULT.json; mark complete."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUN_DIR = ROOT / ".asc-cdp-run"
STEP = RUN_DIR / "AGENT_STEP.json"
RESULT = RUN_DIR / "AGENT_RESULT.json"
DONE = RUN_DIR / "AGENT_DRAIN_DONE"
DRAIN_ONCE = ROOT / "scripts/apple/asc-cdp-mcp-drain-once.py"
COMPLETE = ROOT / "scripts/apple/asc-cdp-mcp-complete-step.py"


def main():
    for p in (STEP, RESULT, DONE):
        p.unlink(missing_ok=True)
    while True:
        meta = json.loads(subprocess.check_output([sys.executable, str(DRAIN_ONCE)], cwd=ROOT, text=True))
        if meta.get("done"):
            DONE.write_text(json.dumps(meta))
            print(json.dumps({"done": True, **meta}), flush=True)
            return 0
        inv = json.loads((RUN_DIR / "cdp-invoke.json").read_text())
        STEP.write_text(json.dumps({"meta": meta, "call": inv}))
        print(json.dumps({"needAgentCdp": True, **meta}), flush=True)
        t0 = time.time()
        while not RESULT.exists():
            if time.time() - t0 > 900:
                sys.exit("timeout waiting for AGENT_RESULT.json")
            time.sleep(0.05)
        result = RESULT.read_text()
        RESULT.unlink()
        STEP.unlink(missing_ok=True)
        subprocess.run(
            [sys.executable, str(COMPLETE), str(meta["steps"])],
            input=result,
            text=True,
            cwd=ROOT,
            check=True,
        )


if __name__ == "__main__":
    raise SystemExit(main())
