#!/usr/bin/env bash
# Steps 1-2: prepare invoke; print metadata for logging (agent runs browser_cdp + mark-done).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
python3 scripts/apple/asc-cdp-mcp-run-one.py
python3 scripts/apple/asc-cdp-mcp-runner.py current
