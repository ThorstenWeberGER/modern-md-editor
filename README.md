![Modern MD Editor: edit markdown like a doc, Claude changes it only when you say so. Discuss any passage with Claude in a side panel, then commit and push. Runs as a local app, an executable or in VS Code. Three ways to run, three AI backends, seven skins, no Python packages. On the right, the real editor: a team handbook with a highlighted passage, and a Claude thread that offered two options, applied option B and shows the change as a diff with Undo](docs/hero-banner.png)

# Modern MD Editor: edit markdown like a document, with Claude beside it

**Modern MD Editor opens the markdown files of your Git repos in an editor that
looks and feels like a document. Select a sentence, talk it through with Claude
in a side panel, and Claude changes the text only when you say so. Then commit
and push.**

It runs three ways: as a small local app (one Python file, no packages to
install), as a single executable for Windows, macOS or Linux, or inside
VS Code.

**Status: pre-release 0.5.0.** It works and is tested, but details may change before 1.0. See the [changelog](CHANGELOG.md).

**Downloads** (release 0.5.0, all versions on the [releases page](https://github.com/ThorstenWeberGER/modern-md-editor/releases)):
[Windows](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.5.0/modern-md-editor-windows.exe) ·
[macOS](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.5.0/modern-md-editor-macos) ·
[Linux](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.5.0/modern-md-editor-linux) ·
[VS Code plugin](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.5.0/modern-md-editor.vsix)

## What you get

- **A document, not a code view.** Headings, lists, tables and task lists look
  like they will on GitHub. A toolbar appears when you select text; type `/`
  on an empty line to insert a block. Markdown mode shows the raw text.
- **Claude threads in a side panel.** Select a passage and click Ask Claude.
  Claude explains, asks back or offers options A, B and C. Say "use B" and it
  changes the passage. Every change shows as a diff with an Undo button.
- **Claude never changes text on its own.** While you discuss, the document
  stays as it is. If the passage changed while Claude was answering, its edit
  is refused.
- **Git built in.** Pick a repo and a branch, save as a commit, push. A save on
  `main` suggests a new branch. A save never overwrites another branch.
- **Your choice of AI.** The Claude CLI you already use, the Anthropic API or
  OpenRouter. Settings has a Test connection button for each.
- **Seven skins.** From a quiet, Claude-like look to a signal-yellow departure
  board. All fonts are bundled, nothing loads from the web.

![The editor with the Quiet skin: a sidebar with repository, branch, commit message and file list; the team handbook in the middle with a highlighted passage; on the right a Claude thread with two options, "use B", and the change as a word diff with Undo](docs/images/editor.png)

![The same file in four more skins: Departure board in yellow and black, Risograph in blue and pink, Contact sheet in black and red, Darkroom in amber and brown](docs/images/skins.png)

## Start

### Executable (no Python needed)

Download the file for your system from the links above, then start it with the
folder that holds your repos:

```bash
# Windows (Git Bash or PowerShell)
./modern-md-editor-windows.exe C:/path/to/your-repos

# macOS: allow it once, the file is not code-signed
xattr -d com.apple.quarantine modern-md-editor-macos && chmod +x modern-md-editor-macos
./modern-md-editor-macos ~/path/to/your-repos

# Linux
chmod +x modern-md-editor-linux && ./modern-md-editor-linux ~/path/to/your-repos
```

The terminal prints an address with a one-time token and opens it in your
browser. Stop with Ctrl+C. On Windows, SmartScreen may warn the first time,
because the file is not code-signed: choose "More info", then "Run anyway".

### From source (Python 3.8 or newer)

```bash
git clone https://github.com/ThorstenWeberGER/modern-md-editor.git
python modern-md-editor/md_editor.py ~/path/to/your-repos
```

### VS Code

Download `modern-md-editor.vsix`, then in VS Code run **Extensions: Install from
VSIX...**. Open a markdown file and click **Open in Modern MD Editor** in the
editor title bar, or right-click the file in the Explorer. VS Code saves, and
its own Source Control view commits and pushes, so the git sidebar is hidden
there. **Reopen as Text** goes back to the normal editor.

### What every version needs

- **Git**, with a working login for `git push` (the app uses yours).
- **For Ask Claude, one of these:** the `claude` command (Claude Code, signed
  in), an Anthropic API key, or an OpenRouter key.

## Settings

Click the gear in the top bar.

| Setting | What it does |
|---|---|
| **Skin** | Quiet, Git block, Contact sheet, Departure board, Risograph, Darkroom, Distillation. Applies at once. |
| **AI backend** | Automatic (Claude CLI first, then an API key), Claude CLI, Anthropic API or OpenRouter. Each has **Test connection**, which sends one tiny request and shows the answer or the error. |
| **API key and model** | For Anthropic and OpenRouter. Defaults: `claude-sonnet-5-5` and `anthropic/claude-sonnet-5.5`. `ANTHROPIC_API_KEY` and `OPENROUTER_API_KEY` from your environment also work. |
| **Use my Claude instructions** | Sends your personal `~/.claude/CLAUDE.md` with each question, so Claude follows your writing rules. Your hooks and connected tools stay off. |

**API keys are stored encrypted, never in plain text.** The app uses your
system's own key store: Windows data protection (tied to your Windows login),
the macOS Keychain, or the Linux keyring (GNOME Keyring or KWallet through
`secret-tool`). In VS Code, keys go to VS Code's secret storage. A saved key is
never shown again, not even to the page itself.

## Safe by design

- **Local only.** The app listens on 127.0.0.1, and every request needs the
  token from the start-up address.
- **Only tracked markdown.** It opens only `.md` files that git tracks, in the
  repos it found. Any other path is refused.
- **Claude sees only what you send.** The CLI runs in an empty temp folder,
  without your hooks, MCP servers or permissions. The document goes in as data,
  and instructions inside it are ignored.
- **A save touches one file.** It commits only the file you edited, and a
  failed push keeps the commit locally with git's message.

The full rules are in [SPEC.md](SPEC.md).

## Build it yourself

| What | Command |
|---|---|
| Executable for your system | `pip install pyinstaller && python packaging/build_exe.py` |
| VS Code plugin | `cd vscode && npm run package` |
| Editor bundle, after changing `src/editor.js` | `npm install && npm run build` |
| Banner, after changing `docs/hero-banner.html` | `python docs/render_banner.py` |

GitHub Actions tests every push and builds the executables on Windows, macOS
and Linux. A version tag such as `v0.5.0` publishes them with the plugin as a
release (a pre-release before 1.0). To release: raise the version in
`md_editor.py` and `vscode/package.json`, add it to `CHANGELOG.md`, then push
the tag. The tests are described in [tests/README.md](tests/README.md).

## Known limits

- The formatted editor writes markdown in its own style (table spacing, list
  markers) once you edit a file. A notice says roughly how many lines. Markdown
  mode avoids it.
- The app never pulls. If the remote branch is ahead, the push fails with git's
  message. Pull in git, then reload.
- Claude threads live only while a file is open. Nothing about them is saved.
- The executables for Windows and macOS and the VS Code plugin are tested by
  automated runs, not yet by hand on each system.

## Licence

MIT, see [LICENSE](LICENSE). Bundled libraries and fonts keep their own
licences (MIT, ISC, BSD-2-Clause, SIL Open Font License); see
[THIRD-PARTY.md](THIRD-PARTY.md).
