#!/usr/bin/env python3
"""Cooper drain for asc-cdp-drain-review-video.py — agent runs browser_cdp, writes result file."""
import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DIR = ROOT / ".tmp/asc-review-video-cdp-120k"
DRAIN = ROOT / "scripts/apple/asc-cdp-drain-review-video.py"
INVOKE = Path("/tmp/cdp_mcp_invoke.json")
RESULT = Path("/tmp/cdp_mcp_result.json")
NEED = Path("/tmp/cdp_mcp_need.json")
DONE = Path("/tmp/cdp_mcp_cooper.done")
ATTACH = Path("/tmp/review_video_attach_result.json")


def main():
    cdir = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_DIR
    for p in (RESULT, NEED, DONE):
        p.unlink(missing_ok=True)
    while True:
        out = subprocess.check_output(
            [sys.executable, str(DRAIN), str(cdir), "next"], text=True
        )
        meta = json.loads(out)
        if meta.get("done"):
            DONE.write_text(out)
            print(out)
            return
        INVOKE.write_text(
            json.dumps(
                {
                    "viewId": "09a3ac",
                    "method": meta["method"],
                    "params": meta["params"],
                }
            )
        )
        NEED.write_text(
            json.dumps(
                {
                    "index": meta["index"],
                    "total": meta["total"],
                    "file": meta["file"],
                }
            )
        )
        RESULT.unlink(missing_ok=True)
        t0 = time.time()
        while not RESULT.exists():
            if time.time() - t0 > 900:
                sys.exit("timeout waiting for /tmp/cdp_mcp_result.json")
            time.sleep(0.05)
        raw = RESULT.read_text()
        RESULT.unlink()
        if "attach" in meta.get("file", ""):
            ATTACH.write_text(raw)
            print("ATTACH_JSON " + raw, flush=True)
        subprocess.check_call([sys.executable, str(DRAIN), str(cdir), "advance"])


if __name__ == "__main__":
    main()
