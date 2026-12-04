#!/usr/bin/env python3
"""Write browser_cdp JSON body to ORCH_RESULT (and next_cdp_result) from stdin."""
import json
import sys
from pathlib import Path

raw = sys.stdin.read()
Path("/tmp/ORCH_RESULT.json").write_text(raw)
Path("/tmp/next_cdp_result.json").write_text(raw)
print("ok", len(raw))
