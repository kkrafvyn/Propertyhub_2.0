#!/usr/bin/env python3
"""Emit browser_cdp payload for one-file manifest step (viewId 09a3ac)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
FILE_I = int(sys.argv[2]) if len(sys.argv) > 2 else 0
STEP_I = int(sys.argv[3]) if len(sys.argv) > 3 else 0

entry = json.loads(MANIFEST.read_text())[FILE_I]
paths = entry["files"] + [entry["upload"]]
path = Path(paths[STEP_I])
data = json.loads(path.read_text())
out = {"viewId": VIEW, "method": data["method"], "params": data["params"]}
sys.stdout.write(json.dumps(out, separators=(",", ":")))
