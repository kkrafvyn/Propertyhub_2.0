#!/usr/bin/env python3
"""Write compressed CDP payloads for seq range to out dir (agent reads + browser_cdp)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / ".asc-cdp-run/one-file/cdp-compressed"
SCRIPT = ROOT / "scripts/apple/asc-cdp-one-file-cdp-at-seq.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
start = int(sys.argv[2]) if len(sys.argv) > 2 else 0
end = int(sys.argv[3]) if len(sys.argv) > 3 else 52

OUT.mkdir(parents=True, exist_ok=True)
for seq in range(start, end + 1):
    r = subprocess.run(
        ["python3", str(SCRIPT), VIEW, str(seq)],
        capture_output=True,
        text=True,
    )
    if r.returncode != 0:
        print(f"seq {seq} failed: {r.stderr}", file=sys.stderr)
        sys.exit(1)
    data = json.loads(r.stdout)
    if data.get("done"):
        break
    (OUT / f"{seq:03d}.json").write_text(r.stdout)
print(json.dumps({"wrote": end - start + 1, "dir": str(OUT)}))
