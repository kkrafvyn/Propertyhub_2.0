#!/usr/bin/env python3
"""Write CDP result to /tmp/asc-cdp-result.json from stdin (agent passes browser_cdp output)."""
import json
import sys
from pathlib import Path

RESULT = Path("/tmp/asc-cdp-result.json")
data = json.loads(sys.stdin.read())
RESULT.write_text(json.dumps(data))
print(json.dumps({"ok": True, "path": str(RESULT)}))
