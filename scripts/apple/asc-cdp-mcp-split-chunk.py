#!/usr/bin/env python3
"""Split one mega-chunk JSON into smaller CDP invoke files (~24k b64 per call)."""
import json
import re
import sys
from pathlib import Path

OUT = Path("/tmp/asc-mega-split")
VIEW = "bba7e1"
SLICE = 24000


def main():
    src = Path(sys.argv[1])
    data = json.loads(src.read_text())
    expr = data["params"]["expression"]
    m = re.search(r'\+"([^"]+)";', expr)
    if not m:
        sys.exit("not a payload chunk expression")
    payload = m.group(1)
    OUT.mkdir(parents=True, exist_ok=True)
    paths = []
    for i, off in enumerate(range(0, len(payload), SLICE)):
        part = payload[off : off + SLICE]
        sub = (
            f'(function(){{ window.__ascPayload=(window.__ascPayload||"")+{json.dumps(part)}; '
            f"return window.__ascPayload.length; }})()"
        )
        inv = {
            "viewId": VIEW,
            "method": "Runtime.evaluate",
            "params": {"expression": sub, "returnByValue": True},
        }
        p = OUT / f"{src.stem}-part{i:02d}.json"
        p.write_text(json.dumps(inv))
        paths.append(str(p))
    print(json.dumps({"parts": len(paths), "paths": paths}))

if __name__ == "__main__":
    main()
