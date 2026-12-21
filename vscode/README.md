# Modern MD Editor for VS Code

Opens markdown files in a document-style editor with a Claude panel. Select a passage, talk it through with Claude, and Claude changes the text only when you say so. VS Code saves the file, and its Source Control view commits and pushes.

- **Open:** click **Open in Modern MD Editor** in the editor title bar of a `.md` file, or right-click it in the Explorer. **Reopen as Text** goes back.
- **AI backend:** the gear in the top bar. Claude CLI, Anthropic API or OpenRouter, each with Test connection. API keys go to VS Code's secret storage, which your system encrypts.
- **Skins:** seven, from quiet to bold. All fonts are bundled.
- **Colour themes:** the seven skins as VS Code colour themes for the whole window, plus **Quiet Dark**. Run **Preferences: Color Theme** and pick "Modern MD: ...". They do not change the skin inside the editor tab.

Source, rules and the standalone app: https://github.com/ThorstenWeberGER/modern-md-editor
