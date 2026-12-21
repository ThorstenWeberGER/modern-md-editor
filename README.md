![Modern MD Editor: a document-style editor with a Claude side panel that changes text only when you say so](docs/hero-banner.png)

# Modern MD Editor

**Edit markdown files like a normal document, and talk each change through with Claude first.**

Many teams keep handbooks, notes and guides as markdown files, on GitHub or just in a folder. Markdown is plain text with a few symbols for headings and lists, so it is hard to read while you edit it. Modern MD Editor shows these files as a clean document instead. You select a sentence, ask Claude about it in a side panel, and Claude only changes the text when you tell it to. When you are done, Save writes the file on your computer. In a GitHub project you then commit your changes and push them to GitHub from the Source Control panel, as in VS Code.

**Status: early version 0.6.0.** It works and is tested, but details may still change before version 1.0. What changed in each version is in the [changelog](CHANGELOG.md).

## Before you start

- **It is free.** The editor costs nothing and you may use it for any purpose. Using Claude may cost money, depending on how you connect it (see below).
- **For files on GitHub, you need Git and a GitHub login.** Git is the free tool that keeps track of file versions. If you can already upload changes to your GitHub project from your computer, you are set. If not, install [GitHub Desktop](https://desktop.github.com), sign in once, and download (clone) your project with it.
- **For files in a normal folder, you need nothing else.** The editor opens any folder with markdown files and saves straight to disk.
- **You need one way to reach Claude.** Pick one:
  - [Claude Code](https://claude.com/claude-code), signed in with your Claude account. Easiest if you already use it.
  - An Anthropic API key from [console.anthropic.com](https://console.anthropic.com). You pay per use.
  - An OpenRouter key from [openrouter.ai](https://openrouter.ai). You pay per use.

  An API key is a password that lets a program use your paid account. You paste it once in Settings.

## Start in 3 steps

1. **Download the file for your computer:**
   [Windows](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.6.0/modern-md-editor-windows.exe) ·
   [Mac](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.6.0/modern-md-editor-macos) ·
   [Linux](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.6.0/modern-md-editor-linux)
2. **Start it and point it at the folder with your projects or notes.** On Windows, double-click the file. The first time, a start screen offers **Open folder**, **Clone Git repo** (from GitHub, into a folder you choose) and your recent folders. After that the app reopens the last folder directly; the folder button next to the app name switches to another one. On Mac and Linux, see "Starting the file" below.
3. **The editor opens.** On Windows it opens in a window of its own. On Mac and Linux it opens in your browser. Pick a project on the left, then a file, and start editing. To stop the editor, close its window (Mac and Linux: the terminal it runs in).

Windows may warn you the first time, because the file has no publisher signature yet. Click "More info", then "Run anyway".

### Starting the file

On Windows a double-click is enough. You can also give the folder when you start it, for example from a shortcut or PowerShell.

On Mac and Linux, open a terminal in your Downloads folder and type the line for your system. Replace the folder at the end with the folder that holds your projects or notes.

```bash
# Windows (optional: opens this folder instead of the last one)
.\modern-md-editor-windows.exe C:\Users\you\Documents\GitHub

# Mac (the first line allows the unsigned file once)
xattr -d com.apple.quarantine modern-md-editor-macos && chmod +x modern-md-editor-macos
./modern-md-editor-macos ~/Documents/GitHub

# Linux
chmod +x modern-md-editor-linux && ./modern-md-editor-linux ~/Documents/GitHub
```

Using VS Code? It opens any markdown file there, on GitHub or not. Install the [VS Code plugin](https://github.com/ThorstenWeberGER/modern-md-editor/releases/download/v0.6.0/modern-md-editor.vsix) instead (details under "For developers").

## What you can do

- **Edit like in a document.** Headings, lists and tables look the way they will on GitHub. Select text to get a toolbar. Type `/` on an empty line to add a heading, list or table.
- **HTML stays as it is.** Files with HTML, such as `<details>` or `<!-- comments -->`, open in the document view too. The HTML shows as a grey box with its plain text and is saved exactly as written. Edit it with the Markdown button.
- **See your images in VS Code.** The VS Code plugin shows pictures stored in your project, such as `![Screenshot](docs/shot.png)`. The app shows their description instead.
- **Ask Claude about any passage.** Select text and click Ask Claude. Claude explains, asks back, or offers options. Say "use B" and it rewrites the passage.
- **See every change and undo it.** Claude's changes are highlighted, removed words struck out and new words marked. One click undoes them.
- **Edit files that are not on GitHub.** Folders without Git appear under "Local folders". Save writes the file on your computer. If another program changed the file in the meantime, the editor stops and tells you, so nothing gets lost.
- **Save, then commit and push.** Save (or Ctrl+S) writes the file. The Source Control panel at the bottom left lists your changed files: tick the ones you want, write a short note and click Commit. Push (or Publish for a new branch) uploads them to GitHub. ↑ and ↓ show how many commits wait to go up or come down; Pull brings new ones down when nothing has to be merged. On main, the editor suggests a separate copy (a branch), so the main version stays untouched until someone reviews it.
- **Choose a look.** Eight designs, from calm and quiet to a bold yellow and black, and one dark design in the colours of VS Code's "2026 Dark" theme.
- **Give VS Code the same look.** The VS Code plugin also adds the seven light designs as VS Code colour themes, plus a dark version of the quiet one. Pick "Modern MD: ..." in VS Code's colour theme list.

![The editor: projects and files on the left, the document in the middle, a conversation with Claude on the right with a highlighted change and an Undo button](docs/images/editor.png)

![The same file in four other designs](docs/images/skins.png)

## Is it safe?

- **Your files stay on your computer.** The editor runs only on your own machine. Nobody else on the network can open it.
- **Claude sees only what you send.** It gets the passage you selected and the file it belongs to, nothing else from your computer.
- **Claude never edits on its own.** Text changes only when you ask for it, and you can always undo.
- **Your API key is stored encrypted.** It sits in your computer's own password safe (Windows login protection, Mac Keychain or the Linux keyring), never in a plain file. After saving, nobody can read it back, not even the editor's page.
- **A save changes one file only.** It never overwrites other people's copies, or a change another program made to the file. A commit takes only the files you ticked; a push never forces and only sends the branch you are on.

## Settings

Click the gear icon at the top.

| Setting | What it does |
|---|---|
| **Look** | Switches between the seven designs. |
| **AI connection** | Choose Claude Code, Anthropic or OpenRouter, or let the editor pick. **Test connection** checks that it works and shows the answer. |
| **API key and model** | Paste your key here. The model is the Claude version to use; the default is fine. |
| **Use my Claude instructions** | If you use Claude Code with your own writing rules, Claude follows them here too. |

## Words used here

| Word | Meaning |
|---|---|
| **Markdown** | Plain text with simple symbols, for example `#` for a heading. GitHub shows it as a formatted page. |
| **Git, GitHub** | Git tracks every version of your files. GitHub stores them online for your team. |
| **Project (repository)** | One folder of files tracked by Git, for example your team handbook. |
| **Branch** | A separate copy of the project where you change things without touching the main version. |
| **Save** | Writes the file on your computer. |
| **Commit** | Records the ticked changes with a short note, on your computer. |
| **Push, Pull** | Push uploads your commits to GitHub; Pull downloads new ones. |

## Known limits

- **An edited paragraph, list or table may be tidied up.** The parts of a file you do not touch are saved exactly as they were. A paragraph, list or table you change is written in one consistent style (for example a paragraph spread over several lines becomes one line). The Markdown button lets you edit the plain text instead.
- **It does not merge.** Pull works when only GitHub has new commits. If you and a teammate both committed, the editor shows "Diverged"; merge in GitHub Desktop or git, then click Fetch.
- **A "Connect to GitHub" window may appear.** It comes from Git's login helper (Git Credential Manager), not from the editor, whenever Git needs your GitHub login. In the editor that happens only when you fetch, push, pull or add a project, never at start. In VS Code it comes from VS Code's own automatic fetch; to stop it at start, turn off the VS Code setting **Git: Autofetch**. If a second window stays open after "Authentication Succeeded", close it: you are signed in.
- **Conversations with Claude are not kept.** They disappear when you open another file.
- **The Windows and Mac versions are tested automatically**, but not yet by hand on each system.

## For developers

<details>
<summary>Run from source, VS Code plugin, build and release</summary>

**From source** (Python 3.8 or newer; `pywebview` for the window of its own):

```bash
git clone https://github.com/ThorstenWeberGER/modern-md-editor.git
pip install pywebview                                         # optional: without it, the browser opens
python modern-md-editor/md_editor.py ~/path/to/your-repos     # folder optional: else the last folder (or the start screen)
python modern-md-editor/md_editor.py ~/path/to/your-repos --browser   # the browser instead of a window
```

The window runs no server: the page calls Python directly, and only the editor's own page can. With `--browser` a server listens on 127.0.0.1 only, and every request needs the one-time token from the start-up address. It opens only `.md` files that git tracks, or in folders without Git, the `.md` files in that folder (hidden folders, `node_modules` and links are skipped). The Claude CLI runs in an empty temp folder without your hooks, MCP servers or permissions. `ANTHROPIC_API_KEY` and `OPENROUTER_API_KEY` from the environment also work.

**VS Code plugin:** download `modern-md-editor.vsix`, then run **Extensions: Install from VSIX...**. Open a markdown file and click **Open in Modern MD Editor** in the editor title bar. VS Code saves the file, and its Source Control view commits and pushes. **Reopen as Text** goes back. Images stored in the workspace folder show as pictures; web images show their alt text, because the webview has no network access. Keys go to VS Code's secret storage. The colour themes (**Preferences: Color Theme**, "Modern MD: ...") are generated from the skins in `static/app.css` when the plugin is built (`vscode/themes.js`).

**Build:**

| What | Command |
|---|---|
| Executable for your system | `pip install pyinstaller pywebview && python packaging/build_exe.py` (on Windows with pywebview: own window, no console) |
| VS Code plugin | `cd vscode && npm run package` |
| Editor bundle, after changing `src/editor.js` | `npm install && npm run build` |
| Banner, after changing `docs/hero-banner.html` | `python docs/render_banner.py` |

**Release:** GitHub Actions tests every push and builds the executables on Windows, macOS and Linux. Raise the version in `md_editor.py` and `vscode/package.json`, add it to `CHANGELOG.md`, then push a tag such as `v0.5.0` (or create the release with that tag on GitHub). The build attaches the files. Versions before 1.0 are marked as pre-releases. Tests are described in [tests/README.md](tests/README.md), the full rules in [SPEC.md](SPEC.md).

</details>

## Licence

Free to use, change and share under the MIT licence, see [LICENSE](LICENSE). Bundled libraries and fonts keep their own free licences, see [THIRD-PARTY.md](THIRD-PARTY.md).
