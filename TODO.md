# To do

Open items, newest first. Each one goes into `SPEC.md` before it is built.

## VS Code plugin: text size follows VS Code

- **Wish:** the plugin takes its text sizes from the rest of VS Code instead of using its own.
  - The document text adapts automatically, in the formatted view and in Markdown mode.
  - The other text in the plugin (top bar, Claude panel, settings, buttons) is the same size as the rest of VS Code's interface.
- **Why:** in VS Code the editor should feel like part of the window. Text that is bigger or smaller than the rest looks out of place.
- **Hint:** VS Code gives every webview its sizes as CSS variables: `--vscode-font-size` (interface) and `--vscode-editor-font-size` (editor). They change when the user zooms or changes the setting. Only the plugin should use them; the local app and the executables keep their own sizes.
- **Done when:** changing VS Code's zoom or `editor.fontSize` changes the plugin's text, and its interface text matches the size of VS Code's sidebar text.
