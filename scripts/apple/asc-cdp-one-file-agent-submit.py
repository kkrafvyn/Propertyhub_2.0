#!/usr/bin/env python3
"""Write browser_cdp output to AGENT_RESULT.json from stdin."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESULT = ROOT / ".asc-cdp-run/one-file/AGENT_RESULT.json"
RESULT.write_text(sys.stdin.read())
print(json.dumps({"ok": True, "path": str(RESULT)}))
