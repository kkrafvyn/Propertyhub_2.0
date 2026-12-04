#!/usr/bin/env python3
"""Sync-side loop: prepare -> wait for _mcp_result.json -> finish (agent fills via browser_cdp)."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COOP = ROOT / "scripts/apple/asc-cdp-one-file-cooper-step.py"
RUN = ROOT / ".asc-cdp-run"
DONE = RUN / "DRAIN_DONE"
RESULT = RUN / "_mcp_result.json"
LOG = RUN / "mcp-drain-loop.log"
max_steps = int(sys.argv[1]) if len(sys.argv) > 1 else 200


def log(msg):
    line = json.dumps(msg)
    with LOG.open("a") as f:
        f.write(line + "\n")
    print(line, flush=True)


def main():
    LOG.write_text("")
    for step in range(1, max_steps + 1):
        if DONE.exists():
            log({"done": True, "step": step - 1})
            return 0
        RESULT.unlink(missing_ok=True)
        prep = subprocess.run(
            [sys.executable, str(COOP), "prepare"],
            capture_output=True,
            text=True,
            cwd=str(ROOT),
        )
        meta = prep.stdout.strip()
        if '"done"' in meta:
            log(json.loads(meta) if meta.startswith("{") else {"done": True})
            return 0
        if prep.returncode not in (0, 2) and '"need_cdp"' not in meta:
            log({"error": meta or prep.stderr, "step": step})
            return 1
        t0 = time.time()
        while not RESULT.exists():
            if DONE.exists():
                log({"done": True, "step": step})
                return 0
            if time.time() - t0 > 900:
                log({"timeout": True, "step": step, "meta": meta})
                return 1
            time.sleep(0.08)
        subprocess.run(
            [sys.executable, str(COOP), "finish"],
            cwd=str(ROOT),
            check=True,
        )
        ptr = (RUN / "cdp-queue-pointer.txt").read_text().strip() if (RUN / "cdp-queue-pointer.txt").exists() else "?"
        if step % 20 == 0:
            log({"progress": True, "step": step, "ptr": ptr})
    log({"done": False, "steps": max_steps})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
