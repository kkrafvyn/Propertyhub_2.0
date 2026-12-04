#!/usr/bin/env python3
"""prepare: run-one + wrap + meta; finalize: mark-done + log."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
RUN_ONE = ROOT / "scripts/apple/asc-cdp-mcp-run-one.py"
WRAP = ROOT / "scripts/apple/asc-cdp-mcp-wrap.py"
CALL = Path("/tmp/asc-cdp-mcp-call.json")
META = Path("/tmp/asc-cdp-meta.json")
LOG = ROOT / ".asc-cdp-run/drain-log.jsonl"


def prepare():
    st = json.loads(subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True))
    if st.get("done"):
        print(json.dumps({"done": True, "progress": st.get("progress")}))
        return
    subprocess.check_call([sys.executable, str(RUN_ONE)], cwd=ROOT)
    subprocess.check_call([sys.executable, str(WRAP)], cwd=ROOT)
    call = json.loads(CALL.read_text())
    meta = {
        "done": False,
        "ptr": st["ptr"],
        "batchIndex": st["batchIndex"],
        "part": st.get("part", 0),
        "awaitPromise": call["params"].get("awaitPromise", False),
        "callPath": str(CALL),
    }
    META.write_text(json.dumps(meta))
    print(json.dumps(meta))


def finalize(result_json: str):
    meta = json.loads(META.read_text())
    result = json.loads(result_json)
    adv = json.loads(subprocess.check_output([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT, text=True))
    entry = {**meta, "result": result, **adv}
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps(entry) + "\n")
    print(json.dumps(entry))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "prepare":
        prepare()
    elif cmd == "finalize":
        finalize(sys.stdin.read())
    else:
        sys.exit("usage: prepare | finalize")
