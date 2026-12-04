#!/usr/bin/env python3
"""prepare | finalize for MCP drainer (no wrap, no external CDP)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"
RUN_ONE = ROOT / "scripts/apple/asc-cdp-mcp-run-one.py"
RUN_DIR = ROOT / ".asc-cdp-run"
PENDING = RUN_DIR / "pending-mcp.json"
META = RUN_DIR / "pending-meta.json"
RESULT = RUN_DIR / "last-cdp-result.json"
LOG = RUN_DIR / "drain-log.jsonl"


def prepare():
    cur = json.loads(
        subprocess.check_output([sys.executable, str(RUNNER), "current"], cwd=ROOT, text=True)
    )
    if cur.get("done"):
        print(json.dumps({"done": True, "progress": cur.get("progress")}))
        return
    subprocess.check_call([sys.executable, str(RUN_ONE)], cwd=ROOT)
    inv = json.loads((RUN_DIR / "cdp-invoke.json").read_text())
    PENDING.write_text(json.dumps(inv))
    META.write_text(json.dumps(cur))
    print(
        json.dumps(
            {
                "done": False,
                "ptr": cur["ptr"],
                "batchIndex": cur["batchIndex"],
                "part": cur.get("part", 0),
                "awaitPromise": inv["params"].get("awaitPromise", False),
            }
        )
    )


def finalize():
    if not RESULT.exists():
        sys.exit("missing last-cdp-result.json")
    meta = json.loads(META.read_text())
    inv = json.loads(PENDING.read_text())
    result = json.loads(RESULT.read_text())
    adv = json.loads(
        subprocess.check_output([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT, text=True)
    )
    entry = {**meta, "result": result, **adv}
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a") as f:
        f.write(json.dumps(entry) + "\n")
    if inv["params"].get("awaitPromise"):
        print("UPLOAD_JSON " + json.dumps(result))
    print(json.dumps({"marked": True, **adv}))
    RESULT.unlink(missing_ok=True)


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        prepare()
    elif cmd == "finalize":
        finalize()
    else:
        sys.exit("usage: prepare | finalize")
