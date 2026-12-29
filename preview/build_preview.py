#!/usr/bin/env python3
"""Build the hosted preview (a Claude artifact) from the real app files.

Usage: python preview/build_preview.py   -> writes preview/dist/
The preview uses the real static/ files plus preview-shim.js, which fakes the
local server (sample files, fake branches) and routes Ask AI to the
platform's `sample` capability. Publishing happens from a Claude chat, not here.
"""
from pathlib import Path
import re
import shutil

HERE = Path(__file__).resolve().parent
STATIC = HERE.parent / "static"
DIST = HERE / "dist"

shutil.rmtree(DIST, ignore_errors=True)
DIST.mkdir()
shutil.copy(STATIC / "editor.js", DIST / "editor.js")
shutil.copy(STATIC / "mermaid.js", DIST / "mermaid.js")
shutil.copytree(STATIC / "fonts", DIST / "fonts")
shutil.copy(STATIC / "app.css", DIST / "app.css")
shutil.copy(HERE / "preview-shim.js", DIST / "preview-shim.js")
shutil.copy(HERE.parent / "shared" / "prompt.js", DIST / "prompt.js")
shutil.copy(STATIC / "app.js", DIST / "app.js")  # the shim sets window.MDE_HOST, which app.js uses instead of the server

html = (STATIC / "index.html").read_text(encoding="utf-8").replace('<script src="desktop-shim.js"></script>\n', "")
html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n', "", html)  # the platform sets its own
html = html.replace("<title>Modern MD Editor</title>",
    '<title>Modern MD Editor (preview)</title>\n<meta name="claude:search" content="A Docs-style markdown editor with a repo and branch section, file list and Source Control panel (commit, push) on the left, a floating formatting toolbar, a slash menu, and an AI panel on the right where you discuss a highlighted passage in a thread and the assistant changes it when you ask, with a diff and undo. This is a preview with sample files: nothing is read from or saved to GitHub. Quiet warm-neutral styling. Similar to comment threads in Google Docs or Notion.">')
html = html.replace('<div class="app">', '<div class="preview">Preview with sample files. Save, Commit and Push only play along in this tab: nothing reaches disk or GitHub. Ask AI is live.</div>\n<div class="app">')
html = html.replace("</head>", "<style>body{display:flex;flex-direction:column}.preview{padding:6px 14px;background:#fff4d6;border-bottom:1px solid #ffc34d;font:13px/1.4 'Schibsted Grotesk',system-ui,sans-serif}.app{flex:1;min-height:0;height:auto}</style>\n</head>")
html = html.replace('<script src="app.js">', '<script src="prompt.js"></script>\n<script src="preview-shim.js"></script>\n<script src="app.js">')
(DIST / "index.html").write_text(html, encoding="utf-8")
print("Built", DIST, [p.name for p in sorted(DIST.iterdir())])
