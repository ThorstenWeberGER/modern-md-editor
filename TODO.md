# To do

Open items, newest first. Each one goes into `SPEC.md` before it is built.

- **VS Code Marketplace: rejected, one week cooldown (reply seen 22 Dec 2026).** The scan refused 1.0.0 and 1.0.2 as "suspicious content". Support reviewed it: the content "does not align with the VS Marketplace policy", without naming a rule. They ask for a cooldown of one week, then a new request.
  - Until support answers again: no upload and no `v*` tag (a tag publishes).
  - Changed for 1.1.0 (a guess, the cause is unknown): no keywords, shorter plugin README, each AI service named once, neutral AI wording in the interface.
  - After the week: write to VSMarketplace@microsoft.com again, list these changes and ask which policy section is meant.
  - When cleared: set the date of 1.1.0 in `CHANGELOG.md`, tag `v1.1.0`, then fill in the result in `docs/publishing-vscode-marketplace.md`.
  - With the release of 1.1.0: remove the "not released yet" note from "Good to know" in `README.md`. Once the plugin is in the Marketplace: put the badge and "search for Modern MD Editor" back under "Use it in VS Code".
  - Optional: also publish to Open VSX (Cursor, VSCodium): needs the secret `OVSX_PAT` and the namespace, see the guide.
- **Done in 1.1.0: neutral AI wording instead of Claude branding.** "Ask AI", "AI assistant" and a speech bubble. Settings keep the real names of the services.

- **One folder at a time instead of several repos side by side.** We do not want several repos connected at the same time. The app works on one repo or one local folder; you only switch between them (Change). Take out the option to add a repo or folder (Clone into the open folder, the repo list with several entries), and keep Open folder, Clone Git repo and Recent on the start screen.
- **Ctrl + / Ctrl − / Ctrl 0 zoom in the Windows, Mac and Linux app, like in VS Code.** The desktop window and browser mode get bigger or smaller text with Ctrl and + or −, and back to normal with Ctrl 0 (Cmd on Mac). The size is remembered between starts. In the VS Code plugin VS Code's own zoom already does this.
- **Done in 0.10.1: plugin controls sized like VS Code.** Text sizes already followed VS Code (13 px interface, 14 px document at the defaults). The controls did not: the top bar was 52 px tall, Ask Claude 33 px, the buttons in medium weight. Now the bar is 35 px and the buttons 26 px, in normal weight, like VS Code's own. Still open: the plugin uses the skin's fonts, not VS Code's interface font (`--vscode-font-family`); decide whether the top bar and Claude panel should switch to it.
