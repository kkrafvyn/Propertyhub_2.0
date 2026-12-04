#!/bin/bash
# Resume ASC one-file upload drain (browser tab on Workspace iPhone Media Manager).
# Pass current Simple Browser viewId to drain scripts, e.g. VIEW_ID=2d0556 bash asc-cdp-one-file-resume.sh
# Agent loop: prepare -> browser_cdp(cooper-out.json) -> finish with CDP JSON on stdin.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
if [[ -n "${VIEW_ID:-}" ]]; then
  echo "$VIEW_ID" > .asc-cdp-run/browser-view-id.txt
fi
if [[ "${FORCE_INIT:-}" == 1 ]] || [[ ! -f .asc-cdp-run/cdp-queue-pointer.txt ]] || [[ -z "$(ls -A .asc-cdp-run/cdp-queue 2>/dev/null)" ]]; then
  python3 scripts/apple/asc-cdp-one-file-init-mcp-queue.py >/dev/null 2>&1 || true
fi
if ! pgrep -f asc-cdp-mcp-coprocessor.py >/dev/null; then
  python3 scripts/apple/asc-cdp-mcp-coprocessor.py >> .asc-cdp-run/coprocessor.log 2>&1 &
fi
if ! pgrep -f asc-cdp-one-file-sync-drain.py >/dev/null; then
  python3 scripts/apple/asc-cdp-one-file-sync-drain.py >> .asc-cdp-run/sync-drain.log 2>&1 &
fi
echo "Queue pointer: $(cat .asc-cdp-run/cdp-queue-pointer.txt 2>/dev/null || echo 0)"
echo "Run until .asc-cdp-run/DRAIN_DONE exists."
