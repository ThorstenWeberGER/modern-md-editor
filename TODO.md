# To do

Open items, newest first. Each one goes into `SPEC.md` before it is built.

- **Format bar also opens with a right click.** Today it appears only when text is selected. A right click in the document opens the same bar at the cursor, also with nothing selected, so the new image and table buttons below can be used on an empty line.
- **Image button in the format bar.** Inserts an image that is already in the repo or folder.
  - Wanted: the button inserts `![alt](path)` and puts the cursor in the path. While you type, a list suggests the folders and image files found in the repo, as VS Code does for paths. Same rules as for showing images: only inside the repo or folder, no hidden folders, image files only.
  - If that is too much work: the button only inserts `![alt](path)` to fill in by hand.
- **Table button in the format bar.** Inserts a table of three by three cells, each filled with `x` as a placeholder. The slash menu already inserts an empty 3 x 3 table with a header row; reuse that.
- **Show HTML as formatted content.** Today HTML in a file shows as a grey box with its raw text. It should show the way GitHub shows it, for example `<details>`, `<kbd>` or a centred image. The file must still be saved exactly as written.
  - To decide first: `SPEC.md` says HTML is never run or rendered, as a protection against harmful code in a file. Showing it needs a fixed list of safe tags, and never scripts. Changing that rule needs the owner's OK.
- **VS Code Marketplace: rejected, one week cooldown (reply seen 22 Dec 2026).** The scan refused 1.0.0 and 1.0.2 as "suspicious content". Support reviewed it: the content "does not align with the VS Marketplace policy", without naming a rule. They ask for a cooldown of one week, then a new request.
  - Until support answers again: no upload and no `v*` tag (a tag publishes).
  - Changed for 1.0.3 (a guess, the cause is unknown): no keywords, shorter plugin README, each AI service named once, neutral AI wording in the interface.
  - After the week: write to VSMarketplace@microsoft.com again, list these changes and ask which policy section is meant.
  - When cleared: set the date of 1.0.3 in `CHANGELOG.md`, tag `v1.0.3`, then fill in the result in `docs/publishing-vscode-marketplace.md`.
  - Optional: also publish to Open VSX (Cursor, VSCodium): needs the secret `OVSX_PAT` and the namespace, see the guide.
- **Done in 1.0.3: neutral AI wording instead of Claude branding.** "Ask AI", "AI assistant" and a speech bubble. Settings keep the real names of the services.

- **One folder at a time instead of several repos side by side.** We do not want several repos connected at the same time. The app works on one repo or one local folder; you only switch between them (Change). Take out the option to add a repo or folder (Clone into the open folder, the repo list with several entries), and keep Open folder, Clone Git repo and Recent on the start screen.
- **Ctrl + / Ctrl − / Ctrl 0 zoom in the Windows, Mac and Linux app, like in VS Code.** The desktop window and browser mode get bigger or smaller text with Ctrl and + or −, and back to normal with Ctrl 0 (Cmd on Mac). The size is remembered between starts. In the VS Code plugin VS Code's own zoom already does this.
- **Done in 0.10.1: plugin controls sized like VS Code.** Text sizes already followed VS Code (13 px interface, 14 px document at the defaults). The controls did not: the top bar was 52 px tall, Ask Claude 33 px, the buttons in medium weight. Now the bar is 35 px and the buttons 26 px, in normal weight, like VS Code's own. Still open: the plugin uses the skin's fonts, not VS Code's interface font (`--vscode-font-family`); decide whether the top bar and Claude panel should switch to it.
