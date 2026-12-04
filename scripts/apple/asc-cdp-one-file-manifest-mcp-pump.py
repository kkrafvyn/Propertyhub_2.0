#!/usr/bin/env python3
"""Manifest emit loop; agent runs browser_cdp on INVOKE then writes RESULT."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
EMIT = ROOT / "scripts/apple/asc-cdp-emit-one-file-step.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
INVOKE = Path("/tmp/cdp_mcp_invoke.json")
RESULT = Path("/tmp/cdp_mcp_result.json")
LOG = ROOT / ".asc-cdp-run/one-file/manifest-mcp-pump.log"

manifest = json.loads(MANIFEST.read_text())
steps: list[tuple[int, int]] = []
for fi, entry in enumerate(manifest):
    for si in range(len(entry["files"]) + 1):
        steps.append((fi, si))

LOG.write_text("")
for idx, (fi, si) in enumerate(steps):
    RESULT.unlink(missing_ok=True)
    with INVOKE.open("w") as out:
        subprocess.check_call(
            [sys.executable, str(EMIT), VIEW, str(fi), str(si)],
            stdout=out,
        )
    meta = {
        "idx": idx,
        "file_i": fi,
        "step_i": si,
        "upload": si == len(manifest[fi]["files"]),
        "invoke": str(INVOKE),
    }
    with LOG.open("a") as f:
        f.write(json.dumps(meta) + "\n")
    print(json.dumps({"need_mcp": True, **meta}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 900:
            print(json.dumps({"fatal": True, "idx": idx, "error": "timeout"}))
            sys.exit(1)
        time.sleep(0.05)
    raw = RESULT.read_text()
    RESULT.unlink(missing_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps({"idx": idx, "result": raw[:2000]}) + "\n")
    if meta["upload"]:
        print("UPLOAD_RESULT " + raw, flush=True)

print(json.dumps({"done": True, "steps": len(steps)}), flush=True)
