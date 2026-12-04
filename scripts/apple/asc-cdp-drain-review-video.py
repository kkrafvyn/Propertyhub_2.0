#!/usr/bin/env python3
"""Print next CDP step path for review video upload (pointer in .tmp/asc-review-video-cdp/pointer.txt)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".tmp/asc-review-video-cdp-120k"
PTR = DIR / "pointer.txt"
MANIFEST = DIR / "manifest.json"

def read_ptr():
    return int(PTR.read_text().strip()) if PTR.exists() else 0

def write_ptr(n):
    PTR.write_text(str(n))

cmd = sys.argv[2] if len(sys.argv) > 2 else "next"
if cmd == "reset":
    write_ptr(0)
    print("reset")
    sys.exit(0)

manifest = json.loads(MANIFEST.read_text())
steps = manifest.get("steps") or []
# manifest from plan stores steps as file paths in separate manifest - read manifest.json from plan output
if isinstance(steps, int):
    steps = sorted(DIR.glob("step-*.json"), key=lambda p: p.name)

if not steps or isinstance(steps[0], str):
    steps = sorted(DIR.glob("step-*.json"), key=lambda p: p.name)

idx = read_ptr()
if idx >= len(steps):
    print(json.dumps({"done": True, "total": len(steps)}))
    sys.exit(0)

path = steps[idx] if isinstance(steps[idx], Path) else Path(steps[idx])
data = json.loads(path.read_text())
print(json.dumps({"done": False, "index": idx, "total": len(steps), "file": str(path), "method": data["method"], "params": data["params"]}))

if cmd == "advance":
    write_ptr(idx + 1)
