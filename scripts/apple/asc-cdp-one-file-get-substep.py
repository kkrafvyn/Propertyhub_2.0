#!/usr/bin/env python3
"""Print browser_cdp JSON for substeps.jsonl global index."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SUB = ROOT / ".asc-cdp-run/one-file/substeps.jsonl"
g = int(sys.argv[1])
for line in SUB.read_text().splitlines():
    row = json.loads(line)
    if row["global"] == g:
        sys.stdout.write(json.dumps(row["cdp"], separators=(",", ":")))
        meta = {"global": g, "upload": row["upload"], "seq": row["seq"], "sub": row["sub"]}
        sys.stderr.write(json.dumps(meta) + "\n")
        sys.exit(0)
print(json.dumps({"error": "not found", "global": g}), file=sys.stderr)
sys.exit(1)
