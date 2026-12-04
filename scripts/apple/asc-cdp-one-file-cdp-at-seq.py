#!/usr/bin/env python3
"""Emit compressed browser_cdp JSON for step-plan seq (fits ~17KB stdout)."""
import base64
import gzip
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
SCRIPT = ROOT / "scripts/apple/asc-cdp-one-file-step.py"
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
SEQ = int(sys.argv[2]) if len(sys.argv) > 2 else 0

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
call = json.loads(r.stdout)
expr = call["params"]["expression"]
comp = base64.b64encode(gzip.compress(expr.encode("utf-8"), 9)).decode("ascii")
await_promise = bool(call["params"].get("awaitPromise"))
wrapper = (
    "(async function(){"
    f"const b64='{comp}';"
    "const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));"
    "const ds=new DecompressionStream('gzip');"
    "const stream=new Blob([bin]).stream().pipeThrough(ds);"
    "const expr=await new Response(stream).text();"
    "return eval(expr);"
    "})()"
)
out = {
    "seq": SEQ,
    "fileIndex": fi,
    "stepIndex": si,
    "upload": upload,
    "viewId": VIEW,
    "method": "Runtime.evaluate",
    "params": {
        "expression": wrapper,
        "returnByValue": True,
        "awaitPromise": await_promise,
    },
}
sys.stdout.write(json.dumps(out, separators=(",", ":")))
