#!/usr/bin/env python3
"""Expose each substep to AGENT_STEP.json; wait for AGENT_RESULT.json (agent runs browser_cdp)."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUN = ROOT / ".asc-cdp-run/one-file"
SUB = RUN / "substeps.jsonl"
STEP = RUN / "AGENT_STEP.json"
RESULT = RUN / "AGENT_RESULT.json"
DONE = RUN / "AGENT_DRAIN_DONE"
LOG = RUN / "agent-drain-log.jsonl"
START = int(sys.argv[1]) if len(sys.argv) > 1 else 0

lines = SUB.read_text().strip().splitlines()
for p in (STEP, RESULT, DONE):
    p.unlink(missing_ok=True)
LOG.write_text("")

for idx in range(START, len(lines)):
    row = json.loads(lines[idx])
    if RESULT.exists():
        RESULT.unlink(missing_ok=True)
    STEP.write_text(json.dumps({"meta": row, "call": row["cdp"]}))
    print(json.dumps({"needAgentCdp": True, "global": row["global"], "upload": row["upload"]}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 900:
            sys.exit(f"timeout global {row['global']}")
        time.sleep(0.05)
    raw = RESULT.read_text()
    RESULT.unlink(missing_ok=True)
    STEP.unlink(missing_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps({"global": row["global"], "upload": row["upload"], "result": raw}) + "\n")
    if row["upload"]:
        print("UPLOAD_JSON " + raw, flush=True)

DONE.write_text(json.dumps({"done": True, "total": len(lines)}))
print(json.dumps({"done": True, "total": len(lines)}))
