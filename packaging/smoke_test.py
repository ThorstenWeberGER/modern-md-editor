"""Start a built executable and check that it serves the app. Used by the release workflow on every system.

Usage: python packaging/smoke_test.py dist/modern-md-editor
"""
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

exe = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory() as root:
    repo = Path(root) / "demo"
    repo.mkdir()
    subprocess.run(["git", "init", "-q", str(repo)], check=True)
    (repo / "README.md").write_text("# Demo\n", encoding="utf-8")
    subprocess.run(["git", "-C", str(repo), "add", "README.md"], check=True)
    p = subprocess.Popen([str(exe), root, "--no-browser", "--port", "8780"], stdout=subprocess.PIPE, text=True)
    try:
        url = None
        for line in p.stdout:
            if line.startswith("Open:"):
                url = line.split("Open:")[1].strip()
                break
        assert url, "no start-up URL printed"
        token = url.split("t=")[1]
        html = urllib.request.urlopen(url, timeout=20).read().decode()
        assert "Modern MD Editor" in html, "page not served"
        for path in ("/static/app.js", "/static/editor.js", "/static/fonts/literata-latin-wght-normal.woff2"):
            assert urllib.request.urlopen(url.split("/?")[0] + path, timeout=20).status == 200, path
        req = urllib.request.Request(url.split("/?")[0] + "/api/files?repo=demo", headers={"X-Token": token})
        assert "README.md" in urllib.request.urlopen(req, timeout=20).read().decode(), "file list wrong"
        print("Smoke test passed:", exe.name)
    finally:
        p.terminate()
        p.wait(timeout=20)
