#!/usr/bin/env bash
# Emit AGENT_LOOP_TICK_ORCH while /tmp/orch_manual_auto.py waits on MCP.
set -euo pipefail
while [[ ! -f /tmp/ORCH_DRAIN_DONE.json ]]; do
  if [[ -f /tmp/MCP_NEEDED && ! -f /tmp/ORCH_RESULT.json ]]; then
    meta=$(cat /tmp/MCP_NEEDED)
    echo "AGENT_LOOP_TICK_ORCH {\"prompt\":\"Orchestrator MCP: load FULL /tmp/ORCH_NEED.json (or python3 scripts/apple/orch_dump_need.py), CallDynamicTool cursor-ide-browser browser_cdp viewId 09a3ac, write complete JSON to /tmp/ORCH_RESULT.json and /tmp/next_cdp_result.json via Python. Stay on 6826415308 media-manager/iphone.\",\"meta\":${meta}}"
  fi
  sleep 0.15
done
echo "ORCH_DRAIN_COMPLETE"
