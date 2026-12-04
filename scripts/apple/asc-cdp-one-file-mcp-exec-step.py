#!/usr/bin/env python3
"""Print browser_cdp args JSON from /tmp/cdp_mcp_invoke.json (single line)."""
import json
import sys
from pathlib import Path

path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/cdp_mcp_invoke.json")
sys.stdout.write(path.read_text())
