#!/bin/bash
# Emit CDP payload path + metadata for the current queue step (agent calls browser_cdp, then mark-done).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
python3 scripts/apple/asc-cdp-mcp-run-one.py
python3 -c "import json; print(json.dumps(json.load(open('.asc-cdp-run/cdp-invoke.json'))))" > /tmp/asc-cdp-payload.json
wc -c /tmp/asc-cdp-payload.json | awk '{print "payloadBytes="$1}'
