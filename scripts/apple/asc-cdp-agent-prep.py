#!/usr/bin/env python3
"""Wait for AGENT_STEP or AGENT_DRAIN_DONE; write _mcp_args.json from call."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
STEP = ROOT / "AGENT_STEP.json"
DONE = ROOT / "AGENT_DRAIN_DONE"
OUT = ROOT / "_mcp_args.json"


def main():
    t0 = time.time()
    while True:
        if DONE.exists():
            print(json.dumps({"status": "done"}))
            return 0
        if STEP.exists():
            data = json.loads(STEP.read_text())
            call = data["call"]
            OUT.write_text(json.dumps(call))
            print(json.dumps({"status": "step", "meta": data.get("meta", {})}))
            return 0
        if time.time() - t0 > 900:
            print(json.dumps({"status": "timeout"}))
            return 1
        time.sleep(0.5)


if __name__ == "__main__":
    raise SystemExit(main())
