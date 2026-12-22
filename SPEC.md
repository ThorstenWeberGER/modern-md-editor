# Modern MD Editor: Spec (0.8.2)

## Goal
Open markdown files from local Git repos or plain folders, edit them in a Docs-style formatted editor, and save them to disk. In a Git repo, commit the changed files and push them to GitHub from a Source Control panel. Discuss any passage with an AI assistant in a side panel, and let it change the passage when you say so.

## Three ways to run it
- **Local app:** `python md_editor.py [folder]` opens the app in its own window (see Desktop window). Without a folder it reopens the folder opened last; on the very first start it shows the start screen. The window needs `pywebview` (`pip install pywebview`); everything else is Python standard library only. Without pywebview, or with `--browser`, it starts the local server and opens the browser instead (see Browser mode).
- **Executables:** the same app compiled with Nuitka (Python to C, with the Python runtime included) into one file per system (Windows, macOS, Linux), so no Python install is needed. Git must still be installed. The Windows file includes pywebview: it opens its own window and no console. Git and the Claude CLI also run without a console window, so no empty windows appear. The macOS and Linux files run in browser mode (see Known limits). Built by GitHub Actions on each system and attached to a GitHub release for each version tag.
- **VS Code plugin:** opens `.md` files in the same editor, AI panel and skins inside VS Code ("Open in Modern MD Editor", or Open With). VS Code owns the file: every change goes into VS Code's document, VS Code saves, and branches, commits and push use VS Code's own git tools. The git sidebar is not shown. Installed from the VS Code Marketplace or Open VSX (for VS Code forks such as Cursor and VSCodium), or from the `.vsix` file attached to each GitHub release.

