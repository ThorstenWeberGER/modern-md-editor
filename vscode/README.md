# Modern MD Editor for VS Code

**Select any passage in a markdown file, then format it on the spot or ask Claude about it. Claude knows exactly which words you mean.**

Open any `.md` file as a clean, formatted document. Select a few words and a toolbar appears: make them bold, turn them into a heading or a list, or click **Ask Claude** and type what you want, such as "shorter" or "is this clear to a new colleague?". It works like a comment in a shared document, except Claude answers in the side panel and can make the edit for you. You never copy text into a chat window or explain where it sits in the file.

Claude changes the text only when you tell it to, and every change shows as a highlighted diff with an Undo button. VS Code saves the file, and its Source Control view commits and pushes as usual.

![A sentence selected in the document, with the toolbar above it: bold, italic, strikethrough, code, link, headings, lists, quote and Ask Claude](https://raw.githubusercontent.com/ThorstenWeberGER/modern-md-editor/main/docs/images/toolbar.png)

## How to use it

1. Open a `.md` file and click **Open in Modern MD Editor** in the editor title bar, or right-click the file in the Explorer. **Reopen as Text** goes back to VS Code's text editor.
2. Select text. The toolbar appears above it. Its buttons change the formatting right away.
3. Click **Ask Claude** on the toolbar and say what you want. Claude gets the passage and the file around it, then explains, asks back or offers options. Say "use B" and it rewrites the passage. Removed words show struck out, new words marked, and one click undoes the change.

![VS Code with a markdown file open in Modern MD Editor: the formatted document in the middle, the conversation with Claude on the right](https://raw.githubusercontent.com/ThorstenWeberGER/modern-md-editor/main/docs/images/vscode.png)

Editing, formatting and saving work offline. Only Claude needs a connection.

## Make it the default for markdown

VS Code opens `.md` files in its own text editor and offers this one as a choice. To open them here every time, open any `.md` file, right-click its tab, choose **Reopen Editor With...**, then **Configure default editor for '*.md'...** and pick **Modern MD Editor**. Or add this to your `settings.json`:

```json
"workbench.editorAssociations": { "*.md": "modernMdEditor.editor" }
```

**Reopen as Text** still opens the plain text when you need it. To undo, pick **Text Editor** the same way, or remove the line.

## Connect Claude

Click the gear in the editor's top bar and pick one:

- **Claude Code**, signed in with your Claude account. Easiest if you already use it.
- An **Anthropic API key** from [console.anthropic.com](https://console.anthropic.com). You pay per use.
- An **OpenRouter key** from [openrouter.ai](https://openrouter.ai). You pay per use.

**Test connection** checks that it works. API keys go to VS Code's secret storage, which your system encrypts.

## What else it does

- **Images:** pictures stored in your workspace, such as `![Shot](docs/shot.png)`, show as pictures.
- **HTML stays as it is:** `<details>` or `<!-- comments -->` show as a grey box and are saved exactly as written.
- **Eight skins**, from quiet to bold, with all fonts bundled.
- **Colour themes:** the light skins as VS Code colour themes for the whole window, plus **Quiet Dark**. Run **Preferences: Color Theme** and pick "Modern MD: ...". They do not change the skin inside the editor tab.

## Good to know

- The plugin never runs git and never asks for a GitHub login. A "Connect to GitHub" window comes from VS Code's own automatic fetch; turn off **Git: Autofetch** to stop it at start.
- Claude sees only the passage you selected and the file it belongs to.

Source, changelog and the standalone app for Windows, Mac and Linux: [github.com/ThorstenWeberGER/modern-md-editor](https://github.com/ThorstenWeberGER/modern-md-editor)
