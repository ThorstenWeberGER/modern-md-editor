# Modern MD Editor for VS Code

**Edit markdown like a normal document, and talk each change through with Claude first.**

Open any `.md` file as a clean, formatted document. Select a passage, ask Claude about it in a side panel, and Claude changes the text only when you say so. Every change shows as a highlighted diff with an Undo button. VS Code saves the file, and its Source Control view commits and pushes as usual.

![VS Code with a markdown file open in Modern MD Editor: the formatted document in the middle, the conversation with Claude on the right](https://raw.githubusercontent.com/ThorstenWeberGER/modern-md-editor/main/docs/images/vscode.png)

## How to use it

1. Open a `.md` file.
2. Click **Open in Modern MD Editor** in the editor title bar, or right-click the file in the Explorer. **Reopen as Text** goes back to VS Code's text editor.
3. Select text and click **Ask Claude**. Claude explains, asks back or offers options. Say "use B" and it rewrites the passage.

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
- Early version (before 1.0): it works and is tested, but details may still change.

Source, changelog and the standalone app for Windows, Mac and Linux: [github.com/ThorstenWeberGER/modern-md-editor](https://github.com/ThorstenWeberGER/modern-md-editor)
