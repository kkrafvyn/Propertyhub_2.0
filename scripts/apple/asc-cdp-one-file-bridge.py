#!/usr/bin/env python3
"""Step through one-file uploads; signal agent via need/result files for browser_cdp."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
NEED = ROOT / ".asc-cdp-run/one-file/bridge-need.json"
RESULT = ROOT / ".asc-cdp-run/one-file/bridge-result.json"
LOG = ROOT / ".asc-cdp-run/one-file/bridge-log.jsonl"
PREPARE = ROOT / "scripts/apple/asc-cdp-one-file-prepare.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
START = int(sys.argv[2]) if len(sys.argv) > 2 else 0

plan = json.loads(PLAN.read_text())
LOG.write_text("")


def log(entry):
    with LOG.open("a") as f:
        f.write(json.dumps(entry) + "\n")


for seq in range(START, len(plan)):
    if RESULT.exists():
        RESULT.unlink()
    r = subprocess.run(
        ["python3", str(PREPARE), VIEW, str(seq)],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        log({"seq": seq, "error": r.stderr.strip()})
        print(json.dumps({"fatal": True, "seq": seq, "error": r.stderr.strip()}))
        sys.exit(1)
    meta = json.loads(r.stdout.strip())
    NEED.write_text(json.dumps(meta))
    print(json.dumps({"waiting": True, **meta}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 600:
            print(json.dumps({"fatal": True, "seq": seq, "error": "timeout waiting for bridge-result.json"}))
            sys.exit(1)
        time.sleep(0.05)
    res = json.loads(RESULT.read_text())
    log({"seq": seq, "meta": meta, "result": res})
    if meta.get("upload"):
        print(json.dumps({"uploadDone": True, **meta, "result": res}), flush=True)

print(json.dumps({"done": True, "total": len(plan)}))
