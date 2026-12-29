"""Start a built executable and check that it serves the app (browser mode) and, on Windows, that its own window
reaches Python. Used by the release workflow on every system.

Usage: python packaging/smoke_test.py dist/modern-md-editor
"""
import ctypes
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

exe = Path(sys.argv[1]).resolve()


def check_window(repo, env):
    """Open the app as a user does and look at the screen: the title bar has the app's colour, not the one of Windows."""
    from PIL import ImageGrab  # pip install pillow
    from ctypes import wintypes
    user = ctypes.windll.user32
    user.FindWindowW.restype = wintypes.HWND
    user.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, *[ctypes.c_int] * 4, wintypes.UINT]
    p = subprocess.Popen([str(exe), str(repo)], env=env)
    try:
        hwnd = None
        for _ in range(60):
            hwnd = user.FindWindowW(None, f"{repo.name} - Modern MD Editor")
            if hwnd:
                break
            time.sleep(1)
        assert hwnd, "no window titled like the open folder"
        user.SetWindowPos(hwnd, -1, 20, 20, 1000, 700, 0x40)  # on top, so nothing covers it
        time.sleep(8)  # the page loads and reports its colours
        shot = ImageGrab.grab(bbox=(20, 20, 1020, 720))
        shot.save(exe.parent / "window.png")
        seen = shot.getpixel((500, 14))[:3]
        print("Title bar colour:", seen, "Windows build", sys.getwindowsversion().build)
        assert all(abs(a - b) <= 4 for a, b in zip(seen, (0xF4, 0xF3, 0xEE))), f"title bar has another colour: {seen}"
    finally:
        subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as root:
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
        base = url.split("/static/")[0]
        html = urllib.request.urlopen(url, timeout=20).read().decode()
        assert "Modern MD Editor" in html, "page not served"
        for path in ("/static/app.js", "/static/editor.js", "/static/mermaid.js", "/static/fonts/literata-latin-wght-normal.woff2"):
            assert urllib.request.urlopen(base + path, timeout=20).status == 200, path
        req = urllib.request.Request(base + "/api/files?repo=demo", headers={"X-Token": token})
        assert "README.md" in urllib.request.urlopen(req, timeout=20).read().decode(), "file list wrong"
        print("Smoke test passed:", exe.name)
    finally:
        if os.name == "nt":  # a one-file exe is two processes: stop both, or the server keeps the port
            subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True)
        else:
            p.terminate()
        p.wait(timeout=20)
    if os.name == "nt":  # the Windows file opens its own window: the page must list the repo and file through Python
        out = Path(root) / "self-test.json"
        env = {**os.environ, "MDE_CONFIG_DIR": str(Path(root) / "config")}
        subprocess.run([str(exe), root, "--self-test", str(out)], env=env, timeout=120)
        seen = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}
        assert seen.get("ok") and seen.get("protocol") == "file:", f"window self-test failed: {seen}"
        print("Window self-test passed:", seen)
        check_window(repo, env)
