# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0.0, every release was a pre-release.

## 1.1.0 (unreleased)

- **Diagrams:** a code block with the language `mermaid` shows as a diagram, in the app and in the VS Code plugin, offline and in the colours of your skin or VS Code theme. Click a diagram to change its text while the picture follows; type `/diagram` to insert one. Examples: [docs/mermaid-examples.md](docs/mermaid-examples.md).
- **Ask AI on a whole code block:** the changed code now goes into the same block. Before, an empty block was left behind.
- **Selected text stands out:** in the VS Code plugin, selected text takes VS Code's own text selection colour, as in VS Code's text editor. The app's skins and the Modern MD colour themes get a clearly visible selection colour, the accent mixed into the page (one colour per skin, which its colour theme uses too); before, a selection in Quiet or Quiet Dark was hardly visible.
- **VS Code plugin follows your VS Code theme:** the plugin takes every colour from the current VS Code colour theme (light, dark and high contrast) and changes at once when you switch themes. Its Settings no longer offer skins, and a skin picked in 1.0 is ignored. The app outside VS Code keeps its eight skins.
- **Modern look:** title bar, top bar and left bar are one calm surface, as in Windows 11 apps, with flat controls and the system's own font. On Windows 11 the title bar takes the app's colour instead of plain blue and follows the look you choose. The Windows app has its own icon.
- **The left bar looks like VS Code's,** with compact file rows. Branch, Fetch, Push/Pull, Save and Commit sit together at the top; in a folder without Git they are greyed out.
- **New branch from the branch list:** choose "New branch…", type the name, press Enter. Your changes come along. The extra field above the commit message is gone.
- **One folder at a time:** the app works on one repo or folder, and **Change** switches. A folder with several repos shows a list to pick from. The repo list and the Add button in the left bar are gone.
- **Zoom in the app:** Ctrl + and Ctrl - change the size of everything, Ctrl 0 resets it. The size is kept.
- **VS Code plugin:** the top bar, AI panel and settings use VS Code's own font.
- **Right click opens the format toolbar** at the pointer, also with nothing selected. Shift + right click keeps the normal menu (paste, spelling).
- **Image button:** lists the folders and images of the open repo or folder while you type, and inserts the picture with the right path for the open file.
- **Table button:** inserts a table of 3 x 3 cells filled with `x`, the first one ready to type over.
- **Checkboxes line up with their text** in checklists.
- **HTML shows as on GitHub:** headings, tables, `<details>`, `<kbd>`, centred pictures and other harmless tags are shown instead of a grey box with code. Only a fixed list of tags counts; scripts, styles, forms and frames never run and still show as raw text. The file keeps the HTML exactly as written.
- **Neutral AI wording:** the interface says "Ask AI" and "AI assistant" and shows a speech bubble instead of Claude's name and the sparkle. Settings still name the services you can connect: Claude CLI, Anthropic API and OpenRouter.
- **Checklists are no longer damaged:** `- [ ] item` showed raw `<input ...>` code, and editing such a list wrote that code into the file and unticked the boxes. Checkboxes show and save correctly again, and the list keeps its spacing. Numbered lists and lists where only some items have a box keep `[ ]` as text.
- **Neutral instruction to the AI:** the prompt says "You are an AI assistant" instead of "You are Claude", so another model used through OpenRouter does not call itself Claude.
- **VS Code Marketplace:** the plugin has no keywords any more, and its README is shorter and names each AI service only once. Microsoft rejected 1.0.2 without naming the cause; this is a best guess.

## 1.0.2 (2026-12-21)

- **Release:** the Marketplace publish no longer waits for the executables and the GitHub release, only for the tests and the plugin. The 1.0.1 release run waited hours for a free macOS runner and was cancelled; 1.0.1 has a tag but no release. The plugin is the same as in 1.0.1.

## 1.0.1 (2026-12-21)

- **VS Code Marketplace:** the Marketplace rejected 1.0.0 as "suspicious content". The plugin's description and keywords no longer name Claude; the plugin itself is unchanged. 1.0.0 is on GitHub only.

## 1.0.0 (2026-12-21)

- **First stable release, and first on the VS Code Marketplace.** No new features since 0.10.1. The GitHub release is a regular release, and the plugin no longer carries the "Preview" label.
- **Marketplace publishing without a token:** a version tag publishes the plugin through Trusted Publishing (OIDC); no `VSCE_PAT` secret. How to set this up for any extension: [docs/publishing-vscode-marketplace.md](docs/publishing-vscode-marketplace.md).

## 0.10.1 (2026-12-21)

- **Images show in the VS Code plugin again:** in real VS Code, pictures such as the README banner showed only their description. The plugin now reads the picture itself and sends it to the page, as the app does, with the same rules (inside the workspace folder, no hidden folders, image files only, at most 10 MB). The webview no longer loads files from the workspace folder at all.
- **VS Code plugin: controls sized like VS Code.** The top bar is as tall as VS Code's own bars (35 px instead of 52 px), and the buttons are 26 px high in normal weight, like VS Code's buttons. They scale with VS Code's interface size.

