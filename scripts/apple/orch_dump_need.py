#!/usr/bin/env python3
import json
import sys
from pathlib import Path

for p in ("/tmp/ORCH_NEED.json", "/tmp/next_cdp_invoke.json"):
    path = Path(p)
    if path.is_file():
        need = json.loads(path.read_text())
        json.dump(
            {
                "method": need["method"],
                "viewId": need["viewId"],
                "params": need["params"],
            },
            sys.stdout,
            separators=(",", ":"),
        )
        sys.exit(0)
sys.exit("no need file")
