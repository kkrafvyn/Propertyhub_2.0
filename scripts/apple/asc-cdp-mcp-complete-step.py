#!/usr/bin/env python3
"""After browser_cdp: mark-done or mark-many; log upload results."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
MARK_MANY = ROOT / "scripts/apple/asc-cdp-mcp-mark-many.py"
INVOKE = ROOT / ".asc-cdp-run/cdp-invoke.json"
LOG = ROOT / ".asc-cdp-run/drain-log.jsonl"


def main():
    steps = int(sys.argv[1])
    result = json.loads(sys.stdin.read() or "{}")
    inv = json.loads(INVOKE.read_text())
    await_p = inv["params"].get("awaitPromise", False)
    if steps > 1:
        out = subprocess.check_output([sys.executable, str(MARK_MANY), str(steps)], cwd=ROOT, text=True)
    else:
        out = subprocess.check_output([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT, text=True)
    adv = json.loads(out.strip().splitlines()[-1])
    entry = {"steps": steps, "awaitPromise": await_p, "result": result, **adv}
    with LOG.open("a") as f:
        f.write(json.dumps(entry) + "\n")
    if await_p:
        print("UPLOAD_JSON " + json.dumps(result))
    print(out.strip().splitlines()[-1])


if __name__ == "__main__":
    main()
