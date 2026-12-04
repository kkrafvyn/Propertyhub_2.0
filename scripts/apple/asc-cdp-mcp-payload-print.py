#!/usr/bin/env python3
"""Print cdp-invoke.json as compact JSON for MCP browser_cdp (no mutation)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".asc-cdp-run/cdp-invoke.json"
print(json.dumps(json.loads(path.read_text()), separators=(",", ":")))
