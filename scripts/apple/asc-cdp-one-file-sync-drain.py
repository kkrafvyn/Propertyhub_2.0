#!/usr/bin/env python3
"""File-based sync: write NEED_INVOKE.json, wait for NEED_RESULT.json, signal coprocessor."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / ".asc-cdp-run"
NEED_INVOKE = RUN / "NEED_INVOKE.json"
NEED_RESULT = RUN / "NEED_RESULT.json"
DONE = RUN / "DRAIN_DONE"
WAIT = ROOT / "scripts/apple/asc-cdp-one-file-wait-invoke.py"
SIGNAL = ROOT / "scripts/apple/asc-cdp-one-file-signal-done.py"
LOG = RUN / "sync-drain.log"

import subprocess

LOG.write_text("")
step = 0
while True:
    if DONE.exists():
        LOG.write_text(LOG.read_text() + json.dumps({"done": True, "steps": step}) + "\n")
        print(json.dumps({"done": True, "steps": step}))
        break
    NEED_RESULT.unlink(missing_ok=True)
    r = subprocess.run(
        [sys.executable, str(WAIT), "900"],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    if r.returncode != 0 and "done" in r.stdout:
        break
    if not r.stdout.strip():
        continue
    if r.stdout.strip().startswith('{"done"'):
        break
    NEED_INVOKE.write_text(r.stdout.strip())
    LOG.write_text(LOG.read_text() + json.dumps({"step": step, "need": True}) + "\n")
    t0 = time.time()
    while not NEED_RESULT.exists():
        if time.time() - t0 > 900:
            sys.exit("timeout NEED_RESULT")
        time.sleep(0.05)
    raw = NEED_RESULT.read_text()
    NEED_RESULT.unlink(missing_ok=True)
    NEED_INVOKE.unlink(missing_ok=True)
    subprocess.run([sys.executable, str(SIGNAL)], input=raw, text=True, check=True, cwd=str(ROOT))
    step += 1
    LOG.write_text(LOG.read_text() + json.dumps({"step": step, "signaled": True}) + "\n")
