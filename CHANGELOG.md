# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0.0, every release is a pre-release: things may still change between minor versions.

## 0.7.0 (2026-12-21)

- **Own window instead of the browser:** the local app and the Windows file open the editor in a window of their own (Edge WebView2 through pywebview). No web server, no port, no token: the page calls Python directly. The Windows file opens no console window. Without a folder on the command line, the app asks for one and remembers it. `--browser` keeps the old way; the macOS and Linux files still use the browser.
- **Claude CLI found after a fresh install:** the VS Code plugin and the app also look in the folders the Claude installers use (`~/.local/bin`, npm's global folder, Homebrew), so a CLI installed while VS Code was open works without a restart. If none is found, the message says where it looked.
- **GitHub sign-in explained:** a "Connect to GitHub" window in VS Code comes from VS Code's own git (auto fetch) and Git Credential Manager, not from the plugin, which never runs git. The README says how to stop it.

## 0.6.0 (2026-12-21)

- **VS Code colour themes:** the plugin adds the seven skins as VS Code colour themes for the whole window and for code, plus **Quiet Dark**, a dark version of Quiet. They are generated from the skin colours when the plugin is built, and every theme keeps text at 4.5:1 contrast or more.

## 0.5.0 (2026-12-21), first public pre-release

- **Three ways to run:** local app (one Python file, standard library only), executables for Windows, macOS and Linux, and a VS Code plugin.
- **Document-style editor** for tracked markdown files: selection toolbar, slash menu, Markdown mode. Keeps line endings, BOM and front matter.
- **Local folders without Git:** folders without Git show up next to your repos. Save writes the file on your computer, and never overwrites a change another program made since you opened it.
- **Git built in:** repo and branch pickers, clone from GitHub, save as a commit on a new or the current branch, push.
- **Claude threads** in a side panel: discuss a passage, get options, and Claude changes the text only when asked, with a diff and Undo.
- **AI backends:** Claude CLI, Anthropic API or OpenRouter, with a connection test in Settings.
- **API keys stored encrypted** in the system's key store (Windows DPAPI, macOS Keychain, Linux Secret Service, VS Code secret storage). Never in plain text.
- **Personal Claude instructions** (`~/.claude/CLAUDE.md`) on request, without hooks or connected tools.
- **Seven skins** with bundled fonts.
