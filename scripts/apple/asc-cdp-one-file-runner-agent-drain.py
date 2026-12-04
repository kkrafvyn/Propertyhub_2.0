#!/usr/bin/env python3
"""Runner drain: run-one -> wait for agent-cdp-result.json -> complete-step."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUN_ONE = ROOT / "scripts/apple/asc-cdp-mcp-run-one.py"
COMPLETE = ROOT / "scripts/apple/asc-cdp-mcp-complete-step.py"
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
RUN = ROOT / ".asc-cdp-run"
DONE = RUN / "DRAIN_DONE"
PENDING = RUN / "agent-cdp-pending.json"
RESULT = RUN / "agent-cdp-result.json"
LOG = RUN / "runner-agent-drain.log"
max_steps = int(sys.argv[1]) if len(sys.argv) > 1 else 200


def log(obj):
    line = json.dumps(obj)
    with LOG.open("a") as f:
        f.write(line + "\n")
    print(line, flush=True)


def main():
    LOG.write_text("")
    for step in range(1, max_steps + 1):
        cur = json.loads(subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True))
        if cur.get("done"):
            DONE.write_text(json.dumps(cur))
            log({"done": True, "step": step - 1, **cur})
            return 0
        RESULT.unlink(missing_ok=True)
        run_out = subprocess.check_output([sys.executable, str(RUN_ONE)], cwd=ROOT, text=True)
        meta = json.loads(run_out.strip().splitlines()[-1])
        invoke = json.loads((RUN / "cdp-invoke.json").read_text())
        PENDING.write_text(json.dumps({"meta": meta, "invoke": invoke}))
        t0 = time.time()
        while not RESULT.exists():
            if DONE.exists():
                log({"done": True, "step": step})
                return 0
            if time.time() - t0 > 900:
                log({"timeout": True, "step": step, "meta": meta})
                return 1
            time.sleep(0.05)
        raw = RESULT.read_text()
        RESULT.unlink(missing_ok=True)
        PENDING.unlink(missing_ok=True)
        subprocess.run(
            [sys.executable, str(COMPLETE), "1"],
            input=raw,
            text=True,
            check=True,
            cwd=ROOT,
        )
        if step % 20 == 0:
            ptr = (RUN / "cdp-queue-pointer.txt").read_text().strip()
            log({"progress": True, "step": step, "ptr": ptr})
    log({"done": False, "steps": max_steps})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
