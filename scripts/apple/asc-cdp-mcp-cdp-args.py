#!/usr/bin/env python3
"""Print browser_cdp arguments JSON (viewId, method, params) from cdp-invoke.json."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".asc-cdp-run/cdp-invoke.json"
payload = json.loads(path.read_text())
print(json.dumps({"viewId": payload["viewId"], "method": payload["method"], "params": payload["params"]}))
