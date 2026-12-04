#!/usr/bin/env bash
# One queue step: run-one -> wrap -> print meta (agent calls browser_cdp on /tmp/asc-cdp-mcp-call.json then mark-done)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
python3 scripts/apple/asc-cdp-mcp-run-one.py >/dev/null
python3 scripts/apple/asc-cdp-mcp-wrap.py .asc-cdp-run/cdp-invoke.json /tmp/asc-cdp-mcp-call.json >/dev/null
python3 scripts/apple/asc-cdp-mcp-runner.py current
