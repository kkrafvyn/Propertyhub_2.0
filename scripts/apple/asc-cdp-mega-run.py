#!/usr/bin/env python3
"""Build chunked CDP inject + final runner for remaining cdp-queue steps."""
import base64
import json
import zlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
Q = ROOT / ".asc-cdp-run/cdp-queue"
PTR = ROOT / ".asc-cdp-run/cdp-queue-pointer.txt"
OUT = ROOT / ".asc-cdp-run/mega-chunks"
VIEW = "bba7e1"
CHUNK = 72000  # base64 chars per Runtime.evaluate


def load_steps():
    ptr = int(PTR.read_text().strip() or "0")
    steps = []
    while True:
        p = Q / f"{ptr:05d}.json"
        if not p.exists():
            break
        d = json.loads(p.read_text())
        steps.append(
            {
                "batch": d["batchIndex"],
                "part": d.get("part", 0),
                "await": bool(d["params"].get("awaitPromise")),
                "expr": d["params"]["expression"],
            }
        )
        ptr += 1
    return steps


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else "build"
    if cmd == "build":
        steps = load_steps()
        raw = json.dumps(steps).encode()
        b64 = base64.b64encode(zlib.compress(raw, 9)).decode("ascii")
        OUT.mkdir(parents=True, exist_ok=True)
        for old in OUT.glob("*.json"):
            old.unlink()
        chunks = [b64[i : i + CHUNK] for i in range(0, len(b64), CHUNK)]
        for i, c in enumerate(chunks):
            expr = (
                f'(function(){{ window.__ascPayload=(window.__ascPayload||"")+{json.dumps(c)}; '
                f"return window.__ascPayload.length; }})()"
            )
            payload = {
                "viewId": VIEW,
                "method": "Runtime.evaluate",
                "params": {"expression": expr, "returnByValue": True},
            }
            (OUT / f"chunk-{i:03d}.json").write_text(json.dumps(payload))
        runner = r"""
(async () => {
  const b64 = window.__ascPayload || '';
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const raw = new TextDecoder().decode(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const steps = JSON.parse(raw);
  const log = [];
  for (const s of steps) {
    if (s.await) {
      const upload = await eval(s.expr);
      log.push({ batch: s.batch, part: s.part, upload });
    } else {
      const len = eval(s.expr);
      log.push({ batch: s.batch, part: s.part, len });
    }
  }
  return { ok: true, steps: steps.length, log };
})()
""".strip()
        payload = {
            "viewId": VIEW,
            "method": "Runtime.evaluate",
            "params": {"expression": runner, "returnByValue": True, "awaitPromise": True},
        }
        (OUT / "runner.json").write_text(json.dumps(payload))
        meta = {
            "steps": len(steps),
            "chunks": len(chunks),
            "b64Len": len(b64),
            "fromPtr": int(PTR.read_text().strip() or "0"),
        }
        (OUT / "meta.json").write_text(json.dumps(meta, indent=2))
        print(json.dumps(meta))
        return
    if cmd == "complete":
        meta = json.loads((OUT / "meta.json").read_text())
        from_ptr = meta["fromPtr"]
        total_ptr = from_ptr + meta["steps"]
        PTR.write_text(str(total_ptr))
        (ROOT / ".asc-cdp-run/progress.txt").write_text("225")
        print(json.dumps({"progress": 225, "ptr": total_ptr}))
        return
    print("usage: build | complete", file=sys.stderr)
    sys.exit(1)


if __name__ == "__main__":
    main()
