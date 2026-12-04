#!/usr/bin/env python3
"""Load one-file substeps.jsonl into asc-cdp-mcp-runner queue (viewId 09a3ac)."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SUB = ROOT / ".asc-cdp-run/one-file/substeps.jsonl"
QUEUE = ROOT / ".asc-cdp-run/cdp-queue"
POINTER = ROOT / ".asc-cdp-run/cdp-queue-pointer.txt"
PROGRESS = ROOT / ".asc-cdp-run/progress.txt"

QUEUE.mkdir(parents=True, exist_ok=True)
for old in QUEUE.glob("*.json"):
    old.unlink()
seq = 0
for line in SUB.read_text().strip().splitlines():
    row = json.loads(line)
    payload = {
        "seq": seq,
        "batchIndex": row["global"],
        "part": row["sub"],
        "upload": row["upload"],
        "viewId": row["cdp"]["viewId"],
        "method": row["cdp"]["method"],
        "params": dict(row["cdp"]["params"]),
    }
    (QUEUE / f"{seq:05d}.json").write_text(json.dumps(payload))
    seq += 1
POINTER.write_text("0")
PROGRESS.write_text("0")
print(json.dumps({"steps": seq, "queue": str(QUEUE)}))
