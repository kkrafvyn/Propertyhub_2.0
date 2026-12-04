#!/usr/bin/env python3
"""Write last-cdp-result.json from stdin and touch cdp-step.done for coprocessor."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
RESULT = ROOT / "last-cdp-result.json"
DONE = ROOT / "cdp-step.done"
raw = sys.stdin.read()
json.loads(raw)
RESULT.write_text(raw)
DONE.write_text("1")
print(json.dumps({"ok": True, "ptr_meta": ROOT.joinpath("pending-meta.json").exists()}))
