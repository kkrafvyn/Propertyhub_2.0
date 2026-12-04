#!/usr/bin/env python3
"""One manifest step: emit pending_cdp.json and print meta (agent runs browser_cdp)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = json.loads((ROOT / ".asc-cdp-run/one-file/manifest.json").read_text())
PAIRS = []
for fi, e in enumerate(MANIFEST):
    for si in range(len(e["files"]) + 1):
        PAIRS.append((fi, si))

PROGRESS = Path("/tmp/cdp-progress.txt")
PENDING = Path("/tmp/pending_cdp.json")
RESULT = Path("/tmp/mcp_manifest_result.json")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        g = int(PROGRESS.read_text().strip() or "0")
        if g >= len(PAIRS):
            Path("/tmp/ORCH_DRAIN_DONE.json").write_text(
                json.dumps({"done": True, "g": g, "total": len(PAIRS)})
            )
            print(json.dumps({"done": True, "g": g}))
            return
        fi, si = PAIRS[g]
        subprocess.run(
            [
                sys.executable,
                str(ROOT / "scripts/apple/asc-cdp-emit-one-file-step.py"),
                "09a3ac",
                str(fi),
                str(si),
            ],
            check=True,
            stdout=PENDING.open("w"),
        )
        payload = json.loads(PENDING.read_text())
        upload = si == len(MANIFEST[fi]["files"])
        RESULT.unlink(missing_ok=True)
        print(
            json.dumps(
                {
                    "done": False,
                    "g": g,
                    "file_i": fi,
                    "step_i": si,
                    "upload": upload,
                    "awaitPromise": payload.get("params", {}).get("awaitPromise", False),
                    "bytes": len(PENDING.read_text()),
                }
            )
        )
    elif cmd == "finish":
        g = int(PROGRESS.read_text().strip() or "0")
        Path("/tmp/cdp-results").mkdir(exist_ok=True)
        raw = RESULT.read_text()
        (Path("/tmp/cdp-results") / f"{g:03d}.json").write_text(raw)
        if json.loads(PENDING.read_text()).get("params", {}).get("awaitPromise"):
            with Path("/tmp/upload-log.jsonl").open("a") as f:
                f.write(raw.strip() + "\n")
        PROGRESS.write_text(str(g + 1))
        print(json.dumps({"advanced": True, "g": g}))


if __name__ == "__main__":
    main()
