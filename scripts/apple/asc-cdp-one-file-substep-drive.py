#!/usr/bin/env python3
"""Drive substeps.jsonl via /tmp asc-cdp-call.json handshake."""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SUB = ROOT / ".asc-cdp-run/one-file/substeps.jsonl"
CALL = Path("/tmp/asc-cdp-call.json")
RESULT = Path("/tmp/asc-cdp-result.json")
NEED = Path("/tmp/asc-cdp-need")
LOG = ROOT / ".asc-cdp-run/one-file/substep-drive-log.jsonl"
START = int(sys.argv[1]) if len(sys.argv) > 1 else 0

lines = SUB.read_text().strip().splitlines()
LOG.write_text("")

for idx in range(START, len(lines)):
    row = json.loads(lines[idx])
    g = row["global"]
    if RESULT.exists():
        RESULT.unlink()
    CALL.write_text(json.dumps(row["cdp"]))
    NEED.write_text(
        json.dumps(
            {
                "global": g,
                "seq": row["seq"],
                "sub": row["sub"],
                "upload": row["upload"],
            }
        )
    )
    print(json.dumps({"needCdp": True, **json.loads(NEED.read_text())}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 600:
            sys.exit("timeout global " + str(g))
        time.sleep(0.05)
    res = json.loads(RESULT.read_text())
    RESULT.unlink(missing_ok=True)
    NEED.unlink(missing_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps({"global": g, "upload": row["upload"], "result": res}) + "\n")
    if row["upload"]:
        print("UPLOAD_JSON " + json.dumps(res), flush=True)

print(json.dumps({"done": True, "total": len(lines)}))
