#!/usr/bin/env python3
import json
import sys
from pathlib import Path

body = json.loads(sys.stdin.read())
raw = json.dumps(body)
Path("/tmp/ORCH_RESULT.json").write_text(raw)
Path("/tmp/next_cdp_result.json").write_text(raw)
print(json.dumps({"ok": True, "bytes": len(raw)}))
