#!/usr/bin/env python3
"""Print step plan entry with awaitPromise flag for HTTP-driven CDP."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
SCRIPT = ROOT / "scripts/apple/asc-cdp-one-file-step.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8765
SEQ = int(sys.argv[3]) if len(sys.argv) > 3 else 0

plan = json.loads(PLAN.read_text())
if SEQ >= len(plan):
    print(json.dumps({"done": True}))
    sys.exit(0)

fi, si = plan[SEQ]
manifest = json.loads(MANIFEST.read_text())
upload = si == len(manifest[fi]["files"])
r = subprocess.run(
    ["python3", str(SCRIPT), VIEW, str(fi), str(si)],
    capture_output=True,
    text=True,
)
if r.returncode != 0:
    print(json.dumps({"error": r.stderr.strip(), "seq": SEQ}))
    sys.exit(1)
payload = json.loads(r.stdout)
await_promise = True  # wrapper is async
expr = (
    f"(async()=>{{const expr=await(await fetch('http://127.0.0.1:{PORT}/step/{fi}/{si}')).text();"
    f"return eval(expr);}})()"
)
print(
    json.dumps(
        {
            "seq": SEQ,
            "fileIndex": fi,
            "stepIndex": si,
            "upload": upload,
            "awaitPromise": await_promise,
            "cdp": {
                "viewId": VIEW,
                "method": payload["method"],
                "params": {
                    "expression": expr,
                    "returnByValue": True,
                    "awaitPromise": await_promise,
                },
            },
        }
    )
)
