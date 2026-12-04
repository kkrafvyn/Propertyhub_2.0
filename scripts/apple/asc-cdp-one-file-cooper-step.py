#!/usr/bin/env python3
"""One cooper drain step: prepare (write _mcp_args.json) or finish from result file."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COOP = ROOT / "scripts/apple/asc-cdp-one-file-drain-cooperate.py"
RUN = ROOT / ".asc-cdp-run"
DONE = RUN / "DRAIN_DONE"
NEED = RUN / "NEED_INVOKE.json"
MCP_ARGS = RUN / "_mcp_args.json"
RESULT_IN = RUN / "_mcp_result.json"


def prepare():
    if DONE.exists():
        print(json.dumps({"done": True}))
        return 0
    r = subprocess.run(
        [sys.executable, str(COOP), "prepare"],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    out = r.stdout.strip()
    if out.startswith('{"done"'):
        print(out)
        return 0
    if out.startswith('{"timeout"') or not out:
        if NEED.exists():
            out = NEED.read_text().strip()
        else:
            print(out or json.dumps({"timeout": True}))
            return 1
    inv = json.loads(out)
    args = {
        "viewId": inv.get("viewId", "09a3ac"),
        "method": inv["method"],
        "params": inv["params"],
    }
    MCP_ARGS.write_text(json.dumps(args))
    ptr = (RUN / "cdp-queue-pointer.txt").read_text().strip() if (RUN / "cdp-queue-pointer.txt").exists() else "?"
    print(
        json.dumps(
            {
                "need_cdp": True,
                "ptr": ptr,
                "awaitPromise": args["params"].get("awaitPromise", False),
                "exprLen": len(args["params"].get("expression", "")),
            }
        )
    )
    return 2


def finish():
    if not RESULT_IN.exists():
        sys.exit("missing _mcp_result.json")
    raw = RESULT_IN.read_text()
    json.loads(raw)
    subprocess.run(
        [sys.executable, str(COOP), "finish"],
        input=raw,
        text=True,
        check=True,
        cwd=str(ROOT),
    )
    RESULT_IN.unlink(missing_ok=True)
    print(json.dumps({"ok": True}))
    return 0


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "finish":
        return finish()
    return prepare()


if __name__ == "__main__":
    raise SystemExit(main())
