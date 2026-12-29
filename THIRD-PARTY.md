# Third-party code and fonts

Modern MD Editor is licensed under the MIT License (see `LICENSE`). It bundles the following work, each under its own licence.

## Editor bundle (`static/editor.js`)

Built from `src/editor.js` with esbuild (`npm run build`). It contains:

| Package | Version | Licence |
|---|---|---|
| Tiptap (`@tiptap/core`, `@tiptap/pm`, `@tiptap/starter-kit` and the link, table, task list extensions) | 2.27.3 | MIT |
| tiptap-markdown | 0.8.10 | MIT |
| ProseMirror (model, state, view, transform, commands, history, keymap, tables, markdown, schema-list, dropcursor, gapcursor) | 1.x | MIT |
| markdown-it, linkify-it, mdurl, uc.micro, punycode.js | 15.2.0 and others | MIT |
| markdown-it-task-lists | 2.1.1 | ISC |
| entities | 8.1.0 | BSD-2-Clause |
| linkifyjs, orderedmap, rope-sequence, w3c-keyname | various | MIT |

Each package's licence text is in its folder under `node_modules/` after `npm install`.

## Diagram library (`static/mermaid.js`)

Built from `src/mermaid.js` with esbuild (`npm run build`): Mermaid 13.0.0, MIT. It contains code adapted from d3 and other projects; all licence texts are in `static/mermaid-LICENSE.txt`.

## Executables

All executables are compiled with Nuitka (Apache-2.0) and include Python (PSF License).

The Windows file (`packaging/build_exe.py` with pywebview installed) also bundles Python and these packages:

| Package | Version | Licence |
|---|---|---|
| pywebview (with its WebView2 loader DLLs) | 6.2.1 | BSD-3-Clause |
| pythonnet, clr_loader | 3.x, 0.3.x | MIT |
| proxy_tools, bottle (installed with pywebview, not used: the app starts no server in the window) | various | MIT |

Microsoft Edge WebView2 itself is part of Windows and is not bundled.

## Fonts (`static/fonts/`)

All fonts are under the SIL Open Font License 1.1. The licence text with each copyright line is next to the font files (`OFL-<name>.txt`).

Schibsted Grotesk, Literata, Instrument Serif, Instrument Sans, IBM Plex Mono, Archivo, Big Shoulders Display, Work Sans, Barlow, Barlow Condensed, Familjen Grotesk, Newsreader. The woff2 files come from the Fontsource npm packages (`@fontsource/<name>`), Latin subset.

## Banner fonts (`docs/fonts/`, used only to render `docs/hero-banner.png`)

Inter and JetBrains Mono, SIL Open Font License 1.1, from the Fontsource npm packages. Licence texts: `docs/fonts/OFL-inter.txt`, `docs/fonts/OFL-jetbrains-mono.txt`.
