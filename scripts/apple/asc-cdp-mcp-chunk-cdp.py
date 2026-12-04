#!/usr/bin/env python3
"""Print browser_cdp JSON for mega-chunk index (for agent CallDynamicTool)."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CHUNKS = ROOT / ".asc-cdp-run/mega-chunks"


def main():
    i = int(sys.argv[1])
    path = CHUNKS / f"chunk-{i:03d}.json"
    payload = json.loads(path.read_text())
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
