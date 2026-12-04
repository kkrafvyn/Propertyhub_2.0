#!/usr/bin/env bash
# Agent-side helper: wait for need, dump args path; agent calls browser_cdp and orch_write_result.py
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
sub=0
while [[ ! -f /tmp/ORCH_DRAIN_DONE.json ]]; do
  if [[ -f /tmp/ORCH_NEED.json && ! -f /tmp/ORCH_RESULT.json ]]; then
    sub=$((sub + 1))
    python3 scripts/apple/orch_dump_need.py > /tmp/_mcp_args.json
    meta=$(tail -1 /tmp/orch_drain.log 2>/dev/null || echo '{}')
    echo "SUBSTEP $sub meta=$meta"
    exit 0
  fi
  sleep 0.05
done
echo "DRAIN_DONE"
