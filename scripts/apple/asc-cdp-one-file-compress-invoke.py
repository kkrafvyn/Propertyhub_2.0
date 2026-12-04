#!/usr/bin/env python3
"""Convert asc-cdp-one-file-step invoke JSON to smaller browser_cdp payload (gzip+eval)."""
import base64
import gzip
import json
import sys
from pathlib import Path

VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
src = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/tmp/asc-cdp-call.json")
call = json.loads(src.read_text())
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
    "viewId": VIEW,
    "method": "Runtime.evaluate",
    "params": {
        "expression": wrapper,
        "returnByValue": True,
        "awaitPromise": await_promise,
    },
}
print(json.dumps(out, separators=(",", ":")))
