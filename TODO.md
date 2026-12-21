# To do

Open items, newest first. Each one goes into `SPEC.md` before it is built.

- **One folder at a time instead of several repos side by side.** We do not want several repos connected at the same time. The app works on one repo or one local folder; you only switch between them (Change). Take out the option to add a repo or folder (Clone into the open folder, the repo list with several entries), and keep Open folder, Clone Git repo and Recent on the start screen.
- **Ctrl + / Ctrl − / Ctrl 0 zoom in the Windows, Mac and Linux app, like in VS Code.** The desktop window and browser mode get bigger or smaller text with Ctrl and + or −, and back to normal with Ctrl 0 (Cmd on Mac). The size is remembered between starts. In the VS Code plugin VS Code's own zoom already does this.
- **Done in 0.10.1: plugin controls sized like VS Code.** Text sizes already followed VS Code (13 px interface, 14 px document at the defaults). The controls did not: the top bar was 52 px tall, Ask Claude 33 px, the buttons in medium weight. Now the bar is 35 px and the buttons 26 px, in normal weight, like VS Code's own. Still open: the plugin uses the skin's fonts, not VS Code's interface font (`--vscode-font-family`); decide whether the top bar and Claude panel should switch to it.
