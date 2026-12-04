#!/usr/bin/env python3
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ORCH = ROOT / "scripts/apple/asc-cdp-one-file-orchestrate.py"
DONE = Path("/tmp/ORCH_DRAIN_DONE.json")


def prepare():
    out = subprocess.check_output([sys.executable, str(ORCH), "prepare"], text=True)
    meta = json.loads(out)
    if meta.get("done"):
        DONE.write_text(json.dumps(meta))
    else:
        src = Path("/tmp/next_cdp_invoke.json")
        if src.exists():
            Path("/tmp/ORCH_NEED.json").write_text(src.read_text())
    return meta


def load_need():
    for p in ("/tmp/ORCH_NEED.json", "/tmp/next_cdp_invoke.json"):
        path = Path(p)
        if path.is_file():
            with path.open() as f:
                return json.load(f)
    raise FileNotFoundError("no ORCH_NEED or next_cdp_invoke")


def write_result(cdp_response: dict):
    raw = json.dumps(cdp_response)
    Path("/tmp/ORCH_RESULT.json").write_text(raw)
    Path("/tmp/next_cdp_result.json").write_text(raw)


def finish():
    out = subprocess.check_output([sys.executable, str(ORCH), "finish"], text=True)
    return json.loads(out)


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "prepare":
        print(json.dumps(prepare()))
    elif cmd == "need":
        print(json.dumps(load_need()))
    elif cmd == "finish":
        print(json.dumps(finish()))
    elif cmd == "write_result":
        write_result(json.loads(sys.stdin.read()))
        print("ok")
