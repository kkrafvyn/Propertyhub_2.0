#!/usr/bin/env python3
"""Serve Runtime.evaluate expression bodies from asc-cdp-one-file-step.py."""
import json
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/apple/asc-cdp-one-file-step.py"
VIEW = sys.argv[1] if len(sys.argv) > 1 else "09a3ac"
HOST = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8765


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        parsed = urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) != 3 or parts[0] != "step":
            self.send_error(404)
            return
        try:
            fi, si = int(parts[1]), int(parts[2])
        except ValueError:
            self.send_error(400)
            return
        r = subprocess.run(
            ["python3", str(SCRIPT), VIEW, str(fi), str(si)],
            capture_output=True,
            text=True,
        )
        if r.returncode != 0:
            self.send_error(500, r.stderr or "step failed")
            return
        payload = json.loads(r.stdout)
        body = payload["params"]["expression"].encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    httpd = HTTPServer((HOST, PORT), Handler)
    print(json.dumps({"ok": True, "host": HOST, "port": PORT}), flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
