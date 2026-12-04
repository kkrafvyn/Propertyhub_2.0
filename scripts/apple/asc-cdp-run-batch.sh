#!/bin/bash
# Prepare one CDP invoke payload for the current progress index (agent calls browser_cdp with cdp-invoke.json).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
python3 scripts/apple/asc-cdp-step.py next >/dev/null
PARTS=$(python3 scripts/apple/asc-cdp-step.py meta | python3 -c "import sys,json; print(json.load(sys.stdin)['parts'])")
for ((p=0; p<PARTS; p++)); do
  python3 scripts/apple/asc-cdp-step.py invoke "$p"
  echo "INVOKE part=$p file=$ROOT/.asc-cdp-run/cdp-invoke.json"
done
python3 scripts/apple/asc-cdp-step.py advance >/dev/null
python3 scripts/apple/asc-cdp-step.py status
