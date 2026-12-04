#!/usr/bin/env python3
"""Prepare each queue step; wait for agent to write /tmp/asc-cdp-result.json then mark."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
BATCH = ROOT / "scripts/apple/asc-cdp-mcp-batch-invoke.py"
MARK_MANY = ROOT / "scripts/apple/asc-cdp-mcp-mark-many.py"
CDP_ARGS = ROOT / "scripts/apple/asc-cdp-mcp-cdp-args.py"
CALL = Path("/tmp/asc-cdp-call.json")
META = Path("/tmp/asc-batch-meta.json")
RESULT = Path("/tmp/asc-cdp-result.json")
NEED = Path("/tmp/asc-cdp-need")


def current():
    return json.loads(subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True))


def main():
    for p in (NEED, RESULT):
        p.unlink(missing_ok=True)
    while True:
        st = current()
        if st.get("done"):
            print(json.dumps({"done": True, "progress": st.get("progress")}), flush=True)
            NEED.write_text("DONE")
            return
        meta = json.loads(subprocess.check_output([sys.executable, str(BATCH)], cwd=ROOT, text=True))
        subprocess.check_call([sys.executable, str(CDP_ARGS)], cwd=ROOT, stdout=CALL.open("w"))
        META.write_text(json.dumps({**meta, **st}))
        NEED.write_text(json.dumps(meta))
        print(json.dumps({"needCdp": True, **meta, **st}), flush=True)
        t0 = time.time()
        while not RESULT.exists():
            if time.time() - t0 > 900:
                sys.exit("timeout waiting for asc-cdp-result.json")
            time.sleep(0.05)
        result_raw = RESULT.read_text()
        RESULT.unlink()
        NEED.unlink(missing_ok=True)
        steps = int(meta.get("steps") or 1)
        if steps > 1:
            subprocess.check_call([sys.executable, str(MARK_MANY), str(steps)], cwd=ROOT)
        else:
            subprocess.check_call([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT)
        entry = {**meta, "result": json.loads(result_raw) if result_raw.strip() else {}}
        log = ROOT / ".asc-cdp-run/bridge-log.jsonl"
        with log.open("a") as f:
            f.write(json.dumps(entry) + "\n")
        inv = json.loads(CALL.read_text())
        if inv["params"].get("awaitPromise"):
            print("UPLOAD_JSON " + result_raw, flush=True)


if __name__ == "__main__":
    main()
