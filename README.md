![Modern MD Editor, for handbooks, notes and guides: write like in Word, select a sentence and ask AI about it. It changes only when you say so.](docs/hero-banner.png)

# Modern MD Editor

[![Tests and build](https://github.com/ThorstenWeberGER/modern-md-editor/actions/workflows/build.yml/badge.svg)](https://github.com/ThorstenWeberGER/modern-md-editor/actions/workflows/build.yml)
[![Latest release](https://img.shields.io/github/v/release/ThorstenWeberGER/modern-md-editor?include_prereleases&label=release)](https://github.com/ThorstenWeberGER/modern-md-editor/releases)
[![MIT licence](https://img.shields.io/github/license/ThorstenWeberGER/modern-md-editor)](LICENSE)

**Write and improve your handbooks, notes and guides like in Word, with an AI assistant at your side. Select a sentence, ask about it, and the assistant knows exactly which words you mean.**

Many teams keep their documents as markdown files: plain text with symbols such as `#` for a heading, often stored on GitHub. Modern MD Editor shows these files as a clean, normal document, so you can read and edit them without seeing the symbols.

## Why I built this

Markdown is everywhere in my work: in our repos, in my Obsidian notes, and of course it is the language of AI. I learned the `#` and the `**` and all the rest. I also tried several markdown editors, but they always felt clunky.

Then came Claude Docs, and it felt just right. It has enough formatting for everyday work, and you can comment on any part of the text and ask AI to change it. That caught my attention immediately, because it changes how I work: I make some edits myself, ask for others, and get it done. Perfect teamwork with AI.

Of course I wanted this in my everyday workbench, VS Code, with the tools I already have: VS Code itself and the Claude CLI with my subscription. And I was still missing a modern way to edit markdown. So I decided to build it. Here it is.

*Thorsten*

## What you get

- **No symbols to learn.** Select text and a toolbar appears, as in Word: bold, headings, lists, links. Or type `/` on an empty line to add a heading, list or table.
- **Insert pictures and tables with a right click.** Click **Image** and pick a picture: the editor lists the folders and images of your project while you type, and fills in the right path. **Table** adds three by three cells, ready to type over.
- **Ask AI about the exact sentence you mean.** Select it, click **Ask AI** and write what you want, such as "make this shorter" or "is this clear to a new colleague?". No copying text into a chat window, no explaining where it is in the file. It works like a comment in a shared document, except an AI assistant answers and can make the edit for you.
- **Nothing changes unless you say so.** The assistant suggests and explains. It only rewrites when you tell it to. Every change shows like tracked changes in Word, and one click undoes it.
- **Uses your writing rules, if you have them.** If you already keep writing rules for Claude Code, one setting makes the assistant follow them here too.
- **Free, and works offline.** The editor costs nothing; the AI service may cost money, depending on how you connect it (see [Get it](#get-it)). You can write, format and save without internet; only the assistant and uploading to GitHub need a connection.

![A sentence selected in the document, with the toolbar above it: bold, italic, strikethrough, code, link, headings, lists, quote, table, image and Ask AI](docs/images/toolbar.png)

## How it works

1. **Select text.** The toolbar appears above it.
2. **Format it or ask about it.** The buttons change the look right away. **Ask AI** opens a conversation about that passage in the panel on the right. The assistant reads the passage and the rest of the file, so it knows the context.
3. **Decide together.** The assistant explains, asks back or offers a few versions. Say "use B" and it puts that version into your document. Removed words show crossed out, new words marked, with an **Undo** button.

![The editor: files on the left, the document in the middle, a conversation with the assistant on the right with a marked change and an Undo button](docs/images/editor.png)

When you are done, save. If your files live on GitHub, you can upload your changes from inside the editor, without typing any commands (see [Saving to GitHub](#saving-to-github)).

## Is it safe?

- **Your files stay on your computer.** The editor runs only on your own machine. Nobody else on the network can open it.
- **The assistant sees only what you send.** It gets the passage you selected and the file it belongs to, nothing else from your computer.
- **The assistant never edits on its own.** Text changes only when you ask, and you can always undo.
- **Your key is locked away.** If you connect an AI service with a key (see below), it is stored in your computer's own password safe, never in a plain file.
- **A save touches one file only.** It never overwrites a teammate's copy on GitHub. If another program changed that file in the meantime, the editor stops and tells you, so nothing gets lost.

## Get it

There are two ways to use it. Both look and work the same.

- **In VS Code (recommended).** VS Code is Microsoft's free editor, which many teams already use for their GitHub projects. You download one file and install it there. See [Use it in VS Code](#use-it-in-vs-code).
- **As an app of its own** for Windows, Mac and Linux, if you do not use VS Code. See [Use it as an app](#use-it-as-an-app).

Either way, you also need one AI service:

- [Claude Code](https://claude.com/claude-code), Claude's tool for your computer. It signs in with a paid Claude plan (Pro or Max). Pick this if you already pay for Claude.
- An Anthropic key from [console.anthropic.com](https://console.anthropic.com), Claude's maker. You pay per use.
- An OpenRouter key from [openrouter.ai](https://openrouter.ai), a service that sells access to many AI models with one account. You pay per use.

A key is like a password that lets the editor use your paid account. You paste it once in Settings (the gear icon at the top).

## Use it in VS Code

![VS Code with a markdown file open in Modern MD Editor: the formatted document in the middle, the AI assistant on the right](docs/images/vscode.png)

The plugin is not in the VS Code Marketplace yet, so searching for it finds nothing. Install it from a file:

1. Download [modern-md-editor.vsix](https://github.com/ThorstenWeberGER/modern-md-editor/releases/latest/download/modern-md-editor.vsix).
2. In VS Code, open the command palette (`Ctrl+Shift+P`, Mac: `Cmd+Shift+P`), run **Extensions: Install from VSIX...** and pick the file.
3. Open a markdown file and click **Open in Modern MD Editor** at the top right of the file (or right-click the file in the list on the left). **Reopen as Text** takes you back to the plain text.
4. Click the gear at the top of the editor and connect an AI service.

VS Code saves the file. To upload your changes to GitHub, use VS Code's Source Control view (the branch icon in the bar on the far left).

<details>
<summary>Optional: always open markdown files in this editor</summary>

**Always open `.md` files here:** open any `.md` file, right-click its tab, choose **Reopen Editor With...**, then **Configure default editor for '*.md'...** and pick **Modern MD Editor**. To go back, pick **Text Editor** the same way. Or add this line to your VS Code `settings.json`:

```json
"workbench.editorAssociations": { "*.md": "modernMdEditor.editor" }
```

</details>

## Use it as an app

1. **Download the file for your computer:**
   [Windows](https://github.com/ThorstenWeberGER/modern-md-editor/releases/latest/download/modern-md-editor-windows.exe) ·
   [Mac](https://github.com/ThorstenWeberGER/modern-md-editor/releases/latest/download/modern-md-editor-macos) ·
   [Linux](https://github.com/ThorstenWeberGER/modern-md-editor/releases/latest/download/modern-md-editor-linux)
2. **Start it.** On Windows, double-click the file. Windows may warn you the first time, because the file is not yet signed by a known publisher: click "More info", then "Run anyway". On Mac and Linux, see the steps below.
3. **Pick your folder.** The first time, a start screen lets you open a folder with your documents, or download a project from GitHub. If the folder holds several projects, pick one; **Change** at the top left switches later. Next time the app opens where you left off.
4. **Edit.** Pick a file on the left and start writing. Click the gear at the top to connect an AI service.

On Windows the editor opens in a window of its own; on Mac and Linux it opens in your browser. To stop it, close the window (Mac and Linux: the terminal it runs in).

**For files on GitHub** you need Git, the free tool that keeps track of file versions. The simplest way to get it: install [GitHub Desktop](https://desktop.github.com) and sign in once. For files in a normal folder you need nothing else.

<details>
<summary>Starting the app on Mac and Linux, or with a folder of your choice</summary>

Open a terminal in your Downloads folder and type the line for your system. Replace the folder at the end with the folder that holds your documents.

```bash
# Windows (optional: opens this folder instead of the last one)
.\modern-md-editor-windows.exe C:\Users\you\Documents\GitHub

# Mac (the first line allows the unsigned file once)
xattr -d com.apple.quarantine modern-md-editor-macos && chmod +x modern-md-editor-macos
./modern-md-editor-macos ~/Documents/GitHub

# Linux
chmod +x modern-md-editor-linux && ./modern-md-editor-linux ~/Documents/GitHub
```

</details>

## More it can do

- **Find files fast.** Your files show as folders you can open and close. Type in the filter to narrow the list, or press Ctrl+P to jump to any file in the open folder by typing part of its name.
- **See your pictures.** Images stored with your documents show in the text, as on GitHub.
- **See and draw diagrams.** Flowcharts, timelines, Gantt charts and more, written as [Mermaid](https://mermaid.js.org) text, show as pictures, as on GitHub, also without internet. Click one to change its text and watch the picture follow, or type `/diagram` on an empty line to start a new one. You can also select its text and ask the assistant to change it. [Examples](docs/mermaid-examples.md)
- **Read pages that mix markdown and HTML.** Harmless HTML (web code) shows much as on GitHub: centred pictures, tables, fold-out sections. It stays in the file exactly as it was. Code that could do harm never runs; it shows as plain text in a grey box. The **Markdown** button shows the plain text when you need to change it.
- **Tick off checklists.** Lists with `[ ]` and `[x]` show boxes you can tick.
- **Work in any folder.** Folders that are not on GitHub work too: Save simply writes the file.
- **Make it bigger or smaller.** In the app, press Ctrl and + or -, and Ctrl 0 to go back (Mac: Cmd).
- **Choose a look.** Eight designs, from calm to a bold yellow and black, plus a dark one. In VS Code the editor always takes the colours of your VS Code theme, light or dark, and changes with it. You can also go the other way and give the whole window an editor look: pick "Modern MD: ..." in VS Code's colour themes.

![A page that mixes markdown and HTML: a checklist and a table in markdown, then keys, a fold-out section and a table in HTML, and a script shown as plain text](docs/images/html.png)

![The same file in four other designs](docs/images/skins.png)

## Saving to GitHub

You do not need the command line. In the app, Save (or Ctrl+S) writes the file to your computer. Then the **Source Control** section at the top left takes it to GitHub in two steps:

1. **Commit:** tick the files you changed, write a short note about what you did, click **Commit**. This records the change on your computer.
2. **Push:** click **Push** to upload it to GitHub. **Pull** downloads what your teammates uploaded.

If you work on the main version, the editor suggests a separate copy (a branch) first: choose **New branch…** in the branch list and type a name. That way a colleague can review your change before it reaches everyone. In VS Code you do the same in VS Code's own Source Control view.

## Settings

Click the gear icon at the top.

| Setting | What it does |
|---|---|
| **Look** | Switches between the eight designs. |
| **AI connection** | Choose Claude Code, Anthropic or OpenRouter, or let the editor pick. **Test connection** checks that it works. |
| **Key and model** | Paste your key here. The model is the AI version to use; the default is fine. |
| **Use my Claude instructions** | If you use Claude Code with your own writing rules, the assistant follows them here too. |

## Words used here

| Word | Meaning |
|---|---|
| **Markdown** | Plain text with simple symbols, for example `#` for a heading. GitHub shows it as a formatted page. |
| **Git, GitHub** | Git tracks every version of your files. GitHub stores them online for your team. |
| **Project (repository)** | One folder of files tracked by Git, for example your team handbook. |
| **Branch** | A separate copy of the project where you change things without touching the main version. |
| **Commit** | Records your ticked changes with a short note, on your computer. |
| **Push, Pull** | Push uploads your commits to GitHub; Pull downloads new ones. |
| **Fetch** | Checks GitHub for news without changing your files. |

## Good to know

- **Edited paragraphs may be tidied.** Parts you do not touch are saved exactly as they were. A paragraph, list or table you change is saved in one tidy style, for example a paragraph spread over several lines becomes one line.
- **Conversations with the assistant are not kept.** They disappear when you open another file.
- **Merging is not built in.** If you and a teammate changed the same project at the same time, the editor shows "Diverged". Combine the two in GitHub Desktop, then click **Fetch** in the editor so it sees the result.
- **A "Connect to GitHub" window may pop up.** It comes from Git, not from the editor, when Git needs your GitHub login. Sign in once. If a second window stays open after "Authentication Succeeded", close it. In VS Code, turning off the setting **Git: Autofetch** stops it from appearing at start.
- **Right click opens the toolbar, not the usual menu.** Hold Shift while you right-click to get the usual menu, for example for paste or spelling.
- **Links inside HTML do not open.** Hover over them to see the address. Normal markdown links are not affected.
- **This page describes version 1.1.0, which is not released yet.** The downloads still give you 1.0.2, without the right click, the **Image** and **Table** buttons and formatted HTML. In 1.0.2, do not edit checklists in the formatted view: it damages them. Use the **Markdown** button for those files.
- **Tested, but not on every system by hand.** The Windows and Mac apps are tested automatically, not yet by hand on each system. What changed in each version is in the [changelog](CHANGELOG.md).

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

**VS Code plugin:** download `modern-md-editor.vsix`, then run **Extensions: Install from VSIX...**. Open a markdown file and click **Open in Modern MD Editor** in the editor title bar. VS Code saves the file, and its Source Control view commits and pushes. **Reopen as Text** goes back. Images stored in the workspace folder show as pictures: the plugin reads them and sends them to the page, as the app does. Web images show their alt text, because the webview has no network access. Text sizes follow VS Code: the document uses your editor font size, the rest the size of VS Code's own interface, and both change with zoom. Keys go to VS Code's secret storage. The colour themes (**Preferences: Color Theme**, "Modern MD: ...") are generated from the skins in `static/app.css` when the plugin is built (`vscode/themes.js`).

**Build:**

| What | Command |
|---|---|
| Executable for your system | `pip install nuitka zstandard pywebview && python packaging/build_exe.py` (compiled with Nuitka; needs a C compiler; on Windows with pywebview: own window, no console) |
| VS Code plugin | `cd vscode && npm run package` |
| Editor bundle, after changing `src/editor.js` | `npm install && npm run build` |
| Banner, after changing `docs/hero-banner.html` | `python docs/render_banner.py` |

**Versions** follow Semantic Versioning from 1.0 on.

**Release:** GitHub Actions tests every push and builds the executables on Windows, macOS and Linux, and the plugin. Raise the version in `md_editor.py` and `vscode/package.json`, add it to `CHANGELOG.md`, then push a tag such as `v0.5.0` (or create the release with that tag on GitHub). The build attaches the files. Tags with a suffix such as `v1.1.0-beta` are marked as pre-releases. The same tag publishes the plugin to the VS Code Marketplace through Trusted Publishing (no token: the Trusted Publishing policy on the Marketplace publisher page names owner `ThorstenWeberGER`, repository `modern-md-editor` and workflow `build.yml`; these must match exactly) and to Open VSX, if the repository secret `OVSX_PAT` is set (Settings, Secrets and variables, Actions); without it that step is skipped. The full setup, for this or any other extension, is in [docs/publishing-vscode-marketplace.md](docs/publishing-vscode-marketplace.md). The plugin's icon is rendered from `vscode/icon.html` with `python docs/render_banner.py --icon`. Tests are described in [tests/README.md](tests/README.md), the full rules in [SPEC.md](SPEC.md).

</details>

## Licence

Free to use, change and share under the MIT licence, see [LICENSE](LICENSE). Bundled libraries and fonts keep their own free licences, see [THIRD-PARTY.md](THIRD-PARTY.md).
