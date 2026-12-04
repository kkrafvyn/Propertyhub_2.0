#!/usr/bin/env python3
"""One CDP payload: browser loops plan, each step via HTTP -> asc-cdp-one-file-step.py."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8765

plan = json.loads(PLAN.read_text())
plan_js = json.dumps(plan)
expression = f"""(async () => {{
  const plan = {plan_js};
  const uploads = [];
  for (const pair of plan) {{
    const fi = pair[0], si = pair[1];
    const expr = await (await fetch('http://127.0.0.1:{PORT}/step/' + fi + '/' + si)).text();
    const v = await eval(expr);
    if (v && typeof v === 'object' && v.shots) uploads.push(v);
  }}
  const t = document.body.innerText;
  return {{
    ok: true,
    uploads,
    shots: (t.match(/(\\d+) of (\\d+) App Screenshots/) || []).slice(0, 2).join(' of ') || null,
    shotsLabel: t.match(/(\\d+ of \\d+ App Screenshots)/)?.[0] || null
  }};
}})()"""

out = {
    "viewId": VIEW,
    "method": "Runtime.evaluate",
    "params": {"expression": expression, "returnByValue": True, "awaitPromise": True},
}
print(json.dumps(out, separators=(",", ":")))
