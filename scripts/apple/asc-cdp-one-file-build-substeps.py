#!/usr/bin/env python3
"""Build small CDP sub-steps (split gzip b64) for agent browser_cdp loop."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PLAN = ROOT / ".asc-cdp-run/one-file/step-plan.json"
STEP = ROOT / "scripts/apple/asc-cdp-one-file-step.py"
CDP_AT = ROOT / "scripts/apple/asc-cdp-one-file-cdp-at-seq.py"
OUT = ROOT / ".asc-cdp-run/one-file/substeps.jsonl"
VIEW = "09a3ac"
CHUNK = 7500

FINAL = (
    "(async function(){"
    "const b64=window.__ascB64;"
    "const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));"
    "const ds=new DecompressionStream('gzip');"
    "const stream=new Blob([bin]).stream().pipeThrough(ds);"
    "const expr=await new Response(stream).text();"
    "return eval(expr);"
    "})()"
)

plan = json.loads(PLAN.read_text())
rows = []
for seq, (fi, si) in enumerate(plan):
    r = subprocess.run(
        ["python3", str(CDP_AT), VIEW, str(seq)],
        capture_output=True,
        text=True,
    )
    payload = json.loads(r.stdout)
    expr = payload["params"]["expression"]
    upload = payload.get("upload", False)
    substeps = []
    if "const b64='" in expr:
        i = expr.index("const b64='") + len("const b64='")
        j = expr.index("';const bin")
        b64 = expr[i:j]
        parts = [b64[k : k + CHUNK] for k in range(0, len(b64), CHUNK)]
        substeps.append(
            f"(function(){{window.__ascB64='{parts[0]}';return {{init:true,len:{len(b64)}}};}})()"
        )
        for pi, part in enumerate(parts[1:], 1):
            substeps.append(
                f"(function(){{window.__ascB64+='{part}';return {{part:{pi}}};}})()"
            )
        substeps.append(FINAL)
    else:
        substeps.append(expr)
    for sub_i, sub_expr in enumerate(substeps):
        await_p = sub_expr == FINAL or (
            upload
            and sub_i == len(substeps) - 1
            and sub_expr.strip().startswith("(async")
        )
        if upload and len(substeps) == 1:
            r2 = subprocess.run(
                ["python3", str(STEP), VIEW, str(fi), str(si)],
                capture_output=True,
                text=True,
            )
            await_p = bool(json.loads(r2.stdout)["params"].get("awaitPromise"))
        rows.append(
            {
                "global": len(rows),
                "seq": seq,
                "fileIndex": fi,
                "stepIndex": si,
                "sub": sub_i,
                "upload": upload and sub_i == len(substeps) - 1,
                "cdp": {
                    "viewId": VIEW,
                    "method": "Runtime.evaluate",
                    "params": {
                        "expression": sub_expr,
                        "returnByValue": True,
                        "awaitPromise": await_p
                        or (sub_expr == FINAL),
                    },
                },
            }
        )

OUT.write_text("\n".join(json.dumps(r, separators=(",", ":")) for r in rows) + "\n")
print(json.dumps({"count": len(rows), "path": str(OUT)}))
