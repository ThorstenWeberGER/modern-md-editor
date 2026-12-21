# Tests

They need Linux, macOS or WSL (shell scripts, `/tmp/mdtest`, a fake `claude` CLI as a shell script). GitHub Actions runs all of them on every push (`.github/workflows/build.yml`).

```bash
bash tests/setup_repos.sh          # fresh temp repos, bare "GitHub" remotes, fake claude CLI (resets everything)
python tests/test_api.py           # server: paths, tokens, save, branches, checkout, clone, ask, settings (fake CLI)
bash tests/setup_repos.sh
python tests/test_api_key.py       # Anthropic API and OpenRouter against fake servers, saved keys, connection test
bash tests/setup_repos.sh          # reset again, the UI test changes the repos
pip install playwright && playwright install chromium
python tests/test_ui.py            # browser: layout, toolbar, slash menu, Ask Claude, settings, save, branches, clone
node vscode/build.js
PATH=/tmp/mdtest/bin:$PATH node vscode/test/test_vscode.js   # plugin with a stand-in for VS Code, webview in Chromium
node vscode/test/test_cli.js       # plugin starts the claude CLI correctly (runs on Windows, macOS and Linux in CI)
node vscode/test/test_themes.js    # colour themes match the skins and package.json, all text at 4.5:1 contrast
python packaging/smoke_test.py dist/modern-md-editor         # a built executable starts and serves the app; on Windows it also opens the window
```

`CHROME=/path/to/chrome` uses an installed Chrome instead of Playwright's. The node tests need the `playwright` npm package. Screenshots go to `$TMPDIR` (default `/tmp`) as `mde_*.png`.

Clone is tested without GitHub: git is told `https://github.com/` means `/tmp/mdtest/remotes/` (`GIT_CONFIG_*` env vars), so `o/gamma` clones the local bare repo `o/gamma.git`. Settings go to `/tmp/mdtest/config` (`MDE_CONFIG_DIR`), never to your own config folder.

The desktop window's API (`DesktopApi` in `md_editor.py`) is tested in `test_api.py` with a stand-in window, on every system. The real window (Edge WebView2) is opened by the Windows smoke test and by `python md_editor.py FOLDER --self-test result.json`, which writes what the page saw and closes.

Not covered: the real Anthropic API and OpenRouter (fake servers stand in), a real GitHub push, real VS Code (a stand-in runs the plugin code), the window on macOS and Linux.