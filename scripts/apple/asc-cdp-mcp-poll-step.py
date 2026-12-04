#!/usr/bin/env python3
"""Wait for AGENT_STEP.json; write last-call.json; print meta JSON."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
STEP = ROOT / "AGENT_STEP.json"
DONE = ROOT / "AGENT_DRAIN_DONE"
LAST = ROOT / "last-call.json"


def main():
    timeout = float(sys.argv[1]) if len(sys.argv) > 1 else 30.0
    t0 = time.time()
    while time.time() - t0 < timeout:
        if DONE.exists():
            print(json.dumps({"done": True}))
            return 0
        if STEP.exists():
            d = json.loads(STEP.read_text())
            LAST.write_text(json.dumps(d["call"]))
            m = d["meta"]
            print(
                json.dumps(
                    {
                        "ready": True,
                        "ptr": m["ptr"],
                        "steps": m["steps"],
                        "awaitPromise": m.get("awaitPromise", False),
                        "exprLen": len(d["call"]["params"]["expression"]),
                    }
                )
            )
            return 0
        time.sleep(0.05)
    print(json.dumps({"ready": False}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
