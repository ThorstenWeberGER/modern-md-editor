"""Compile a one-file executable of the app with Nuitka for the system this runs on (Windows, macOS or Linux).

Usage: pip install nuitka zstandard && python packaging/build_exe.py
Writes dist/modern-md-editor (modern-md-editor.exe on Windows). Needs a C compiler: MSVC on Windows (Nuitka can
download MinGW instead), Xcode command line tools on macOS, gcc and patchelf on Linux. Nuitka cannot build for
another system, so the release workflow runs this once on each system.
On Windows, install pywebview first (pip install pywebview): the file then opens its own window and no console.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
NAME = "modern-md-editor.exe" if os.name == "nt" else "modern-md-editor"
try:
    import webview  # noqa: F401  (bundled when installed: the app then opens its own window)
    window = True
except ImportError:
    window = False
    print("pywebview is not installed: this build runs in the browser only.")
subprocess.run([
    sys.executable, "-m", "nuitka", "--onefile", "--assume-yes-for-downloads",
    *(["--enable-plugin=pywebview"] if window else []),
    *(["--windows-console-mode=disable"] if window and os.name == "nt" else []),  # own window, no console
    *([f"--windows-icon-from-ico={ROOT / 'static' / 'icon.ico'}"] if os.name == "nt" else []),
    f"--include-data-dir={ROOT / 'static'}=static",
    f"--output-dir={BUILD}", f"--output-filename={NAME}", str(ROOT / "md_editor.py"),
], check=True)
exe = ROOT / "dist" / NAME
exe.parent.mkdir(exist_ok=True)
shutil.copy2(BUILD / NAME, exe)
print(f"Built {exe} ({exe.stat().st_size // 1024} KB)")