## 0.10.0 (2026-12-21)

- **Images show as pictures in the app too:** `![Screenshot](docs/shot.png)` now shows the picture in the Windows app, the local app and browser mode, as it already did in the VS Code plugin. Paths work relative to the file and, with a leading `/`, from the repo or folder root. Any image in the repo shows, committed or not. Python checks every path and sends the picture; images outside the folder, in hidden folders such as `.git`, over 10 MB, and images from the web (the app makes no requests to the internet) keep showing their description.
- **Marketplace without a token:** a version tag publishes the plugin to the VS Code Marketplace through Trusted Publishing (OIDC). The secret `VSCE_PAT` is no longer used.

## 0.9.0 (2026-12-21)

- **Save and Commit are separate, like VS Code:** Save (Ctrl+S) writes the file only, in Git repos too, and refuses if the file changed on disk since you opened it (before, Save in a repo could overwrite such a change). A new **Source Control** panel below the files shows the branch, commits ahead and behind (↑ ↓) and the changed files with checkboxes. **Commit** commits only the checked files, on the current or a new branch. **Publish / Push / Pull** push only the current branch under its own name, never forced, and pull only by fast-forward; a branch that has both new local and new remote commits shows **Diverged** and is left to git. Git messages stay until you close them, and the note on main/master says why it is yellow.
- **File browser like VS Code:** the sidebar shows a folder tree (folders first, open folders remembered, the open file's folder opens by itself, full keyboard use). Typing in the filter shows a flat list of matches with their folder. **Ctrl+P** (or the magnifier button) jumps to any file in any repo or local folder of the open folder.
- **Back where you left off:** the last repo and file in each folder open again at start, after switching folders, or after a reload. The open folder's name shows at the top of the sidebar, with a **Change** button to switch folders, and the file list says "Loading…" while it loads.
- **VS Code plugin: text sizes follow VS Code.** The document uses your editor font size and the rest your interface size, and both change with zoom or the setting. With VS Code's default editor size (14 px) the document text is smaller than before (17 px). The other ways to run the app keep their own sizes.

## 0.8.2 (2026-12-21)

- **Executables compiled with Nuitka instead of PyInstaller:** the app is now compiled from Python to C. On Windows the file is about a quarter smaller (11 MB instead of 14 MB) and starts about a quarter faster. Building it needs a C compiler.
- **Images in the VS Code plugin:** images with a path relative to the file (`docs/shot.png`) or to the workspace folder (`/docs/shot.png`) now show as pictures, as wide as the page at most. Web images (`https://...`), paths outside the workspace folder and missing files still show their alt text. The markdown is saved exactly as written. The local app and the executables still show the alt text.

- **VS Code plugin ready for the Marketplace:** the plugin has an icon and a README of its own for its Marketplace page. A version tag also publishes it to the VS Code Marketplace and Open VSX, once the repository secrets `VSCE_PAT` and `OVSX_PAT` are set.
- **README:** the VS Code plugin comes first, with how to install it and make it the default editor for `.md` files; status badges for tests, the latest release, the Marketplace and the licence.

## 0.8.1 (2026-12-21)

- **No more restyle notice on normal files:** the formatted editor keeps every block you did not change exactly as written (line breaks inside a paragraph, `|---|` table rows, blank lines, list numbers). Only blocks you edit are written in its own style. Before, opening a file such as this README warned that about 7 lines would be restyled on save.

## 0.8.0 (2026-12-21)

- **Start screen instead of a folder dialog:** without a folder on the command line, the window opens at once and shows a start screen in its middle, like VS Code's welcome page. **Open folder** picks a folder in a dialog. **Clone Git repo** takes `owner/name` or a GitHub URL, asks where the clone goes, clones it and opens that folder. **Recent** lists the last 5 folders. A folder given on the command line still opens directly.
- **Last folder opens directly:** after the first start, the app reopens the folder opened last, without a dialog or the start screen.
- **Switch folders without a restart:** a folder button next to the app name returns to the start screen (desktop window only).

## 0.7.1 (2026-12-21)

- **New skin, Dark 2026:** a dark skin in the colours of VS Code's "2026 Dark" theme (Settings, Skin).
- **No more empty windows in the Windows app:** git and the Claude CLI now run without a console window. Before, the Windows file opened an empty black window for every git call, several per repo while the file list loaded.
- **Files with HTML open formatted:** files with HTML tags or comments (such as this project's README with `<details>`) no longer drop to Markdown mode with a warning. HTML shows as a grey box or chip with its raw text and is saved exactly as written. Images are kept too (before, saving removed them).
- **Fixed damage on save:** bold text at the start of a table cell or around inline code lost its `**`, a line break right after bold text or a link lost its space, and relative links with a folder (`docs/guide.md`) lost their link.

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
