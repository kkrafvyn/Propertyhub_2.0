#!/usr/bin/env python3
"""Write last-cdp-result.json and touch cdp-step.done for coprocessor."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
data = json.loads(sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read())
if data.get("success") is False or data.get("error"):
    sys.exit(f"refusing to signal done: {data.get('error', data)}")
if "result" not in data and "value" not in data.get("result", {}):
    # CDP wrapper may be top-level {result:{...}} from browser_cdp
    if "result" not in data:
        sys.exit("refusing to signal done: missing CDP result")
(ROOT / "last-cdp-result.json").write_text(json.dumps(data))
(ROOT / "cdp-step.done").touch()
