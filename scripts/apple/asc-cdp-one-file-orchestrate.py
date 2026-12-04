#!/usr/bin/env python3
"""Prepare small browser_cdp invokes from manifest steps (split large expressions)."""
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path("/Users/macpro/Desktop/propertyhub/Propertyhub_2.0")
MANIFEST = json.loads((ROOT / ".asc-cdp-run/one-file/manifest.json").read_text())
PAIRS = []
for fi, e in enumerate(MANIFEST):
    for si in range(len(e["files"]) + 1):
        PAIRS.append((fi, si))

PROGRESS = Path("/tmp/cdp-progress.txt")
SUB = Path("/tmp/cdp-sub-progress.txt")
QUEUE = Path("/tmp/cdp-sub-queue.json")
PENDING = Path("/tmp/pending_cdp.json")
NEXT = Path("/tmp/next_cdp_invoke.json")
RESULT = Path("/tmp/next_cdp_result.json")
UPLOAD_LOG = Path("/tmp/upload-log.jsonl")
EXPR_CHUNK = 6000


def emit(fi, si):
    subprocess.run(
        [
            "python3",
            str(ROOT / "scripts/apple/asc-cdp-emit-one-file-step.py"),
            "09a3ac",
            str(fi),
            str(si),
        ],
        check=True,
        stdout=PENDING.open("w"),
    )
    return json.loads(PENDING.read_text())


def split_expression(payload):
    expr = payload["params"]["expression"]
    if len(expr) <= 9000:
        return [payload]
    parts = [expr[i : i + EXPR_CHUNK] for i in range(0, len(expr), EXPR_CHUNK)]
    steps = []
    view = payload["viewId"]
    for i, p in enumerate(parts):
        esc = json.dumps(p)
        js = (
            f"(function(){{window.__expr={esc};return window.__expr.length;}})()"
            if i == 0
            else f"(function(){{window.__expr+={esc};return window.__expr.length;}})()"
        )
        steps.append(
            {
                "viewId": view,
                "method": "Runtime.evaluate",
                "params": {"expression": js, "returnByValue": True},
            }
        )
    tail_params = {
        "expression": "(function(){return eval(window.__expr);})()",
        "returnByValue": payload["params"].get("returnByValue", True),
    }
    if payload["params"].get("awaitPromise"):
        tail_params["awaitPromise"] = True
    steps.append(
        {
            "viewId": view,
            "method": "Runtime.evaluate",
            "params": tail_params,
        }
    )
    return steps


def ensure_queue():
    if QUEUE.exists() and SUB.exists():
        return
    g = int(PROGRESS.read_text().strip() or "0")
    if g >= len(PAIRS):
        return
    fi, si = PAIRS[g]
    payload = emit(fi, si)
    steps = split_expression(payload)
    QUEUE.write_text(json.dumps(steps))
    SUB.write_text("0")


def cmd_prepare():
    ensure_queue()
    g = int(PROGRESS.read_text().strip() or "0")
    if g >= len(PAIRS):
        print(json.dumps({"done": True, "g": g}))
        return
    steps = json.loads(QUEUE.read_text())
    si = int(SUB.read_text().strip() or "0")
    if si >= len(steps):
        PROGRESS.write_text(str(g + 1))
        QUEUE.unlink(missing_ok=True)
        SUB.unlink(missing_ok=True)
        cmd_prepare()
        return
    invoke = steps[si]
    NEXT.write_text(json.dumps(invoke, separators=(",", ":")))
    RESULT.unlink(missing_ok=True)
    fi, st = PAIRS[g]
    upload = st == len(MANIFEST[fi]["files"]) and si == len(steps) - 1
    print(
        json.dumps(
            {
                "done": False,
                "g": g,
                "file_i": fi,
                "step_i": st,
                "sub": si,
                "sub_total": len(steps),
                "upload": upload,
                "expr_len": len(invoke.get("params", {}).get("expression", "")),
                "awaitPromise": invoke.get("params", {}).get("awaitPromise", False),
            }
        )
    )


def cmd_finish():
    g = int(PROGRESS.read_text().strip() or "0")
    fi, st = PAIRS[g] if g < len(PAIRS) else (None, None)
    raw = RESULT.read_text()
    steps = json.loads(QUEUE.read_text())
    si = int(SUB.read_text().strip() or "0")
    upload = (
        fi is not None
        and st == len(MANIFEST[fi]["files"])
        and si == len(steps) - 1
    )
    if upload:
        with UPLOAD_LOG.open("a") as f:
            f.write(json.dumps({"g": g, "file_i": fi, "result": raw}) + "\n")
    si += 1
    if si >= len(steps):
        Path("/tmp/cdp-results").mkdir(exist_ok=True)
        (Path("/tmp/cdp-results") / f"{g:03d}.json").write_text(raw)
        PROGRESS.write_text(str(g + 1))
        QUEUE.unlink(missing_ok=True)
        SUB.unlink(missing_ok=True)
    else:
        SUB.write_text(str(si))
    print(json.dumps({"advanced": True, "upload_logged": upload}))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "prepare"
    if cmd == "prepare":
        cmd_prepare()
    elif cmd == "finish":
        cmd_finish()
    else:
        sys.exit("prepare|finish")
