#!/usr/bin/env python3
"""Print one CDP payload line when /tmp/asc-cdp-need exists (for agent loop)."""
import json
import sys
import time
from pathlib import Path

NEED = Path("/tmp/asc-cdp-need")
CALL = Path("/tmp/asc-cdp-call.json")
RESULT = Path("/tmp/asc-cdp-result.json")
DONE = Path("/tmp/asc-cdp-bridge-done")


def main():
    timeout = float(sys.argv[1]) if len(sys.argv) > 1 else 30.0
    t0 = time.time()
    while time.time() - t0 < timeout:
        if DONE.exists():
            print(json.dumps({"done": True}))
            return 0
        if NEED.exists():
            txt = NEED.read_text().strip()
            if txt == "DONE":
                print(json.dumps({"done": True}))
                return 0
            call = json.loads(CALL.read_text())
            meta = json.loads(txt) if txt.startswith("{") else {}
            print(
                json.dumps(
                    {
                        "ready": True,
                        "meta": meta,
                        "call": call,
                    }
                )
            )
            return 0
        time.sleep(0.05)
    print(json.dumps({"ready": False, "timeout": True}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
