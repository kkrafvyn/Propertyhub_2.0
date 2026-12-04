#!/bin/bash
# Monitored loop: parent agent runs browser_cdp on /tmp/cdp_mcp_invoke.json -> /tmp/cdp_mcp_result.json
set -euo pipefail
DIR="${1:-/Users/macpro/Desktop/propertyhub/Propertyhub_2.0/.tmp/asc-review-video-cdp-120k}"
PY=python3
ROOT="/Users/macpro/Desktop/propertyhub/Propertyhub_2.0"
COOPER="$ROOT/scripts/apple/asc-review-video-mcp-cooper.py"
BATCH="$ROOT/scripts/apple/asc-review-video-cdp-exec-loop.py"

# Prefer 45k substeps if present
if [[ -f /tmp/review_video_substeps.jsonl ]]; then
  while true; do
    META=$($PY "$BATCH" prepare)
    echo "$META" | grep -q '"done": true' && { echo "AGENT_LOOP_DONE $META"; exit 0; }
    echo "AGENT_LOOP_TICK_REVIEW_VIDEO {\"prompt\":\"Run cursor-ide-browser browser_cdp viewId 09a3ac using exact JSON from /tmp/cdp_mcp_invoke.json; write full response to /tmp/cdp_mcp_result.json; then: python3 $BATCH finalize. If attach step, log full attach JSON. Stay on review submission URL.\",\"meta\":$META}"
    $PY "$BATCH" wait 900
    $PY "$BATCH" finalize
  done
else
  exec $PY "$COOPER" "$DIR"
fi
