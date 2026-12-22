# Publish a VS Code extension to the Marketplace automatically, without a token

This guide sets up a Microsoft account, a Marketplace publisher, a GitHub repository and a GitHub Actions workflow, so that every version tag (`v1.2.3`) publishes the extension to the VS Code Marketplace, and optionally to Open VSX (Cursor, VSCodium).

Publishing uses **Trusted Publishing (OIDC)**. No Personal Access Token (PAT), no Azure DevOps organization and no GitHub secret for the Marketplace. GitHub proves to the Marketplace which repository and workflow is publishing.

Status (Dec 2026): set up for Modern MD Editor, first publish with v1.0.0 (values in [This project](#this-project)). The last section, [Verification](#verification), lists what is not yet confirmed.

## Contents

1. [Why not a PAT](#why-not-a-pat)
2. [What you need](#what-you-need)
3. [Step 1: Microsoft account and publisher](#step-1-microsoft-account-and-publisher)
4. [Step 2: Extension manifest](#step-2-extension-manifest)
5. [Step 3: Trusted Publishing policy](#step-3-trusted-publishing-policy)
6. [Step 4: GitHub Actions workflow](#step-4-github-actions-workflow)
7. [Step 5: Release](#step-5-release)
8. [Optional: Open VSX](#optional-open-vsx)
9. [Errors and fixes](#errors-and-fixes)
10. [Verification](#verification)
11. [Appendix: brief for a Claude session](#appendix-brief-for-a-claude-session)

## Why not a PAT

- The classic way needs a PAT from an Azure DevOps organization. Creating an organization now needs an Azure subscription. A personal Microsoft account without one gets stuck: the form says "We couldn't find any subscriptions you have access to" and **Continue** does nothing, without an error.
- The Marketplace needs a *global* PAT ("All accessible organizations", scope Marketplace > Manage). Microsoft is retiring global PATs. Sources give 1 Dec 2026 and 27 Jan 2027.
- Trusted Publishing needs none of this. Do not create an Azure subscription to work around the form.

## What you need

| Item | Example (this project) |
|---|---|
| Microsoft account (Outlook, Hotmail or other) | the account that owns the publisher |
| Publisher ID, equals `publisher` in `package.json` | `thorstenweberger` |
| GitHub repository `<OWNER>/<REPO>` | `ThorstenWeberGER/modern-md-editor` |
| Workflow file that publishes | `.github/workflows/build.yml` |
| Public or private repository | public |
| Node.js 22+ and `@vscode/vsce` 4.0.0+ in the publishing job | Node 22, `@vscode/vsce@4` |

## Step 1: Microsoft account and publisher

1. Open https://marketplace.visualstudio.com/manage and sign in with the Microsoft account. Create one at https://account.microsoft.com if needed. Turn on two-factor authentication.
2. Click **Create publisher**.
   - **ID**: lowercase letters, digits and hyphens, for example `thorstenweberger`. It cannot be changed later and becomes part of the extension ID (`<publisher>.<name>`).
   - **Name**: the display name on the Marketplace.
   - Optional: description, logo, website, source code link (Details page).
3. Open `https://marketplace.visualstudio.com/manage/publishers/<PUBLISHER_ID>` and check that you are **Owner**.

No Azure DevOps organization is needed for any of this.

## Step 2: Extension manifest

`package.json` of the extension needs at least:

```json
{
  "name": "my-extension",
  "displayName": "My Extension",
  "publisher": "<PUBLISHER_ID>",
  "version": "0.1.0",
  "engines": { "vscode": "^1.85.0" },
  "license": "MIT",
  "icon": "icon.png",
  "repository": { "type": "git", "url": "https://github.com/<OWNER>/<REPO>" }
}
```

- `publisher` must equal the publisher ID exactly.
- `icon`: PNG, at least 128x128 (SVG is not allowed).
- The README next to `package.json` becomes the Marketplace page. Use full `https://` addresses for images when the extension lives in a subfolder of the repository.
- Be careful with other companies' brand names in `displayName`: Microsoft asks for names that cannot be mistaken for another product. Naming the services the extension uses in the README is fine.
- Optional: `"preview": true` shows the "Preview" label on the Marketplace (this project set it before 1.0.0).
- Check the package locally: `npx @vscode/vsce@4 package` writes a `.vsix`. Install it with **Extensions: Install from VSIX...** to try it.

## Step 3: Trusted Publishing policy

On `https://marketplace.visualstudio.com/manage/publishers/<PUBLISHER_ID>`:

1. Open the tab **Trusted Publishing** and expand **Create**.
2. Enter:

   | Field | Value |
   |---|---|
   | Policy name | `Release workflow` |
   | Provider | GitHub Actions |
   | Repository owner | `<OWNER>`: the exact GitHub login, case-sensitive |
   | Repository | `<REPO>`: without the owner |
   | Workflow | `<WORKFLOW>.yml`: the file name only, not the path |
   | Environment | empty, unless the publishing job uses a GitHub environment; then its exact name |

3. Click **Create**. Under **Manage** the policy must show status **Active**, and GitHub IDs for owner and repository (proof that both names exist). "Last used: Never" is normal until the first publish.

Tips from setting it up in the browser:
- The form fields ignore pasted values set by automation. Click each field and type.
- Buttons on Microsoft pages sometimes seem to do nothing. Check whether a new tab opened in the background before clicking again.
- **Private repository:** run the workflow within 48 hours of creating the policy, or it expires and must be reopened.

## Step 4: GitHub Actions workflow

The file name must equal the **Workflow** field of the policy. Renaming the file breaks publishing until the policy is updated.

Minimal complete workflow (`.github/workflows/<WORKFLOW>.yml`), for an extension in the repository root:

```yaml
name: build

on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:

permissions:
  contents: read            # top level stays read-only

jobs:
  package:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: "22" }
      - run: npm ci
      - run: npx --yes @vscode/vsce@4 package -o extension.vsix
      - uses: actions/upload-artifact@v7
        with: { name: extension.vsix, path: extension.vsix }

  marketplace:
    if: startsWith(github.ref, 'refs/tags/v')
    needs: package
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write       # lets the job request the GitHub OIDC token; only here
    env:
      OVSX_PAT: ${{ secrets.OVSX_PAT }}
    steps:
      - uses: actions/setup-node@v7
        with: { node-version: "22" }
      - uses: actions/download-artifact@v8
        with: { name: extension.vsix, path: . }
      - name: VS Code Marketplace
        run: npx --yes @vscode/vsce@4 publish --oidc --packagePath extension.vsix
      - name: Open VSX
        if: ${{ !cancelled() && env.OVSX_PAT != '' }}
        run: npx --yes ovsx publish extension.vsix --pat "$OVSX_PAT"
```

Rules:
- `id-token: write` only on the publishing job. Top-level permissions stay `contents: read`.
- `@vscode/vsce` 4.0.0+ and Node 22+. Older versions do not know `--oidc`.
- No `VSCE_PAT` secret anywhere. Delete an old one in Settings > Secrets and variables > Actions.
- `!cancelled()` lets Open VSX still run when the Marketplace step fails.
- Let the publishing job `needs:` only the job that builds the `.vsix`. If it also waits for other builds (executables, a GitHub release), a busy runner (macOS especially) can hold up the Marketplace for hours.
- Extension in a subfolder: add `working-directory: <folder>` to the package steps and point `path` of the upload at `<folder>/extension.vsix`.

## Step 5: Release

1. Raise `version` in `package.json` (and wherever else the project keeps it, such as a changelog).
2. Commit and push to `main`. Wait for the checks to pass.
3. Set and push a tag that equals the version:

   ```sh
   git tag v0.1.0
   git push origin v0.1.0
   ```

4. Watch the run: `gh run watch` or the Actions tab. The `marketplace` job should end with `Published <publisher>.<name> v0.1.0`.
5. Check the extension on the publisher page and at `https://marketplace.visualstudio.com/items?itemName=<PUBLISHER_ID>.<name>`. The Marketplace verifies a new version for a few minutes before it shows.

The Marketplace refuses a version that already exists. For a new attempt, raise the version.

## Optional: Open VSX

Open VSX serves VS Code forks such as Cursor and VSCodium. It needs no Azure.

1. Log in at https://open-vsx.org with GitHub.
2. Sign the publisher agreement; it needs an Eclipse account linked in the profile.
3. Settings > Access Tokens > generate a token.
4. Create the namespace once, locally: `npx ovsx create-namespace <PUBLISHER_ID> --pat <token>`.
5. Store the token as the repository secret `OVSX_PAT` (Settings > Secrets and variables > Actions). Paste it there yourself; never put it in a chat or a file.

Without `OVSX_PAT` the workflow skips Open VSX.

## Errors and fixes

| Symptom | Cause | Fix |
|---|---|---|
| Azure DevOps form says no subscription, **Continue** does nothing | Organizations now need an Azure subscription | Do not use a PAT. Use Trusted Publishing |
| Token exchange refused | Owner, repository or workflow name in the policy differs (case-sensitive) | Compare with the GitHub URL and the file name, fix the policy |
| Job cannot request an OIDC token | `id-token: write` missing on the job | Add it to the publishing job |
| `--oidc` unknown, or Node error | vsce below 4.0.0 or Node below 22 | `@vscode/vsce@4`, Node 22 |
| Re-run fails, token already used | Each GitHub token can be exchanged once; the Marketplace credential lasts 15 minutes | Re-run the whole job, not one step |
| Policy expired | Private repository, no run within 48 hours of creating the policy | Reopen the policy, run again |
| Publisher not found or not allowed | `publisher` in `package.json` differs from the publisher ID | Make them equal |
| Version already exists | That version was published before | Raise the version, tag again |
| `Your extension has suspicious content. Please fix your extension metadata, or contact support` | The Marketplace's automatic content scan. Sign-in worked; the package was refused. The message names no reason. Many new publishers hit it in 2026 (issues in github.com/microsoft/vsmarketplace) | Email VSMarketplace@microsoft.com from the publisher's account: publisher, extension ID, version, time of the attempt, link to the source. Microsoft answers every GitHub issue about it with that address. Do not keep retrying: one publisher reported a blocked account after repeated refusals. A refused version number can be used again (reported by another developer, not tested here). For this project, removing "Claude" from the description and keywords did not help |
| Open VSX skipped after a Marketplace error | Default step condition `success()` | `if: ${{ !cancelled() && ... }}` |

## Verification

- The policy shows **Active**, and "Last used" changes after the first publish.
- `vsce publish --oidc --packagePath <file>.vsix` works together: confirmed by this project's v1.0.0 run (sign-in and upload succeeded).
- Publishing with a personal Microsoft account and no Azure DevOps organization: sign-in confirmed by the same run.

## This project

| Item | Value |
|---|---|
| Publisher | `thorstenweberger` |
| Extension | `thorstenweberger.modern-md-editor`, folder `vscode/` |
| Policy | Release workflow, GitHub Actions, `ThorstenWeberGER` / `modern-md-editor` / `build.yml`, no environment |
| Publishing job | `marketplace` in [build.yml](../.github/workflows/build.yml), after the tests and the plugin build only |
| Open VSX | secret `OVSX_PAT`, optional |
| First tagged run | v1.0.0: Trusted Publishing signed in and uploaded; the Marketplace refused the content ("suspicious content", Claude in the metadata). v1.0.1 without it: no run, macOS runners were busy for hours and the publishing job waited for them. v1.0.2 (publishing job needs only the plugin build): ran without waiting for macOS, refused again as "suspicious content". Support then confirmed the refusal without naming a rule and asked for a one-week cooldown before a new request. 1.1.0 is prepared, not published |

## Appendix: brief for a Claude session

Give this to a Claude session (Claude in Chrome for part A, Claude Code for part B) to do the setup for another extension. Fill in the placeholders first.

> **Task:** set up automatic publishing of a VS Code extension. Every version tag (`v*`) publishes it to the VS Code Marketplace, optionally to Open VSX. Use Marketplace Trusted Publishing (OIDC). Do not use a PAT, do not create an Azure DevOps organization.
>
> **Values:** Publisher ID `<PUBLISHER_ID>` (equals `publisher` in `package.json`); repository `<OWNER>/<REPO>`; workflow `.github/workflows/<WORKFLOW>.yml`; repository public or private; Microsoft account `<EMAIL>`.
>
> **Rules:**
> - Logins, passwords, 2FA codes and CAPTCHAs are done by me. Stop and ask.
> - Never create or delete tokens, secrets, organizations, subscriptions, publishers or extensions.
> - Before every browser step, check that the signed-in account (top right) owns the publisher.
> - If a page looks different from this description, stop and describe what you see. Do not guess.
> - Commits to `main` and version tags need my go-ahead. Show the exact change first.
>
> **Part A, browser:** follow [Step 3](#step-3-trusted-publishing-policy) of this guide. Confirm the publisher exists and I am Owner; stop if the ID differs.
>
> **Part B, repository:** follow [Step 4](#step-4-github-actions-workflow). Change only the publishing job. Update docs and spec in the same change: Marketplace uses Trusted Publishing with no secret, where the policy lives, and that owner, repository and workflow name must match exactly. Make sure the version is the same everywhere, set the tag only after I approve, watch the publishing job and check the extension on the publisher page.
>
> **Final report, no secrets:** publisher and account used; policy fields and status; workflow change and commit; tag; result of the publishing job with the exact error text if any; Open VSX done, skipped or where stopped.
