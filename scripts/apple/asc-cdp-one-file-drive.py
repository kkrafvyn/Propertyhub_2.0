#!/usr/bin/env python3
"""Drive pending-cdp.jsonl: write /tmp/asc-cdp-call.json, wait for /tmp/asc-cdp-result.json."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PENDING = ROOT / ".asc-cdp-run/one-file/pending-cdp.jsonl"
CALL = Path("/tmp/asc-cdp-call.json")
RESULT = Path("/tmp/asc-cdp-result.json")
NEED = Path("/tmp/asc-cdp-need")
LOG = ROOT / ".asc-cdp-run/one-file/drive-log.jsonl"
START = int(sys.argv[1]) if len(sys.argv) > 1 else 0

lines = PENDING.read_text().strip().splitlines()
LOG.write_text("")

for idx in range(START, len(lines)):
    row = json.loads(lines[idx])
    if RESULT.exists():
        RESULT.unlink()
    CALL.write_text(json.dumps(row["cdp"]))
    NEED.write_text(json.dumps({"seq": row["seq"], "upload": row["upload"]}))
    print(json.dumps({"needCdp": True, "seq": row["seq"], "upload": row["upload"]}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 900:
            sys.exit("timeout waiting for asc-cdp-result.json")
        time.sleep(0.05)
    res = json.loads(RESULT.read_text())
    RESULT.unlink()
    NEED.unlink(missing_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps({"seq": row["seq"], "upload": row["upload"], "result": res}) + "\n")
    if row["upload"]:
        print("UPLOAD_JSON " + json.dumps(res), flush=True)

print(json.dumps({"done": True, "total": len(lines)}))
