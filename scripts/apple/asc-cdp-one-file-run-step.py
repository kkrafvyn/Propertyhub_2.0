#!/usr/bin/env python3
"""Run one queue step: shell python step + print invoke path (agent calls browser_cdp)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PREPARE = ROOT / "scripts/apple/asc-cdp-one-file-prepare.py"
INVOKE = ROOT / ".asc-cdp-run/one-file/current-invoke.json"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
SEQ = int(sys.argv[2]) if len(sys.argv) > 2 else 0

r = subprocess.run(["python3", str(PREPARE), VIEW, str(SEQ)], capture_output=True, text=True)
if r.returncode:
    print(r.stderr, file=sys.stderr)
    sys.exit(r.returncode)
meta = json.loads(r.stdout)
payload = json.loads(INVOKE.read_text())
print(json.dumps({"meta": meta, "cdp": payload}))
