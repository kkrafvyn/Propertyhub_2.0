#!/bin/bash
# Waits for agent to write .asc-cdp-run/_mcp_result.json after each prepare.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
DONE=".asc-cdp-run/DRAIN_DONE"
RESULT=".asc-cdp-run/_mcp_result.json"
STEP=".asc-cdp-run/drain-driver-step.txt"
LOG=".asc-cdp-run/drain-driver.log"
max="${1:-200}"
n=0
: > "$LOG"
while [[ $n -lt $max ]] && [[ ! -f "$DONE" ]]; do
  n=$((n + 1))
  echo "$n" > "$STEP"
  rm -f "$RESULT"
  meta=$(python3 scripts/apple/asc-cdp-one-file-cooper-step.py prepare) || true
  echo "$(date -u +%H:%M:%S) step=$n meta=$meta" >> "$LOG"
  if echo "$meta" | grep -q '"done"'; then
    echo "$meta"
    exit 0
  fi
  if ! echo "$meta" | grep -q '"need_cdp"'; then
    echo "$meta" >&2
    exit 1
  fi
  t0=$(date +%s)
  while [[ ! -f "$RESULT" ]]; do
    if [[ -f "$DONE" ]]; then exit 0; fi
    if (( $(date +%s) - t0 > 900 )); then
      echo "timeout waiting for _mcp_result.json at step $n" >&2
      exit 1
    fi
    sleep 0.1
  done
  python3 scripts/apple/asc-cdp-one-file-cooper-step.py finish >> "$LOG" 2>&1
  if (( n % 20 == 0 )); then
    ptr=$(cat .asc-cdp-run/cdp-queue-pointer.txt 2>/dev/null || echo '?')
    echo "PROGRESS step=$n ptr=$ptr" | tee -a "$LOG"
  fi
done
if [[ -f "$DONE" ]]; then
  echo '{"done":true,"steps":'"$n"'}'
else
  echo '{"done":false,"steps":'"$n"'}'
fi
