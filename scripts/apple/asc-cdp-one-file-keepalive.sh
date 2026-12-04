#!/bin/bash
# Restart coprocessor / sync-drain if they exit (queue drain handoff).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
while true; do
  if ! pgrep -f asc-cdp-mcp-coprocessor.py >/dev/null; then
    python3 scripts/apple/asc-cdp-mcp-coprocessor.py >> .asc-cdp-run/coprocessor.log 2>&1 &
  fi
  if ! pgrep -f asc-cdp-one-file-sync-drain.py >/dev/null; then
    python3 scripts/apple/asc-cdp-one-file-sync-drain.py >> .asc-cdp-run/sync-drain.log 2>&1 &
  fi
  sleep 2
done
