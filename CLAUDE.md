# Modern MD Editor: working rules

A markdown editor for Git repos and plain folders with an AI panel. Three ways to run it: local app (`md_editor.py`), executables (Nuitka) and a VS Code plugin (`vscode/`). Read `SPEC.md` first.

## Rules
- **Spec first.** Change `SPEC.md` before code. Stay inside the spec. Update `SPEC.md` and `README.md` with every change.
- **Ask before building** when the request is ambiguous. Offer at most 3 options and recommend one.
- **Right-size.** No enterprise over-engineering.
- **Security rules in `SPEC.md` ("Rules") are fixed.** Do not loosen them (token, localhost only, path checks, no overwrite of other branches, keys never sent to the page) without the owner's say.
- The server stays Python standard library only. The desktop window is the one exception: it needs `pywebview` (optional; without it the app falls back to the browser). The plugin has no runtime dependencies besides VS Code.
- **One app, four hosts.** `static/` is shared. The desktop window (`static/desktop-shim.js`), the preview (`preview/preview-shim.js`) and the plugin (`vscode/webview-shim.js`) replace the server through `window.MDE_HOST`. Paths in `static/index.html` and `static/app.css` are relative, so the page also works when loaded as a file. The prompt lives in `md_editor.py` and `shared/prompt.js`; keep them identical (a test checks it).

- **Versions:** raise `__version__` in `md_editor.py` and `version` in `vscode/package.json` together and add a `CHANGELOG.md` entry (`tests/test_version.py` checks it).

## Commands
- Run: `python md_editor.py [folder-with-repos]` (own window; `--browser` for the server and browser)
- Rebuild the editor bundle after editing `src/`: `npm install && npm run build` (writes `static/editor.js` and the diagram library `static/mermaid.js`, both committed)
- Tests: see `tests/README.md`. All suites must pass before you finish.
- Plugin: `cd vscode && npm run package` (writes `modern-md-editor.vsix`)
- Executable for this system: `pip install nuitka zstandard pywebview && python packaging/build_exe.py` (needs a C compiler), then `python packaging/smoke_test.py dist/modern-md-editor.exe` (on Windows it also checks the window)
- Hosted preview build: `python preview/build_preview.py`
