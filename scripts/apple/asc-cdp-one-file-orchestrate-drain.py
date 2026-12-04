#!/usr/bin/env python3
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

NEED = Path("/tmp/ORCH_NEED.json")
RESULT = Path("/tmp/ORCH_RESULT.json")
DONE = Path("/tmp/ORCH_DRAIN_DONE.json")

while True:
    orch = ROOT / "scripts/apple/asc-cdp-one-file-orchestrate.py"
    out = subprocess.check_output([sys.executable, str(orch), "prepare"], text=True)
    meta = json.loads(out)
    if meta.get("done"):
        DONE.write_text(json.dumps(meta))
        print(json.dumps({"done": True, **meta}), flush=True)
        break
    NEED.write_text(Path("/tmp/next_cdp_invoke.json").read_text())
    RESULT.unlink(missing_ok=True)
    print(json.dumps({"need_mcp": True, **meta}), flush=True)
    t0 = time.time()
    while not RESULT.exists():
        if time.time() - t0 > 900:
            raise SystemExit("timeout waiting ORCH_RESULT")
        time.sleep(0.02)
    Path("/tmp/next_cdp_result.json").write_text(RESULT.read_text())
    RESULT.unlink()
    subprocess.check_call([sys.executable, str(orch), "finish"])
