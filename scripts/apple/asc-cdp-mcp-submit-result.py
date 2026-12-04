#!/usr/bin/env python3
"""Write AGENT_RESULT.json from stdin or argv."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
OUT = ROOT / "AGENT_RESULT.json"


def main():
    raw = sys.argv[1] if len(sys.argv) > 1 else sys.stdin.read()
    json.loads(raw)  # validate
    OUT.write_text(raw)
    print(str(OUT))


if __name__ == "__main__":
    main()
