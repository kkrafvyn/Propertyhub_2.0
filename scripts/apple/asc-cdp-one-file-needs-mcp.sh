#!/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
RUN="$ROOT/.asc-cdp-run"
if [[ -f "$RUN/DRAIN_DONE" ]]; then echo '{"status":"done"}'; exit 0; fi
if [[ -f "$RUN/_mcp_result.json" ]]; then echo '{"status":"busy"}'; exit 0; fi
if [[ ! -f "$RUN/_mcp_args.json" ]]; then echo '{"status":"wait"}'; exit 0; fi
python3 "$ROOT/scripts/apple/asc-cdp-mcp-cdp-args.py" "$RUN/_mcp_args.json"
