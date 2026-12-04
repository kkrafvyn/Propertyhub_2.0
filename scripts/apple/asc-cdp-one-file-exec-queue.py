#!/usr/bin/env python3
"""
Execute all one-file CDP steps by writing per-step invoke files.
Agent (or automation) must call browser_cdp for each line in pending-cdp.jsonl.
Each line: {"seq":N,"upload":bool,"cdp":{viewId,method,params}}
"""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PREPARE = ROOT / "scripts/apple/asc-cdp-one-file-prepare.py"
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
PENDING = ROOT / ".asc-cdp-run/one-file/pending-cdp.jsonl"
RESULTS = ROOT / ".asc-cdp-run/one-file/cdp-exec-results.jsonl"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
START = int(sys.argv[2]) if len(sys.argv) > 2 else 0
END = int(sys.argv[3]) if len(sys.argv) > 3 else None

plan = json.loads(PLAN.read_text())
end = END if END is not None else len(plan)
RESULTS.write_text("")

with PENDING.open("w") as out:
    for seq in range(START, end):
        r = subprocess.run(
            ["python3", str(PREPARE), VIEW, str(seq)],
            capture_output=True,
            text=True,
        )
        if r.returncode:
            print(json.dumps({"fatal": True, "seq": seq, "error": r.stderr.strip()}))
            sys.exit(1)
        meta = json.loads(r.stdout.strip())
        invoke = json.loads(
            (ROOT / ".asc-cdp-run/one-file/current-invoke.json").read_text()
        )
        out.write(
            json.dumps(
                {
                    "seq": seq,
                    "upload": meta.get("upload") or meta.get("stepIndex") == 9,
                    "fileIndex": meta["fileIndex"],
                    "stepIndex": meta["stepIndex"],
                    "cdp": invoke,
                }
            )
            + "\n"
        )

print(json.dumps({"pendingPath": str(PENDING), "count": end - START}))
