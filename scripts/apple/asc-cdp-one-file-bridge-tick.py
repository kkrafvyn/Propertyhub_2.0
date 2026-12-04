#!/usr/bin/env python3
"""If bridge-need.json exists, print meta; else print idle."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NEED = ROOT / ".asc-cdp-run/one-file/bridge-need.json"
INVOKE = ROOT / ".asc-cdp-run/one-file/current-invoke.json"

if not NEED.exists():
    print(json.dumps({"idle": True}))
else:
    meta = json.loads(NEED.read_text())
    meta["invokePath"] = str(INVOKE)
    print(json.dumps(meta))
