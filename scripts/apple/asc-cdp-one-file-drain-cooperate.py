#!/usr/bin/env python3
"""prepare: print NEED_INVOKE JSON. finish: read stdin -> NEED_RESULT.json."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
NEED = ROOT / "NEED_INVOKE.json"
RESULT = ROOT / "NEED_RESULT.json"
DONE = ROOT / "DRAIN_DONE"
WAIT = Path(__file__).resolve().parents[2] / "scripts/apple/asc-cdp-one-file-wait-invoke.py"


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "finish":
        raw = sys.stdin.read()
        json.loads(raw)
        RESULT.write_text(raw)
        print(json.dumps({"ok": True}))
        return 0
    if DONE.exists():
        print(json.dumps({"done": True}))
        return 0
    r = subprocess.run(
        [sys.executable, str(WAIT), "300"],
        capture_output=True,
        text=True,
        cwd=str(ROOT.parent),
    )
    out = r.stdout.strip()
    if not out or out.startswith('{"done"'):
        print(out or json.dumps({"done": True}))
        return 0
    if out.startswith('{"timeout"'):
        print(out)
        return 1
    print(out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
