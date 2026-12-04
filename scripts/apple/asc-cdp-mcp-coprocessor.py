#!/usr/bin/env python3
"""Background queue driver: prepare -> wait for cdp-step.done -> finalize."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUN_DIR = ROOT / ".asc-cdp-run"
DONE = RUN_DIR / "cdp-step.done"
READY = RUN_DIR / "cdp-step.ready"
HANDSHAKE = ROOT / "scripts/apple/asc-cdp-mcp-step-handshake.py"
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"


def current():
    out = subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True)
    return json.loads(out)


def main():
    RUN_DIR.mkdir(parents=True, exist_ok=True)
    for p in (DONE, READY):
        p.unlink(missing_ok=True)
    while True:
        st = current()
        if st.get("done"):
            (RUN_DIR / "DRAIN_DONE").write_text(json.dumps(st))
            print(json.dumps({"done": True, **st}), flush=True)
            return
        subprocess.check_call([sys.executable, str(HANDSHAKE), "prepare"], cwd=ROOT)
        READY.write_text(json.dumps(st))
        print(json.dumps({"waiting": True, **st}), flush=True)
        t0 = time.time()
        while not DONE.exists():
            if time.time() - t0 > 600:
                sys.exit("timeout waiting for cdp-step.done")
            time.sleep(0.05)
        DONE.unlink()
        READY.unlink(missing_ok=True)
        subprocess.check_call([sys.executable, str(HANDSHAKE), "finalize"], cwd=ROOT)


if __name__ == "__main__":
    main()
