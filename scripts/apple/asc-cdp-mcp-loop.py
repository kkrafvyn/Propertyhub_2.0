#!/usr/bin/env python3
"""
Drive ASC CDP queue: print one cdp-invoke.json path per step; advance on stdin 'ok'.
Used by agent: while steps remain, browser_cdp(cdp-invoke.json) then send 'ok'.
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
INVOKE = ROOT / ".asc-cdp-run/cdp-invoke.json"
LOG = ROOT / ".asc-cdp-run/mcp-loop-log.jsonl"


def current():
    out = subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True)
    return json.loads(out)


def prepare_invoke():
    subprocess.check_call([sys.executable, str(RUNNER), "invoke-path"], cwd=ROOT)


def mark_done():
    out = subprocess.check_output([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT, text=True)
    return json.loads(out)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "step"
    if cmd == "step":
        st = current()
        if st.get("done"):
            print(json.dumps({"done": True, "progress": st.get("progress")}))
            return
        prepare_invoke()
        inv = json.loads(INVOKE.read_text())
        meta = {
            "ptr": st["ptr"],
            "batchIndex": st["batchIndex"],
            "awaitPromise": inv["params"].get("awaitPromise", False),
            "exprLen": len(inv["params"]["expression"]),
        }
        print(json.dumps({"done": False, "invokePath": str(INVOKE), **meta}))
        return
    if cmd == "ok":
        res = mark_done()
        with LOG.open("a") as f:
            f.write(json.dumps({"event": "advanced", **res}) + "\n")
        print(json.dumps(res))
        return
    if cmd == "log-upload":
        # append upload result JSON line
        data = json.loads(sys.stdin.read())
        with LOG.open("a") as f:
            f.write(json.dumps({"event": "upload", **data}) + "\n")
        return
    print("usage: step | ok | log-upload", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
