#!/usr/bin/env python3
"""Block until coprocessor ready; print pending-mcp.json (single line)."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
READY = ROOT / "cdp-step.ready"
DONE = ROOT / "DRAIN_DONE"
PENDING = ROOT / "pending-mcp.json"
timeout = float(sys.argv[1]) if len(sys.argv) > 1 else 120.0
t0 = time.time()
while time.time() - t0 < timeout:
    if DONE.exists():
        print(json.dumps({"done": True}))
        sys.exit(0)
    if READY.exists() and PENDING.exists():
        print(PENDING.read_text().strip())
        sys.exit(0)
    time.sleep(0.05)
print(json.dumps({"timeout": True}))
sys.exit(1)
