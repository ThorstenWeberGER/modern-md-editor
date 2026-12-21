# Modern MD Editor: working rules

A markdown editor for Git repos and plain folders with a Claude panel. Three ways to run it: local app (`md_editor.py`), executables (PyInstaller) and a VS Code plugin (`vscode/`). Read `SPEC.md` first.

## Rules
- **Spec first.** Change `SPEC.md` before code. Stay inside the spec. Update `SPEC.md` and `README.md` with every change.
- **Ask before building** when the request is ambiguous. Offer at most 3 options and recommend one.
- **Right-size.** No enterprise over-engineering.
- **Security rules in `SPEC.md` ("Rules") are fixed.** Do not loosen them (token, localhost only, path checks, no overwrite of other branches, keys never sent to the page) without the owner's say.
- The server stays Python standard library only. The plugin has no runtime dependencies besides VS Code.
- **One app, three hosts.** `static/` is shared. The preview (`preview/preview-shim.js`) and the plugin (`vscode/webview-shim.js`) replace the server through `window.MDE_HOST`. The prompt lives in `md_editor.py` and `shared/prompt.js`; keep them identical (a test checks it).

- **Versions:** raise `__version__` in `md_editor.py` and `version` in `vscode/package.json` together and add a `CHANGELOG.md` entry (`tests/test_version.py` checks it).

## Commands
- Run: `python md_editor.py <folder-with-repos>`
- Rebuild the editor bundle after editing `src/editor.js`: `npm install && npm run build` (writes `static/editor.js`, committed)
- Tests: see `tests/README.md`. All suites must pass before you finish.
- Plugin: `cd vscode && npm run package` (writes `modern-md-editor.vsix`)
- Executable for this system: `pip install pyinstaller && python packaging/build_exe.py`
- Hosted preview build: `python preview/build_preview.py`
