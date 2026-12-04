#!/usr/bin/env python3
"""Write agent browser_cdp body to .asc-cdp-run/agent-cdp-result.json."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
OUT = ROOT / "agent-cdp-result.json"
raw = Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else sys.stdin.read()
json.loads(raw)
OUT.write_text(raw)
print(json.dumps({"ok": True}))
