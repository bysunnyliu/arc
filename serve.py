"""Local server for the arc web app.

Same as `python -m http.server`, but tells the browser not to cache files,
so an edited page always loads fresh (no Ctrl+Shift+R needed).

    python serve.py          -> http://127.0.0.1:5173
    python serve.py 5174     -> another port
"""
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    print(f"arc running at http://127.0.0.1:{port}  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCache).serve_forever()
