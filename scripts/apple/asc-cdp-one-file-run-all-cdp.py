#!/usr/bin/env python3
"""
Run all compressed CDP steps by writing call specs to a queue file.
Agent reads queue index N and calls browser_cdp; writes result to results/N.json.
This script can also merge results when all present.

For automated local testing only — production path is agent + browser_cdp MCP.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CDP_DIR = ROOT / ".asc-cdp-run/one-file/cdp-compressed"
RESULTS = ROOT / ".asc-cdp-run/one-file/cdp-results"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"

RESULTS.mkdir(parents=True, exist_ok=True)
upload_logs = []
errors = []

for seq in range(53):
    src = CDP_DIR / f"{seq:03d}.json"
    if seq == 0 and not src.exists():
        continue
    if not src.exists():
        errors.append(f"missing {src}")
        continue
    out_path = RESULTS / f"{seq:03d}.json"
    if out_path.exists():
        data = json.loads(out_path.read_text())
        if data.get("upload"):
            upload_logs.append((seq, data.get("result")))
        continue
    payload = json.loads(src.read_text())
    # Write pending call for agent
    pending = {
        "seq": seq,
        "upload": payload.get("upload"),
        "cdp": {
            "viewId": payload["viewId"],
            "method": payload["method"],
            "params": payload["params"],
        },
    }
    (ROOT / ".asc-cdp-run/one-file/next-cdp-call.json").write_text(
        json.dumps(pending, separators=(",", ":"))
    )
    print(json.dumps({"need_cdp": True, "seq": seq, "upload": payload.get("upload")}))
    sys.exit(0)

print(json.dumps({"done": True, "upload_logs": upload_logs, "errors": errors}))
