#!/bin/bash
# Background driver: prepare /tmp/asc-cdp-payload.json and emit AGENT_LOOP_TICK for each remaining queue step.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
PURPOSE="asc-cdp"
while python3 scripts/apple/asc-cdp-mcp-runner.py current | grep -q '"done": false'; do
  bash scripts/apple/asc-cdp-run-step.sh >/dev/null
  META=$(python3 scripts/apple/asc-cdp-mcp-run-one.py 2>/dev/null | tail -1 || true)
  echo "AGENT_LOOP_TICK_${PURPOSE} {\"prompt\":\"ASC CDP step: call cursor-ide-browser browser_cdp with the exact JSON object in /tmp/asc-cdp-payload.json (viewId bba7e1). On success run: cd ${ROOT} && python3 scripts/apple/asc-cdp-mcp-runner.py mark-done && python3 scripts/apple/asc-inbrowser-progress.mjs status 2>/dev/null || python3 scripts/apple/asc-cdp-step.py status. On upload step (awaitPromise) log full result JSON. On error stop.\",\"meta\":${META:-null}}"
  sleep 8
done
echo "AGENT_LOOP_TICK_${PURPOSE} {\"prompt\":\"ASC CDP queue complete. browser_snapshot media manager and report screenshot/preview counts.\",\"done\":true}"
