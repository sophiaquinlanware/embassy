#!/usr/bin/env python3
"""The Embassy preview server.

Serves the site on this computer only, and lets arrange.html save a new
order for the gallery pictures:

    python3 tools/serve.py 4190

Saving rewrites media.js (same pictures, new order), then commits and pushes
that one file so the order is kept on GitHub too.
"""
import json
import re
import subprocess
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIST = ROOT / "media.js"
HEAD = ("// The photos and films in the gallery, in the order they appear.\n"
        "// Reorder them by dragging at arrange.html, or move the lines around.\n"
        "window.EMBASSY_MEDIA = ")


def current():
    found = re.search(r"=\s*(\[.*\])\s*;", LIST.read_text(), re.S)
    return json.loads(found.group(1)) if found else []


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, timeout=60)


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")      # always show the latest files
        super().end_headers()

    def reply(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        port = self.server.server_address[1]
        allowed = {f"http://localhost:{port}", f"http://127.0.0.1:{port}"}
        if self.path != "/save-order" or self.headers.get("Origin") not in allowed:
            return self.reply(403, {"ok": False, "error": "not allowed"})
        try:
            size = int(self.headers.get("Content-Length", "0"))
            order = json.loads(self.rfile.read(min(size, 100_000)))
        except (ValueError, json.JSONDecodeError):
            return self.reply(400, {"ok": False, "error": "could not read the order"})
        items = {item["src"]: item for item in current()}
        # Only a reshuffle of the pictures already listed is accepted.
        if not isinstance(order, list) or sorted(map(str, order)) != sorted(items):
            return self.reply(400, {"ok": False, "error": "the pictures have changed; reload the page"})
        LIST.write_text(HEAD + json.dumps([items[src] for src in order], indent=2) + ";\n")
        pushed = False
        if git("diff", "--quiet", "--", "media.js").returncode != 0:
            git("add", "media.js")
            done = git("commit", "-m", "Reorder the gallery pictures", "--", "media.js")
            pushed = done.returncode == 0 and git("push").returncode == 0
        else:
            pushed = True
        self.reply(200, {"ok": True, "pushed": pushed})


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4190
    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(ROOT)))
    print(f"Embassy is at http://localhost:{port}/  (arrange pictures at /arrange.html)")
    server.serve_forever()
