#!/usr/bin/env python3
"""Wrap cdp-invoke expression in outer atob+eval for safe MCP transport."""
import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
src = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".asc-cdp-run/cdp-invoke.json"
inv = json.loads(src.read_text())
inner = inv["params"]["expression"]
b64 = base64.b64encode(inner.encode("utf-8")).decode("ascii")
outer_expr = (
    f"(function(){{ return eval(atob({json.dumps(b64)})); }})()"
)
out = {
    "viewId": inv.get("viewId", "bba7e1"),
    "method": inv["method"],
    "params": {"expression": outer_expr, "returnByValue": True},
}
if inv["params"].get("awaitPromise"):
    out["params"]["awaitPromise"] = True
dest = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/tmp/asc-cdp-mcp-call.json")
dest.write_text(json.dumps(out, separators=(",", ":")))
print(str(dest))
