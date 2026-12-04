#!/usr/bin/env python3
"""Split a large Runtime.evaluate b64 init/append into smaller browser_cdp steps."""
import json
import re
import sys
from pathlib import Path

CHUNK = 1500


def split_expression(expr: str) -> list[str]:
    init = re.match(
        r"^\(function\(\)\{window\.__ascB64='([^']*)';return \{[^}]+\};\}\)\(\)$",
        expr,
    )
    if init:
        b64 = init.group(1)
        chunks = [b64[i : i + CHUNK] for i in range(0, len(b64), CHUNK)]
        steps = []
        for i, c in enumerate(chunks):
            if i == 0:
                steps.append(
                    f"(function(){{window.__ascB64='{c}';return {{part:{i},len:window.__ascB64.length}};}})()"
                )
            else:
                steps.append(
                    f"(function(){{window.__ascB64+='{c}';return {{part:{i},len:window.__ascB64.length}};}})()"
                )
        return steps
    append = re.match(
        r"^\(function\(\)\{window\.__ascB64\+='([^']*)';return \{[^}]+\};\}\)\(\)$",
        expr,
    )
    if append:
        b64 = append.group(1)
        chunks = [b64[i : i + CHUNK] for i in range(0, len(b64), CHUNK)]
        return [
            f"(function(){{window.__ascB64+='{c}';return {{part:{i},len:window.__ascB64.length}};}})()"
            for i, c in enumerate(chunks)
        ]
    return [expr]


def main():
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".asc-cdp-run/cdp-invoke.json")
    payload = json.loads(path.read_text())
    expr = payload["params"]["expression"]
    steps = split_expression(expr)
    tail = payload["params"].get("awaitPromise")
    out = {
        "viewId": payload["viewId"],
        "method": payload["method"],
        "steps": steps,
        "awaitPromise": tail,
    }
    print(json.dumps(out))


if __name__ == "__main__":
    main()
