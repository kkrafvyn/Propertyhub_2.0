#!/usr/bin/env python3
"""Print JSON lines of small browser_cdp Runtime.evaluate calls that eval one batch expression."""
import json
import sys
from pathlib import Path

CHUNK = 1800
invoke = json.loads(Path(sys.argv[1]).read_text())
expr = invoke["params"]["expression"]
await_p = invoke["params"].get("awaitPromise", False)
view = invoke.get("viewId", "bba7e1")

for i in range(0, len(expr), CHUNK):
    part = expr[i : i + CHUNK]
    e = f'window.__ascE=(window.__ascE||"")+{json.dumps(part)}; window.__ascE.length'
    print(json.dumps({"viewId": view, "method": "Runtime.evaluate", "params": {"expression": e, "returnByValue": True}}))

final = {"expression": "eval(window.__ascE)", "returnByValue": True}
if await_p:
    final["awaitPromise"] = True
print(json.dumps({"viewId": view, "method": "Runtime.evaluate", "params": final}))
