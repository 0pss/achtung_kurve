"""
Local dev server for testing the Kurve game exactly as it will be served
by GitHub Pages: plain static files, no backend logic, no templating.

Usage:
    pip install flask --break-system-packages
    python server.py
    -> open http://127.0.0.1:5000

This intentionally does NOT use render_template or inject anything dynamic,
so behavior here matches GitHub Pages 1:1. If it works here, it works there.
"""

import os
from flask import Flask, send_from_directory

# The static site root is the parent directory of this file (kurve/),
# i.e. where index.html, css/, and js/ live.
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

app = Flask(__name__, static_folder=None)


@app.route("/")
def serve_index():
    return send_from_directory(ROOT_DIR, "index.html")


@app.route("/<path:filename>")
def serve_static_file(filename):
    return send_from_directory(ROOT_DIR, filename)


if __name__ == "__main__":
    print(f"Serving {ROOT_DIR} at http://127.0.0.1:5000")
    # debug=False: avoids the reloader spawning a second watchdog process,
    # which keeps this simple for local testing. Flip to True if you want
    # auto-reload on file changes while developing.
    app.run(host="127.0.0.1", port=5000, debug=False)
