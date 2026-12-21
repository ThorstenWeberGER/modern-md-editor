"""Build a one-file executable of the app for the system this runs on (Windows, macOS or Linux).

Usage: pip install pyinstaller && python packaging/build_exe.py
Writes dist/modern-md-editor (modern-md-editor.exe on Windows). PyInstaller cannot build for another
system, so the release workflow runs this once on each system.
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
subprocess.run([
    sys.executable, "-m", "PyInstaller", "--onefile", "--noconfirm", "--name", "modern-md-editor",
    "--add-data", f"{ROOT / 'static'}{os.pathsep}static",
    "--distpath", str(ROOT / "dist"), "--workpath", str(BUILD), "--specpath", str(BUILD),
    "--log-level", "WARN", str(ROOT / "md_editor.py"),
], check=True)
exe = ROOT / "dist" / ("modern-md-editor.exe" if os.name == "nt" else "modern-md-editor")
print(f"Built {exe} ({exe.stat().st_size // 1024} KB)")
