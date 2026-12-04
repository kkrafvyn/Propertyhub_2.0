#!/bin/bash
# Prepare one drain step: batch-invoke + write mcp-call.json. Prints meta JSON.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
CUR=$(python3 scripts/apple/asc-cdp-mcp-runner.py current)
if echo "$CUR" | grep -q '"done": true'; then
  echo "$CUR"
  exit 0
fi
META=$(python3 scripts/apple/asc-cdp-mcp-batch-invoke.py)
python3 scripts/apple/asc-cdp-mcp-cdp-args.py .asc-cdp-run/cdp-invoke.json > .asc-cdp-run/mcp-call.json
echo "$META"
