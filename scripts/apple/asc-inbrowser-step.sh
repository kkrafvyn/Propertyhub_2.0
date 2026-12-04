#!/bin/bash
# Print CDP params for one step (agent reads expression file separately when huge)
i=$(printf '%03d' "$1")
f="/tmp/asc-cdp-${i}.txt"
meta="/tmp/asc-cdp-${i}.meta.json"
if [[ ! -f "$f" ]]; then echo "missing $f"; exit 1; fi
echo "STEP=$1 SIZE=$(wc -c < "$f") AWAIT=$([[ -f "$meta" ]] && echo true || echo false)"
