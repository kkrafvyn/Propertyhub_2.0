#!/usr/bin/env python3
"""Load cdp-invoke.json (or path arg) and print compact JSON for browser_cdp MCP."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
default = ROOT / ".asc-cdp-run/cdp-invoke.json"
path = Path(sys.argv[1]) if len(sys.argv) > 1 else default
payload = json.loads(path.read_text())
print(json.dumps(payload, separators=(",", ":")))
