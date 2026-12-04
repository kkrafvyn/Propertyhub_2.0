#!/usr/bin/env python3
"""Prepare current-invoke.json for one manifest step (stdout = meta JSON)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
INVOKE = ROOT / ".asc-cdp-run/one-file/current-invoke.json"
SCRIPT = ROOT / "scripts/apple/asc-cdp-one-file-step.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
SEQ = int(sys.argv[2]) if len(sys.argv) > 2 else 0

plan = json.loads(PLAN.read_text())
if SEQ >= len(plan):
    print(json.dumps({"done": True, "seq": SEQ}))
    sys.exit(0)

fi, si = plan[SEQ]
manifest = json.loads(MANIFEST.read_text())
entry = manifest[fi]
upload = si == len(entry["files"])

r = subprocess.run(
    ["python3", str(SCRIPT), VIEW, str(fi), str(si)],
    capture_output=True,
    text=True,
)
if r.returncode != 0:
    print(json.dumps({"error": r.stderr.strip(), "seq": SEQ, "fileIndex": fi, "stepIndex": si}))
    sys.exit(1)

INVOKE.write_text(r.stdout)
payload = json.loads(r.stdout)
print(
    json.dumps(
        {
            "seq": SEQ,
            "fileIndex": fi,
            "stepIndex": si,
            "upload": upload,
            "method": payload["method"],
            "invokePath": str(INVOKE),
            "bytes": len(r.stdout),
        }
    )
)
