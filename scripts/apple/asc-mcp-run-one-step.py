#!/usr/bin/env python3
"""Write /tmp/asc_mcp_step.json for agent browser_cdp (one-file OR review-video substep)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
mode = sys.argv[1] if len(sys.argv) > 1 else "onefile"

if mode == "onefile":
    import subprocess

    fi = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    si = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    out = subprocess.check_output(
        [sys.executable, str(ROOT / "scripts/apple/asc-cdp-emit-one-file-step.py"), "09a3ac", str(fi), str(si)],
        text=True,
    )
    Path("/tmp/asc_mcp_step.json").write_text(out)
    data = json.loads(out)
    print(json.dumps({"mode": "onefile", "file_i": fi, "step_i": si, "method": data["method"], "expr_len": len(data["params"].get("expression", ""))}))
elif mode == "review":
    subprocess = __import__("subprocess")
    subprocess.run([sys.executable, str(ROOT / "scripts/apple/asc-review-video-cdp-exec-loop.py"), "prepare"], check=True)
    inv = json.loads(Path("/tmp/cdp_mcp_invoke.json").read_text())
    Path("/tmp/asc_mcp_step.json").write_text(json.dumps(inv))
    idx = int(Path("/tmp/cdp_drain_idx.txt").read_text().strip() or "0")
    print(json.dumps({"mode": "review", "index": idx, "expr_len": len(inv["params"]["expression"])}))
else:
    sys.exit("usage: asc-mcp-run-one-step.py onefile <file_i> <step_i> | review")
