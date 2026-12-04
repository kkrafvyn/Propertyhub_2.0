#!/usr/bin/env python3
"""Write CDP result and clear need flag."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NEED = ROOT / ".asc-cdp-run/one-file/bridge-need.json"
RESULT = ROOT / ".asc-cdp-run/one-file/bridge-result.json"

data = json.loads(sys.stdin.read()) if not sys.argv[1:] else json.loads(sys.argv[1])
RESULT.write_text(json.dumps(data))
if NEED.exists():
    NEED.unlink()
print(json.dumps({"ok": True}))
