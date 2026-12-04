#!/usr/bin/env python3
"""Prepare/finish loop; agent writes /tmp/asc-cdp-agent-result.json after browser_cdp."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COOP = ROOT / "scripts/apple/asc-cdp-one-file-drain-cooperate.py"
RUN = ROOT / ".asc-cdp-run"
DONE = RUN / "DRAIN_DONE"
NEED = RUN / "NEED_INVOKE.json"
INVOKE_OUT = Path("/tmp/asc-cdp-agent-invoke.json")
RESULT_IN = Path("/tmp/asc-cdp-agent-result.json")
LOG = RUN / "drain-sync.log"
max_steps = int(sys.argv[1]) if len(sys.argv) > 1 else 200


def log(obj):
    line = json.dumps(obj)
    with LOG.open("a") as f:
        f.write(line + "\n")
    print(line, flush=True)


def prepare_invoke():
    if DONE.exists():
        return None, True
    r = subprocess.run(
        [sys.executable, str(COOP), "prepare"],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    out = r.stdout.strip()
    if out.startswith('{"done"'):
        return out, True
    if out.startswith('{"timeout"') or not out:
        if NEED.exists():
            out = NEED.read_text().strip()
        else:
            return out or '{"timeout": true}', False
    return out, False


def finish(result_raw):
    subprocess.run(
        [sys.executable, str(COOP), "finish"],
        input=result_raw,
        text=True,
        check=True,
        cwd=str(ROOT),
    )


def main():
    LOG.write_text("")
    for step in range(1, max_steps + 1):
        if DONE.exists():
            log({"done": True, "step": step - 1})
            return 0
        RESULT_IN.unlink(missing_ok=True)
        INVOKE_OUT.unlink(missing_ok=True)
        inv, finished = prepare_invoke()
        if finished:
            log(json.loads(inv) if inv and inv.startswith("{") else {"done": True})
            return 0
        INVOKE_OUT.write_text(inv)
        t0 = time.time()
        while not RESULT_IN.exists():
            if DONE.exists():
                log({"done": True, "step": step})
                return 0
            if time.time() - t0 > 900:
                log({"timeout": True, "step": step})
                return 1
            time.sleep(0.05)
        raw = RESULT_IN.read_text()
        RESULT_IN.unlink(missing_ok=True)
        INVOKE_OUT.unlink(missing_ok=True)
        finish(raw)
        ptr = (RUN / "cdp-queue-pointer.txt").read_text().strip() if (RUN / "cdp-queue-pointer.txt").exists() else "?"
        if step % 20 == 0:
            log({"progress": True, "step": step, "ptr": ptr})
    log({"done": False, "steps": max_steps})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
