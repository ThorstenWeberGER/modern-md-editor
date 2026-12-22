# To do

Open items, newest first. Each one goes into `SPEC.md` before it is built.

- **VS Code Marketplace: rejected, one week cooldown (reply seen 22 Dec 2026).** The scan refused 1.0.0 and 1.0.2 as "suspicious content". Support reviewed it: the content "does not align with the VS Marketplace policy", without naming a rule. They ask for a cooldown of one week, then a new request.
  - Until support answers again: no upload and no `v*` tag (a tag publishes).
  - Changed for 1.1.0 (a guess, the cause is unknown): no keywords, shorter plugin README, each AI service named once, neutral AI wording in the interface.
  - After the week: write to VSMarketplace@microsoft.com again, list these changes and ask which policy section is meant.
  - When cleared: set the date of 1.1.0 in `CHANGELOG.md`, tag `v1.1.0`, then fill in the result in `docs/publishing-vscode-marketplace.md`.
  - With the release of 1.1.0: remove the "not released yet" note from "Good to know" in `README.md`. Once the plugin is in the Marketplace: put the badge and "search for Modern MD Editor" back under "Use it in VS Code".
  - Optional: also publish to Open VSX (Cursor, VSCodium): needs the secret `OVSX_PAT` and the namespace, see the guide.
