#!/usr/bin/env python3
"""Call mark-done N times."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / "scripts/apple/asc-cdp-mcp-runner.py"


def main():
    n = int(sys.argv[1])
    last = None
    for _ in range(n):
        last = subprocess.check_output([sys.executable, str(RUNNER), "mark-done"], cwd=ROOT, text=True)
    print(last or json.dumps({"marked": 0}))


if __name__ == "__main__":
    main()
