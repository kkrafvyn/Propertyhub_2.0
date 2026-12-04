#!/usr/bin/env python3
"""Write CDP result JSON to /tmp/cdp_mcp_result.json from file or stdin."""
import json
import sys
from pathlib import Path

OUT = Path("/tmp/cdp_mcp_result.json")
raw = Path(sys.argv[1]).read_text() if len(sys.argv) > 1 else sys.stdin.read()
json.loads(raw)
OUT.write_text(raw)
print(json.dumps({"ok": True, "bytes": len(raw)}))
