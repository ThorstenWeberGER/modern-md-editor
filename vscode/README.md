# Modern MD Editor for VS Code

**Edit markdown files as a clean, formatted document inside VS Code.**

Open any `.md` file and write without seeing the symbols. Select text and a toolbar appears for bold, headings, lists, links and quotes. A right click opens it too, to insert a table or an image from your workspace. Type `/` on an empty line to insert a heading, list or table. VS Code saves the file, and its Source Control view commits and pushes as usual.

![A sentence selected in the document, with the formatting toolbar above it](https://raw.githubusercontent.com/ThorstenWeberGER/modern-md-editor/main/docs/images/toolbar.png)

## How to use it

1. Open a `.md` file and click **Open in Modern MD Editor** in the editor title bar, or right-click the file in the Explorer.
2. Select text to format it.
3. **Reopen as Text** goes back to VS Code's text editor.

To open markdown files here every time, right-click a file's tab, choose **Reopen Editor With...**, then **Configure default editor for '*.md'...** and pick **Modern MD Editor**.

## Features

- **Pictures** stored in your workspace show in the text.
- **Diagrams:** Mermaid code blocks show as pictures in the colours of your theme. Click one to change its text.
- **HTML stays as it is:** harmless HTML shows as on GitHub, everything else as plain text in a grey box. Nothing in it runs, and it is saved exactly as written.
- **Follows your VS Code theme:** light, dark or high contrast, and it changes when you switch themes. The document is set in Literata, a serif made for reading on screen.
- **Colour themes** for the whole window: run **Preferences: Color Theme** and pick "Modern MD: ...".
- **Works offline.** Only the optional assistant needs a connection.

## Optional: AI assistant

Select a passage, click **Ask AI** and say what you want, such as "shorter". The assistant answers in a side panel. It changes the text only when you ask, and every change shows as a diff with an Undo button.

![VS Code with a markdown file open in Modern MD Editor: the formatted document in the middle, the AI assistant on the right](https://raw.githubusercontent.com/ThorstenWeberGER/modern-md-editor/main/docs/images/vscode.png)

It works through a service you choose with the gear: Claude Code, the Anthropic API or OpenRouter. You need your own account there, and it may cost money. If one of them is already set up on your computer, the editor uses it without further setup.

- **What is sent, and only when you ask:** the conversation, the passage and the file it belongs to. If you keep a personal instructions file for your AI tools, it is sent too; you can turn this off in the settings.
- **Keys:** API keys you enter are kept in VS Code's secret storage.

This is an independent open source project, not affiliated with any of these services.

[Source code, changelog and issues](https://github.com/ThorstenWeberGER/modern-md-editor)
