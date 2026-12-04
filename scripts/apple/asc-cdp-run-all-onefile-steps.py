#!/usr/bin/env python3
"""Run all one-file manifest CDP steps via Playwright over CDP (same tab as MCP viewId).

Requires CURSOR_BROWSER_WS. Falls back to printing step count if unset.
"""
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / ".asc-cdp-run/one-file/manifest.json"
EMIT = ROOT / "scripts/apple/asc-cdp-emit-one-file-step.py"
VIEW = os.environ.get("ASC_VIEW_ID", "09a3ac")
WS = os.environ.get("CURSOR_BROWSER_WS", "")


def load_step(fi: int, si: int):
    out = subprocess.check_output(
        [sys.executable, str(EMIT), VIEW, str(fi), str(si)], text=True
    )
    return json.loads(out)


def main():
    manifest = json.loads(MANIFEST.read_text())
    steps = []
    for fi, entry in enumerate(manifest):
        for si in range(len(entry["files"]) + 1):
            steps.append((fi, si))
    if not WS:
        print(json.dumps({"error": "CURSOR_BROWSER_WS unset", "steps": len(steps)}))
        return 1

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print(json.dumps({"error": "playwright not installed", "steps": len(steps)}))
        return 1

    uploads = []
    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp(WS)
        ctx = browser.contexts[0]
        page = next(
            (pg for pg in ctx.pages if "6826415308" in pg.url and "media-manager/iphone" in pg.url),
            ctx.pages[0] if ctx.pages else None,
        )
        if not page:
            print(json.dumps({"error": "no page"}))
            return 1
        for fi, si in steps:
            inv = load_step(fi, si)
            params = inv["params"]
            expr = params.get("expression", "")
            await_p = bool(params.get("awaitPromise"))
            result = page.evaluate(
                """async ({ expression, awaitPromise }) => {
                  const v = eval(expression);
                  return awaitPromise ? await v : v;
                }""",
                {"expression": expr, "awaitPromise": await_p},
            )
            if await_p:
                uploads.append({"file_i": fi, "step_i": si, "result": result})
            print(json.dumps({"file_i": fi, "step_i": si, "upload": await_p, "ok": True}), flush=True)
        browser.close()
    print(json.dumps({"done": True, "uploads": uploads, "steps": len(steps)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