## Desktop window
- One window titled "Modern MD Editor", using the system's web view (Windows: Edge WebView2, part of Windows 10 and 11; macOS: WebKit; Linux: GTK or Qt if installed). No web server, no port, no token.
- The page is loaded from the app's own `static/index.html` as a file. `static/desktop-shim.js` sets `window.MDE_HOST`, which sends every API call straight to Python (`pywebview.api.request(url, body)`). The calls, checks and answers are the same as in browser mode.
- **Last folder first:** without a folder on the command line, the window reopens the folder opened last (the newest of the recent folders), with no dialog. If none was opened yet, or it no longer exists, the start screen shows; if it now has no repos and no markdown files, the start screen shows with that message.
- **Start screen:** when no folder opens at start, the window opens at once and shows a start screen in its middle (like VS Code's welcome page), not a folder dialog. It offers:
  - **Open folder:** a folder dialog, starting at the folder opened last.
  - **Clone Git repo:** `owner/name` or a GitHub URL (the same rules as Add repo), then a folder dialog for where the clone goes. The repo is cloned into that folder, the folder opens and the new repo is selected. An existing folder name is refused.
  - **Recent:** the last 5 folders opened, newest first (saved as `recent` in the settings file). Folders that no longer exist are not shown. A click reopens one.
  - Cancel in a folder dialog leaves the start screen as it is. If the chosen folder has no repos and no markdown files, the start screen says so and stays. Closing the window quits.
- A folder given on the command line opens directly, without the start screen. If it has no repos and no markdown files, the start screen shows with that message.
- **Open another folder:** the **Change** button in the folder header (see Layout) returns to the start screen to switch folders. It asks first if there are unsaved changes or open threads. **Back** returns to the folder that is open.
- The window title shows the open folder.
- Skin and instructions are kept in the window's own storage under the config folder (`webview/`).
- If the window cannot start (no pywebview, or no web view on the system), the app falls back to browser mode and says why.

## Browser mode
- `--browser` starts the local server on 127.0.0.1, prints the URL with the token and opens it in the default browser. `--no-browser` does the same without opening it (tests and the smoke test use it).
- The server serves one folder for its whole run. The folder header shows it; its **Change** button says that another folder means starting the app again with that folder (no start screen in the browser).

## Versions
- One version number (Semantic Versioning) for the app, the executables and the plugin: `__version__` in `md_editor.py`, `version` in `vscode/package.json`, and the top entry of `CHANGELOG.md`. A test checks they match, and that a release tag (`v0.5.0`) matches too.
- The version shows at start-up, with `--version`, and at the bottom of Settings.
- Versions before 1.0.0 were published as GitHub pre-releases. From 1.0.0 on, releases are regular releases; a tag with a suffix (`v1.1.0-beta`) is still a pre-release.
- A version tag also publishes the plugin to the VS Code Marketplace and to Open VSX. The Marketplace uses Trusted Publishing (OIDC): no token or secret; the Trusted Publishing policy on the publisher page of `thorstenweberger` (marketplace.visualstudio.com/manage) trusts GitHub Actions, owner `ThorstenWeberGER`, repository `modern-md-editor`, workflow `build.yml`, no environment. These must match exactly (case-sensitive), or the token exchange is refused. Only the `marketplace` job may request an ID token (`id-token: write`). Open VSX uses the secret `OVSX_PAT`; without it that step is skipped. The store job needs only the tests and the plugin build, not the executables or the GitHub release: a slow or failed executable build (for example no free macOS runner) does not hold up the Marketplace, and a failed store publish does not stop the GitHub release. From 1.0.0 on, the plugin has no "Preview" label (`preview` is not set in `vscode/package.json`).
- The plugin's Marketplace listing: no `keywords` in `vscode/package.json`, no AI brand names in the description, and the plugin's README names each AI service only once, as an optional service you can connect. This is a guess at why the Marketplace rejected 1.0.0 and 1.0.2 as "suspicious content"; Microsoft has not named the cause.
- **Neutral AI wording:** the interface says "Ask AI" and "AI assistant" and shows a speech bubble, never Claude's name or mark. Only Settings and the messages about a backend use the real names (Claude CLI, Anthropic API, OpenRouter, "Use my Claude instructions"), because there you pick that service. The prompt says "You are an AI assistant" and names no model.
- The plugin has an icon (`vscode/icon.png`, 256x256, rendered from `vscode/icon.html`) and its own README (`vscode/README.md`), shown on the Marketplace page. Its pictures use full `https://` addresses, because the Marketplace cannot load relative paths from a subfolder.

## Scope
- Repos: all Git repos found directly inside one parent folder (the folder given at start or opened from the start screen), or that folder itself. More repos can be added from inside the app by cloning from GitHub.
- Local folders (no Git): when the start folder is not a Git repo, each subfolder without Git that holds `.md` files, and the start folder itself if it has `.md` files directly in it.
- In a Git repo: only tracked `*.md` files. In a local folder: `*.md` files in it and its subfolders. Skipped: hidden files and folders, `node_modules`, `__pycache__`, `venv`, `site-packages`, nested Git repos, links. The start folder as a local folder lists only its own files (its subfolders are listed separately). At most 2000 files per folder.
- Save = write the file to disk, in repos too. Commit (the checked changed files, on the current branch or a new one) and Sync (pull fast-forward only, then push the current branch) are separate steps in Source Control. No pull request.

## Layout
- **Left sidebar, top section "Repository and Git"** (one block): the folder header, repo picker with an Add repo button, branch picker with a Fetch button, the main/master explanation, Save, status.
- **Folder header** (under the app name, like VS Code's Explorer title): the open folder's name, its full path as tooltip, and a **Change** button to open another folder (see Desktop window and Browser mode). Not in the VS Code plugin.
- **Left sidebar, below:** file filter and the file tree of the current repo and branch (see File browser), then Source Control at the bottom (Git repos only, see below). While the repos or files load, the list says "Loading…"; if loading fails, the error shows there instead.
- **Where you left off:** the app remembers, per open folder, the repo or local folder and the file open last. When that folder opens again (start, start screen, reload), the same repo is selected and the same file opens, if they still exist (the file must be in the repo's current file list; the branch is never switched for it). Otherwise the first repo is selected with no file open. A repo chosen by a clone wins. Kept in the page's storage like the skin; not in the VS Code plugin, which opens the file VS Code gives it.
- **Middle:** the editor on a page card. Top bar: file path, saved state, Formatted/Markdown switch, Ask AI (whole file or selection).
- **Right panel "AI assistant":** the conversation threads of the open file. Under 1100 px wide it moves below the editor.

## File browser
- **Tree,** like VS Code's Explorer: folders first, then files, each sorted by name (case ignored). A folder opens and closes with a click or with Enter or Space; its chevron shows which. Built in the page from the file list (`/api/files`): no extra server call, no other paths.
- Open folders are remembered per repo or local folder (localStorage, or the desktop window's storage). Opening a file opens the folders it sits in. The open file is highlighted.
- **Keyboard:** Tab reaches the tree. Up and Down move between rows, Right opens a folder (or moves into it), Left closes it (or moves to its parent folder), Home and End jump to the first and last row, Enter or Space opens a file.
- **Filter:** typing in the filter shows a flat list of the matching files with their folder path (match anywhere in the path, case ignored). Clearing it brings the tree back.
- **Go to file (Ctrl+P, or the button next to the filter):** a small dialog searches the files of every repo and local folder of the open folder as `repo/path`. Every word typed must appear in it; if none do, the letters in order are enough. Matches in the file name come first. Up and Down pick, Enter opens (switching repo first, with the usual unsaved-changes question), Escape or a click outside closes. The other repos' file lists are loaded when the dialog opens. Not in the VS Code plugin (Ctrl+P stays VS Code's).

## Look
- **Quiet (default skin):** warm neutral surfaces with soft contrast. Dark buttons for primary actions. Colour appears only in the AI mark, the highlighted passages, and diffs.
- **Type:** Schibsted Grotesk for the interface, Literata (a reading serif) for the document and headings, system monospace for paths and Markdown mode. Both fonts are bundled in `static/fonts/` (SIL Open Font License), never loaded from the web.
- **Icons** are inline SVG, not text symbols. Keyboard focus is always visible, and the file tree works with the keyboard. Reduced motion is respected.
- Under 1100 px the AI panel moves below the editor. Under 820 px the sidebar stacks above the editor.

## Settings and skins
- A **Settings** button (gear) in the top bar opens a small panel with three settings: the **skin**, the **AI backend** and **Use my Claude instructions**. Escape or a click outside closes it.
- A skin changes colours and fonts only. Layout, behaviour and the document's markdown never change.
- Skins: **Quiet** (default, as above), **Git block** (cobalt git section), and five bolder ones: **Contact sheet** (off-white, black, red; Instrument Serif and Sans), **Departure board** (signal yellow and black; Archivo), **Risograph** (paper, blue ink, pink; Big Shoulders Display and Work Sans), **Darkroom** (amber safelight, dark brown; Barlow Condensed and Barlow), **Distillation** (parchment, ink, rust; Familjen Grotesk and Newsreader). One dark skin: **Dark 2026** (the colours of VS Code's "2026 Dark" theme: near-black surfaces, grey text, steel-blue buttons and links; the system's own fonts, so it loads no font files).
- **Use my Claude instructions** (on by default): Ask AI also sends the user's own `CLAUDE.md` from `~/.claude` (or `CLAUDE_CONFIG_DIR`), so the assistant follows their writing rules. Only that file is used: hooks, MCP servers, permissions and other settings stay off. The thread rules about the change block are stated to come first. If the file does not exist, nothing is sent.
- Skin and instructions are kept in this browser (localStorage; in the desktop window in its storage folder; in VS Code in the plugin's state) and apply at once. Nothing is written to the repo. The last repo and file per folder (see Layout) are kept the same way.

## AI backend (Settings)
- **Backend:** Automatic (Claude CLI, then the Anthropic key, then the OpenRouter key; the first that is set up answers), Claude CLI, Anthropic API, or OpenRouter. Settings shows only the chosen one, or all three for Automatic.
- **Claude CLI:** shows whether the `claude` command is found. It is looked up on PATH, then in the folders its installers use (`~/.local/bin`, `~/.claude/local`, npm's global folder, `/opt/homebrew/bin`, `/usr/local/bin`), so a CLI installed while VS Code or the app was already running is found without a restart. If it is not found, the error says where it looked.
- **Anthropic API and OpenRouter:** an API key field and a model field. A key from Settings wins over the environment variable (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`). Default models: `claude-sonnet-5-5` (Anthropic, or `MDE_MODEL`) and `anthropic/claude-sonnet-5.5` (OpenRouter). An empty model field means the default.
- **Test connection** sends one tiny request ("Reply with the single word OK.") to that backend and shows the answer and the time, or the error.
- **Keys are write-only.** The page never gets a key back, only whether one is saved or comes from the environment. Remove key deletes it.
- **Keys are stored encrypted, never in plain text.** Local app and executables use the system's own store: Windows data protection (DPAPI, tied to the Windows login; the ciphertext sits in the settings file), the macOS Keychain, or the Linux Secret Service keyring (`secret-tool`; GNOME Keyring or KWallet). Without a keyring, saving a key is refused with a clear message; the environment variable still works. VS Code: VS Code's secret storage, which the system encrypts.
- Keys may contain only the characters API keys use (letters, digits and `. _ ~ + / = : -`), so no key can be read as a command.
- **Other settings** (backend, models): a JSON file in the user's config folder (`%APPDATA%\modern-md-editor\config.json` on Windows, `~/.config/modern-md-editor/config.json` elsewhere, or `MDE_CONFIG_DIR`), readable by the user only. In VS Code: the plugin's state.
- Every skin keeps text contrast at 4.5:1 or more and a visible focus ring. All fonts are bundled in `static/fonts/` (SIL Open Font License); a skin loads only its own fonts.

## Local folders
- Listed under "Local folders" in the picker (under "Git repos" for repos, when both exist).
- Branch, Fetch and the Source Control panel are hidden. A note says Save writes the file on this computer.
- **Save** writes the file in place, keeping its BOM and line endings. It writes a temp file next to it and swaps it in, so the file is never half written.
- **Outside changes are never overwritten.** Opening a file returns a `version` (SHA-256 of the bytes). Save sends it back and is refused with 409 if the file on disk differs. The editor shows the reason; the user reopens the file.
- No Git commands run for a local folder. In VS Code, any `.md` file opens the same way, with or without Git; VS Code saves it.

## Repos and branches
- **Repo picker** lists the discovered repos. Add repo takes `owner/name`, `https://github.com/owner/name` or `git@github.com:owner/name` and clones it into the parent folder with the user's git login. Other hosts are refused. An existing folder name is refused.
- **Branch picker** shows local branches, then remote branches that are not checked out yet. Fetch updates the remote list. Choosing a branch checks it out (a remote-only branch gets a local tracking branch) and reloads the file list.
- **Checkout is refused** if the repo has uncommitted changes to tracked files, or if the editor has unsaved changes the user does not discard.
- **Fetch** (labelled "Fetch", tooltip: refreshes the branch list and the ↑↓ counts, changes no files) runs `git fetch --prune origin`.
- **main or master:** the branch picker turns yellow and a note under it says "Commits on main go straight to the shared branch. Enter a new branch in Source Control to keep them apart." Detached HEAD: the note says commits need a new branch.

## Source Control (Git repos)
- **Save writes, Commit records, Sync uploads.** Save (button or Ctrl+S) only writes the open file, in repos the same way as in local folders, with the same `version` check (409 if the file changed on disk since it was opened; a save without a `version` is refused). Nothing is committed or pushed on Save.
- A compact panel at the bottom of the sidebar, below the file list. Its head line shows "Source Control", the current branch, and the counts against the upstream branch: `↑2 ↓1` (to push, to pull; `git rev-list --left-right --count @{u}...HEAD`, as of the last fetch), `✓` when level, "not on GitHub" when the branch has no upstream.
- **Changed files:** the markdown files from the app's own file list that `git status` shows as changed, each with a checkbox (all checked by default) and its state letter (M, A, D, R). Untracked files and files outside the list never show. Files staged outside the app are left as they are and never committed by it.
- **Commit message** and **New branch** fields, and **Commit** (reads "Commit N files" for more than one). Commit stages and commits only the checked files (`git commit --only -- <paths>`), with the message (default "Update <path>" or "Update N files"). It never pushes. With a new branch name it first creates that branch from HEAD, keeping the changes; a name that exists already (here or as a branch on GitHub) or is not valid is refused; on a detached HEAD a new branch is required. If the open file has unsaved changes, Commit asks to save it first.
- **Sync button** in the head line, named for what it does: **Publish** (no upstream: `git push -u origin <branch>`), **Push** (ahead), **Pull** (behind). It fetches the branch's remote first. Behind only: `git merge --ff-only @{u}` (a fast-forward pull, never a merge commit). Ahead: pushes the current branch under its own name (`<branch>:<branch>`), never `--force`, never another branch. Ahead and behind: the button reads **Diverged** and is disabled, with a note: merge in git, then Fetch.
- **Only a branch's own name.** If the branch follows a branch with another name (for example `origin/main`) or a local branch, the panel says so and offers no Sync; the server refuses it too. If the upstream is set but the branch on GitHub was deleted (for example after its pull request was merged), the panel says "deleted on GitHub" and offers no Publish, so the app never re-creates it. After a pull the file list and the open file reload (an open file with unsaved changes keeps them; Save then refuses if the file changed).
- **A failed push** keeps the commits; the message says so and shows git's text, and the button still reads Push (the ahead count stays), so a retry is one click.
- **Collapsed:** with nothing to commit and nothing to push or pull, the panel is one line.
- **Messages from git actions** (fetch, checkout, commit, sync) show in the panel and stay until dismissed (×) or replaced by the next git action; opening files or saving does not clear them. Switching repo clears them. Errors say where the user is, for example "Commit failed. Now on branch 'x' (new); your files are saved on disk, not committed."
- The panel refreshes after Save, Commit, Sync, Fetch, a branch switch, and when the window gets focus. A refresh never waits behind a running push (for example a sign-in): it keeps what is shown.
- Not shown for local folders and inside VS Code (VS Code has its own Source Control).

## Editor behaviour
- **Selection toolbar** (Formatted mode): bold, italic, strike, code, link, H1, H2, bullet list, numbered list, quote, table, image, and Ask AI. It also opens with a right click, at the pointer and without a selection; Escape or a click elsewhere closes it. Shift + right click keeps the normal menu.
- **Table button:** a table of 3 x 3 cells, each with `x`, below the current block (or in place of an empty line), with the first cell selected.
- **Image button:** a field with a list of the folders and image files in the open repo or folder (in VS Code: the workspace folder), one level at a time, plus images elsewhere whose path contains the text. Arrow keys move, Tab completes, Enter or a click opens a folder or inserts the image. It inserts `![description](path)` behind the cursor or selection, with the path from the open file and spaces encoded; without a description, the file name. A path that is not in the list is inserted as typed. Same folders skipped as for markdown files, at most 2000 images; images need not be committed.
- **Slash menu:** typing `/` in an empty paragraph offers heading 1-3, bullet list, numbered list, task list, quote, code block, table, divider.
- **Markdown mode:** the raw text, for exact control.
- **HTML and comments are kept as written.** Files with HTML tags or comments open in Formatted mode like any other file, and the HTML is saved byte for byte. It can be deleted in Formatted mode and edited in Markdown mode.
  - **Harmless HTML is shown**, as on GitHub: text and structure tags such as `<details>`, `<div>`, `<p>`, `<table>`, `<h1>`, `<kbd>`, `<sub>`, `<br>` and `<img>` (the fixed list `HTML_TAGS` in `src/editor.js`). Kept attributes: `align`, `colspan`, `rowspan`, `start`, `open`, `title` on `<abbr>`, and `width`/`height` on images. Everything else is left out: `style`, `class`, `id`, event attributes, and link targets (a link shows its address as a tooltip and does not open). Images follow the rules under Images.
  - **How it stays safe:** the HTML is read by the browser's parser in a document that runs and loads nothing. The page then builds new elements from the list. The HTML itself never goes into the page.
  - **Everything else shows as raw text**, as a grey box (block) or a small grey chip (inside a line): any other tag (`<script>`, `<style>`, `<iframe>`, `<form>`, `<svg>`), a tag without its partner, and comments. One tag outside the list makes its whole block raw text.
  - A pair of tags inside a line (`<kbd>Ctrl</kbd>`) formats the text between them, which stays editable.
- **Checklists:** a bullet list where every item starts with `[ ]` or `[x]` shows checkboxes you can tick, and saves as `- [ ]` / `- [x]` with its spacing kept. In numbered lists and lists where only some items have a box, `[ ]` stays as text.
- **Unchanged blocks keep their exact text.** On load the file is cut into its top-level blocks (paragraph, heading, list, table, code block, HTML block). On save, every block whose content was not changed is written back exactly as it was in the file, with the blank lines around it. Only new or edited blocks are written in the editor's own style (for example `| --- |` in a table, one line per paragraph). So opening a file in Formatted mode never restyles it, and the restyle notice does not show for normal markdown files.
- **Images** (`![alt](src)`) are kept and saved exactly as written. An image with a relative path shows as the picture, at most the width of the page: relative to the file (`shot.png`, `../img/shot.png`) or, with a leading `/`, to the repo or folder root (`/docs/shot.png`; in the VS Code plugin the workspace folder). Desktop window and browser mode: the page asks Python for it (`/api/image`), which sends it as a `data:` URL; any image file inside the repo or folder shows, committed or not. VS Code plugin: the page asks the plugin for it the same way (`path` from the workspace folder, or without one from the file's own folder), with the same rules, and the plugin sends it as a `data:` URL; the webview itself never loads workspace files. Web addresses (`https://...`; the app makes no outside requests), paths outside the repo or folder, hidden folders, other file types, files over 10 MB and files that do not load show the alt text in a small grey box, as does everything in the hosted preview. The same rules hold for `<img>` in HTML.
- Unedited files are never rewritten. Line endings (LF or CRLF), BOM and YAML front matter are kept. Loading a file is not undoable.

## Ask AI (threads in the right panel)
- **Start a thread:** select text and click Ask AI (toolbar or top bar). With nothing selected the thread is about the whole file. The thread opens in the right panel with a quote of the passage, and the passage stays highlighted in the document.
- **Discuss:** each thread is a conversation. The assistant explains, asks back or offers options (A, B, C). It does not change the document while discussing. Quick buttons: Shorter, Clearer, Fix grammar (these ask the assistant to change the passage right away).
- **Changes on request:** when your message asks for a change ("use B", "apply that", "make it shorter"), the assistant changes the passage itself. The thread shows the change as a word-level diff with an Undo button. Ctrl+Z also works. Nothing is written to disk until Save.
- **Pinned passage:** a thread follows its passage while you edit elsewhere. If the passage itself changed while the assistant was answering, the change is refused and the thread says so. If the passage was deleted, the thread says so and can only discuss.
- **Several threads** can be open. Clicking a thread makes it active and scrolls to its passage. A thread closes with its close button.
- **Threads live only while the file is open.** Switching file, branch, repo or editor mode closes them, after a warning. Nothing about them is saved.
- Backend: as chosen in Settings (see AI backend). If none is set up the thread says so and points to Settings. Every turn sends the thread's messages, the passage and the whole document (limit 150,000 characters).
- The Claude CLI runs in an empty temp folder with no access to the repo. Document text and messages are sent as data.
- The CLI runs with `--setting-sources project,local`, so the user's personal hooks, MCP servers and permissions never load. With **Use my Claude instructions** on, the personal `CLAUDE.md` is added with `--append-system-prompt-file` (Anthropic and OpenRouter: as the system prompt, first 20,000 characters). The change block may be followed by a closing line; the reply shows it. Two or more change blocks count as no change. A temp folder that cannot be deleted (Windows file lock) never discards a finished answer.

## Rules
- **Local only.** Desktop window: no network listener at all. Python answers only while the window shows the app's own page, so a page a link led to gets nothing. Browser mode: binds to 127.0.0.1, every API call needs the token printed at start, and the Host header must be localhost or 127.0.0.1. In both, the page's Content-Security-Policy allows scripts, styles, fonts and requests from the app itself only.
- **Path safety.** A request names a repo or local folder from the discovered list (a plain folder name inside the start folder) and a path from its file list (`git ls-files '*.md'`, or the local folder listing above). Anything else is refused. Images (`/api/image`) are the one exception: any png, jpg, gif, webp or svg file inside the repo or folder, at most 10 MB, never in a hidden folder (such as `.git`) and never through a link that leads outside; they are only read, never written. The open folder changes only to one the user picked in a folder dialog, or to one from the recent list Python keeps; the page cannot name any other folder. Browser mode cannot change it at all.
- **No silent damage.** A file is only written on Save. Save is refused if the file changed on disk since it was opened (repo or local folder). Commit commits only the files the user checked, each one from the app's file list. Sync pulls only by fast-forward and pushes only the current branch, never with `--force`; it never merges, resets or stashes. The app writes nothing else except its own settings file and the desktop window's storage folder next to it.
- **Keys stay encrypted and local.** API keys are stored only in the system's encrypted key store (see AI backend), never in plain text, are never sent to the page, and go only to the provider they belong to.
- **Failed push.** The commits stay local, the UI says the push failed, shows git's message and keeps a Push button for a retry.
- **Git never waits for typed input.** HTTPS prompts are off (a credential manager window still works). SSH runs in batch mode (`-o BatchMode=yes`, added to the user's own `core.sshCommand` if set), so a key with a passphrase that is not in ssh-agent fails at once with git's message instead of hanging.
- **Start-up output is printed at once**, so the URL with the token shows in Git Bash even if the browser does not open.

## API
Browser mode serves these over HTTP. The desktop window and the VS Code plugin answer the same calls without HTTP.

| Call | Purpose |
| --- | --- |
| GET `/api/repos` | Repos with current branch, and local folders (`local: true`) |
| GET `/api/files?repo=` | Tracked markdown paths, or the markdown files of a local folder |
| GET `/api/file?repo=&path=` | File content (LF-normalised) and `version` |
| GET `/api/image?repo=&path=` | An image file (`path` from the repo or folder root) as a `data:` URL in `url`. 404 if missing, 403 outside the folder or in a hidden folder, 415 not an image type, 413 over 10 MB |
| GET `/api/images?repo=` | Paths of the image files in the repo or folder, for the image button |
| GET `/api/branches?repo=&fetch=1` | Current, local and remote-only branches (`fetch=1` runs `git fetch --prune origin` first) |
| POST `/api/checkout` | Switch branch |
| GET `/api/workspace` | The open folder (or none), the recent folders, and whether this host can open folders (desktop window only) |
| POST `/api/open` | Desktop window: open a folder from a folder dialog, or `recent` (one of the recent folders). Returns the folder, or `cancelled` |
| POST `/api/clone` | Clone a GitHub repo into the parent folder. Desktop window with `pick: true`: ask for the parent folder first, then open it |
| POST `/api/save` | Write the file after the `version` check (repo and local folder; `version` required). Returns `saved`, the new `version`, `local`. 409 if the file changed on disk |
| GET `/api/status?repo=` | Source Control: `branch`, `upstream`, `ahead`, `behind`, `problem` (why Sync is not offered, or null), `changes` (`path`, `state`) of the listed files; `busy: true` while a commit or sync runs |
| POST `/api/commit` | Commit the checked `paths` (listed files with changes) with `message`, on the current branch or `new_branch`. Never pushes. Returns `sha`, `branch`, `count`, `status` |
| POST `/api/sync` | Current branch: fetch, fast-forward pull when behind, push when ahead (`-u` without upstream). Returns `pulled`, `pushed`, `push_error`, `status`; 409 when both sides changed or the branch follows another name or was deleted on GitHub |
| GET `/api/settings` | Backend, models, whether each key is set (never the key), the key store and any key store error |
| POST `/api/settings` | Change backend, save or remove a key, change a model |
| POST `/api/settings/test` | Send one tiny request to `cli`, `anthropic` or `openrouter`; returns `ok` with the answer and seconds, or the error |
| POST `/api/ask` | One thread turn: `messages` (role `user` or `claude`), `selection`, `document`, `personal` (true to add the user's `CLAUDE.md`). Returns `text` and, when the assistant changes the passage, `replacement` |

## Out of scope
Embedding real Claude Docs (a local page cannot open or create one), threads saved anywhere (they live only in the open tab), pull requests, merges and merge conflicts (pull is fast-forward only), stash or reset, creating or deleting files, adding or uploading images, showing images in the local app and executables, multi-user use, GitHub authentication (uses the local git login), a hosted version.

## VS Code plugin
- Custom editor for `*.md` with priority "option": VS Code's own text editor stays the default. Commands: **Open in Modern MD Editor** (editor title bar and Explorer menu) and **Reopen as Text**.
- The plugin never runs git and never asks for a GitHub login. A "Connect to GitHub" window in VS Code comes from VS Code's own git (for example `git.autofetch`) and Git Credential Manager.
- The webview loads only files from the plugin, under a Content-Security-Policy with a nonce. Images from the open file's workspace folder (or, without one, the file's own folder) come from the plugin as `data:` URLs, with the same checks as `/api/image`. It has no network access, so web images are not loaded; Ask AI runs in the plugin, with the same prompt (`shared/prompt.js`) and backends as the local app.
- Edits from the webview replace the document text in VS Code (keeping its line endings). Changes made elsewhere (text editor, git, undo there) reload the webview and close open threads, with a notice.
- Ctrl+S in the webview hands the latest text over first, then saves through VS Code.
- **Text size follows VS Code:** the document text (formatted view and Markdown mode) takes VS Code's editor font size (`editor.fontSize`, CSS variable `--vscode-editor-font-size`); the rest of the interface (top bar, AI panel, settings, buttons) takes VS Code's interface size (`--vscode-font-size`, the size of the sidebar text). Headings and small labels keep their ratio to these sizes. Both follow zoom and setting changes at once. `vscode/webview-shim.js` marks the page with `html.vscode`, and only CSS under that class uses these sizes; the local app, desktop window, executables and hosted preview keep their own sizes.
- **Controls sized like VS Code:** in the plugin the top bar is as tall as VS Code's own bars (35 px at 13 px interface text), buttons are 26 px high with normal weight text, like VS Code's buttons, and the mode switch and gear fit that height. These sizes scale with the interface size.
- **Colour themes:** the plugin also adds VS Code colour themes made from the skins, for the whole window (editor, sidebars, tabs, status bar, code). One light theme per light skin, named "Modern MD: <skin>", plus **Modern MD: Quiet Dark**, a dark version of Quiet that exists only in VS Code. Dark 2026 has no theme of its own: it copies VS Code's built-in "2026 Dark". Chosen in VS Code's own theme picker; they do not change the skin inside the Modern MD Editor tab.
- The light themes are generated from the skin colours in `static/app.css` when the plugin is built (`vscode/themes.js`), so they follow every skin change. Code colours use only each skin's own colours (ink, accent, button colour, insert and delete colours). Skins that are only two colours (Departure board, Darkroom) give code that is almost one colour, with bold keywords and italic comments.
- Every theme keeps text, code and line numbers at 4.5:1 contrast or more against their background; colours that fall short are darkened (or lightened in the dark theme) until they pass.

## Known limits
- A block edited in Formatted mode is written in the editor's own style (table spacing, list numbering, a paragraph over several lines becomes one line). Other blocks keep their text. If the file cannot be cut into blocks that match the editor's, the whole file is written in that style; a notice then shows about how many lines. Use Markdown mode to avoid it.
- The VS Code plugin and the macOS and Windows executables were tested by automated runs only (GitHub Actions and a stand-in for VS Code), not by a person on those systems.
- The macOS and Linux executables still open the browser (browser mode): their own window is not built or tested yet. `python md_editor.py` with pywebview installed gives the window on macOS, and on Linux with GTK or Qt.
- Executables are not code-signed. Windows SmartScreen warns on first start; macOS needs the quarantine flag removed (see README).
- A "Connect to GitHub" window (Git Credential Manager) appears when git needs a login: in the app on Fetch, Push/Pull/Publish, or Add repo, never at start. It belongs to git, not to the app. When two git commands ask at once, one sign-in can leave a second window open; closing it is safe once the first sign-in succeeded.
- The app pulls only by fast-forward. If both your branch and GitHub's have new commits, the panel shows Diverged; merge in git, then Fetch.

## Done when
1. Add a repo by name, pick repo and branch in the top sidebar section, see its files below.
2. Switch to an existing local branch and to a remote-only branch.
3. Select text, format it from the toolbar, insert a block with `/`.
4. Discuss a passage in a thread without the text changing, then ask the assistant to apply an option and see the passage change with a diff and Undo.
5. Save a file in a repo: it changes on disk, nothing is committed. In Source Control, uncheck one of two changed files, commit the other with a message on a new branch, then Publish: the commit is local first, then on the remote. A push that fails leaves a Push button and the ↑ count.
6. Pick a skin in Settings; it applies at once and is still set after a reload.
7. In Settings, test the Claude CLI, save an OpenRouter key and test it; the key is never shown again.
8. Open a `.md` file with the VS Code plugin, edit it, save with Ctrl+S, and see VS Code's git view show the change.
9. The executable for each system starts and serves the app. On Windows it opens its own window with no console and no server, and the page reaches Python.
10. Open a file in a folder without Git, save it, and see the file change on disk. A save after another program changed the file is refused.
11. A path outside the repo or folder, a bad token, a non-GitHub clone URL, a checkout with uncommitted changes, a save over a file changed on disk, a save without a version, and a Sync when both sides changed, when the branch follows another name, or when its branch on GitHub was deleted are refused.
12. In VS Code, pick "Modern MD: Quiet" (or another skin's theme) in the colour theme picker and see the window take the skin's colours.
13. Start the window for the first time without a folder: the start screen shows. Open a folder, clone a repo into a picked folder, and reopen a recent folder from it. Switch folders later with the Change button in the folder header.
14. Open and close a folder in the file tree, filter to a flat list, and open a file in another repo with Ctrl+P.
15. Open a file, close the app and start it again: the same folder, repo and file are open. While the file list loads it says "Loading…".
16. Open a README with `![shot](docs/shot.png)` in the Windows app and in browser mode: the picture shows. An image outside the folder, a web image and a missing file show their alt text.
17. Right-click an empty line: insert a table, then an image picked from the list. Open a file with `<details>` and a `<script>`: the first opens and closes, the second shows as raw text, and saving changes neither.
