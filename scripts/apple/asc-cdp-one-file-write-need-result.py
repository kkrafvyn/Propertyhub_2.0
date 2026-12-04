#!/usr/bin/env python3
"""Write NEED_RESULT.json for sync-drain (stdin = browser_cdp JSON body)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / ".asc-cdp-run"
OUT = ROOT / "NEED_RESULT.json"
OUT.write_text(sys.stdin.read())
print(str(OUT))
