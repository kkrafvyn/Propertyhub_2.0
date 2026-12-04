#!/bin/bash
# One CDP substep: prepare -> (agent: browser_cdp on /tmp/cdp_mcp_invoke.json -> /tmp/cdp_mcp_result.json) -> finalize
set -euo pipefail
python3 /tmp/cdp_drain_batch.py prepare
echo "Run browser_cdp viewId 09a3ac with JSON from /tmp/cdp_mcp_invoke.json; save full response to /tmp/cdp_mcp_result.json"
python3 /tmp/cdp_drain_batch.py wait 900
python3 /tmp/cdp_drain_batch.py finalize
