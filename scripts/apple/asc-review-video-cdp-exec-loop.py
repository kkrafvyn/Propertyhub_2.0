#!/usr/bin/env python3
"""
Execute review-video CDP substeps via file handshake (agent runs browser_cdp).

  python3 asc-review-video-cdp-exec-loop.py prepare   -> writes /tmp/cdp_mcp_invoke.json
  (agent: browser_cdp from invoke -> /tmp/cdp_mcp_result.json)
  python3 asc-review-video-cdp-exec-loop.py finalize

Uses /tmp/review_video_substeps.jsonl and /tmp/cdp_drain_batch.py logic inline.
"""
import json
import sys
from pathlib import Path

SUB = Path("/tmp/review_video_substeps.jsonl")
IDX = Path("/tmp/cdp_drain_idx.txt")
INVOKE = Path("/tmp/cdp_mcp_invoke.json")
RESULT = Path("/tmp/cdp_mcp_result.json")
ATTACH = Path("/tmp/review_video_attach_result.json")
SUMMARY = Path("/tmp/review_video_cdp_summary.json")


def prepare():
    if not IDX.exists():
        IDX.write_text("0")
    i = int(IDX.read_text().strip())
    lines = SUB.read_text().strip().split("\n")
    if i >= len(lines):
        SUMMARY.write_text(json.dumps({"done": True, "total": len(lines), "completed": i}))
        print(json.dumps({"done": True, "total": len(lines), "completed": i}))
        return
    row = json.loads(lines[i])
    INVOKE.write_text(json.dumps(row["cdp"]))
    print(
        json.dumps(
            {
                "done": False,
                "index": i,
                "total": len(lines),
                "file": row["file"],
                "part": row.get("part"),
                "attach": row.get("attach", False),
            }
        )
    )


def finalize():
    if not RESULT.exists():
        sys.exit("missing /tmp/cdp_mcp_result.json")
    i = int(IDX.read_text().strip())
    lines = SUB.read_text().strip().split("\n")
    row = json.loads(lines[i])
    raw = RESULT.read_text()
    RESULT.unlink()
    if row.get("attach") or "attach" in row.get("file", ""):
        ATTACH.write_text(raw)
        print("ATTACH_JSON " + raw, flush=True)
    IDX.write_text(str(i + 1))
    ni = i + 1
    if ni >= len(lines):
        SUMMARY.write_text(json.dumps({"done": True, "total": len(lines), "attachFile": str(ATTACH)}))
        print(json.dumps({"done": True, "total": len(lines)}))
    else:
        print(json.dumps({"advanced_to": ni}))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        prepare()
    elif cmd == "finalize":
        finalize()
    else:
        sys.exit("usage: prepare | finalize")
