// VS Code colour themes made from the editor's skins (static/app.css). build.js writes them to themes/.
// One light theme per skin, plus Quiet Dark, which exists only here. See SPEC.md, "VS Code plugin".
'use strict';
const fs = require('fs');
const path = require('path');

const SKINS = [
  ['quiet', 'Quiet'], ['git', 'Git block'], ['contact', 'Contact sheet'], ['departure', 'Departure board'],
  ['riso', 'Risograph'], ['darkroom', 'Darkroom'], ['distill', 'Distillation'],
];

// Quiet Dark: the Quiet palette at night (warm near-black surfaces, the same clay accent).
const QUIET_DARK = {
  ground: '#1f1e1d', panel: '#262624', rail: '#222120', hover: '#31302d', tint: '#3d3b37', line: '#34332f', 'line-strong': '#4a4843',
  ink: '#f0eee6', 'ink-2': '#d9d6cc', 'ink-soft': '#a8a59b', btn: '#e8e6dd', 'btn-hi': '#ffffff', 'btn-ink': '#1f1e1d', 'btn-icon': '#c2613f',
  clay: '#e08a68', mark: '#43362a', 'mark-on': '#584430', 'mark-line': '#b5835a', warn: '#d9a74a', 'warn-bg': '#3a3020', 'warn-line': '#6b5428',
  err: '#e8806c', focus: '#a8a59b', ins: '#263a2b', 'ins-ink': '#8fca9c', del: '#432823', 'del-ink': '#eb9d8d',
};

// ---- Colour helpers
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t)); // t = 0 gives a, 1 gives b
function luminance(h) {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
// Darken (on a light background) or lighten (on a dark one) until the colour reaches the ratio.
function readable(fg, bg, ratio = 4.5) {
  const to = luminance(bg) > 0.18 ? '#000000' : '#ffffff';
  for (let t = 0; t <= 1; t += 0.02) { const c = mix(fg, to, t); if (contrast(c, bg) >= ratio) return c; }
  return to;
}
// Selected text: the accent mixed into the page until it stands out (1.6:1 against the page) while text on it
// stays readable (4.5:1). The tint of the skins is too close to the page for a selection.
function selection(p, accent) {
  for (let t = 0.1; t <= 0.9; t += 0.02) {
    const c = mix(p.panel, accent, t);
    if (contrast(c, p.panel) >= 1.6) return contrast(p.ink, c) >= 4.5 ? c : mix(p.panel, accent, t - 0.02);
  }
  return mix(p.panel, accent, 0.3);
}
// The first colour that is clearly different from ink, else ink (two-colour skins).
const distinct = (p, ...names) => names.map((n) => p[n]).find((c) => contrast(c, p.ink) > 1.6) || p.ink;

// ---- Read the skins from app.css
function readSkins(css, list = SKINS) {
  const block = (sel) => {
    const at = css.indexOf(sel + ' {');
    if (at < 0) throw new Error('app.css has no block ' + sel);
    const body = css.slice(at, css.indexOf('}', at));
    const vars = {};
    for (const m of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) vars[m[1]] = m[2].toLowerCase();
    return vars;
  };
  const root = block(':root');
  return list.map(([id, name]) => ({ id, name, p: id === 'quiet' ? root : { ...root, ...block(`html[data-skin="${id}"]`) } }));
}

// ---- One theme from one palette
function makeTheme(name, p, dark) {
  const bg = p.panel;
  const on = (c, back = bg) => readable(c, back);
  const accent = on(distinct(p, 'clay', 'btn'));
  // Second code colour: the first skin colour clearly apart from both ink and the accent (else ink).
  const far = (a, b, d) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])) >= d;
  const second = ['btn', 'btn-hi', 'mark-line', 'warn'].map((n) => on(p[n])).find((c) => far(c, p.ink, 80) && far(c, accent, 45)) || p.ink;
  const string = on(p['ins-ink']);
  const number = on(p['del-ink']);
  const soft = on(p['ink-soft']);
  const lineHi = mix(p.panel, p.ground, 0.5);
  const sel = p.sel || selection(p, accent); // the skin's own (app.css), or made here (Quiet Dark)
  const colors = {
    foreground: p.ink, descriptionForeground: soft, disabledForeground: p['ink-soft'], errorForeground: on(p.err),
    focusBorder: p.focus, 'selection.background': sel, 'icon.foreground': p['ink-soft'],
    'widget.shadow': dark ? '#00000066' : '#2826201f', 'widget.border': p['line-strong'],
    'textLink.foreground': accent, 'textLink.activeForeground': accent,
    'textBlockQuote.background': p.ground, 'textBlockQuote.border': p['mark-line'],
    'textCodeBlock.background': p.ground, 'textPreformat.foreground': p.ink, 'textSeparator.foreground': p.line,

    'editor.background': bg, 'editor.foreground': p.ink,
    'editorCursor.foreground': accent, 'editor.lineHighlightBackground': lineHi, 'editor.lineHighlightBorder': lineHi,
    'editor.selectionBackground': sel, 'editor.inactiveSelectionBackground': mix(p.panel, sel, 0.6),
    'editor.selectionHighlightBackground': p.mark, 'editor.wordHighlightBackground': p.hover,
    'editor.wordHighlightStrongBackground': p.mark,
    'editor.findMatchBackground': p['mark-on'], 'editor.findMatchBorder': p['mark-line'],
    'editor.findMatchHighlightBackground': p.mark, 'editor.findRangeHighlightBackground': p.hover,
    'editor.rangeHighlightBackground': p.mark + '80', 'editor.hoverHighlightBackground': p.mark + '80',
    'editorLineNumber.foreground': soft, 'editorLineNumber.activeForeground': p.ink,
    'editorWhitespace.foreground': p['line-strong'], 'editorRuler.foreground': p.line,
    'editorIndentGuide.background1': p.line, 'editorIndentGuide.activeBackground1': p['line-strong'],
    'editorBracketMatch.background': p.mark, 'editorBracketMatch.border': p['mark-line'],
    'editorBracketHighlight.foreground1': soft, 'editorBracketHighlight.foreground2': accent, 'editorBracketHighlight.foreground3': second,
    'editorGutter.background': bg, 'editorGutter.addedBackground': p['ins-ink'],
    'editorGutter.modifiedBackground': p['mark-line'], 'editorGutter.deletedBackground': p['del-ink'],
    'editorError.foreground': p.err, 'editorWarning.foreground': p.warn, 'editorInfo.foreground': second,
    'editorLink.activeForeground': accent, 'editorCodeLens.foreground': soft,
    'editorOverviewRuler.border': p.line, 'editorOverviewRuler.findMatchForeground': p['mark-line'],
    'editorWidget.background': p.panel, 'editorWidget.foreground': p.ink, 'editorWidget.border': p['line-strong'],
    'editorHoverWidget.background': p.panel, 'editorHoverWidget.border': p['line-strong'],
    'editorSuggestWidget.background': p.panel, 'editorSuggestWidget.border': p['line-strong'],
    'editorSuggestWidget.selectedBackground': p.tint, 'editorSuggestWidget.highlightForeground': accent,
    'editorGroup.border': p.line, 'editorGroupHeader.tabsBackground': p.ground, 'editorGroupHeader.tabsBorder': p.line,
    'diffEditor.insertedTextBackground': p.ins + 'cc', 'diffEditor.insertedLineBackground': p.ins + '80',
    'diffEditor.removedTextBackground': p.del + 'cc', 'diffEditor.removedLineBackground': p.del + '80',
    'scrollbarSlider.background': p['line-strong'] + '80', 'scrollbarSlider.hoverBackground': p['line-strong'],
    'scrollbarSlider.activeBackground': p['ink-soft'] + '80',
    'breadcrumb.background': bg, 'breadcrumb.foreground': soft, 'breadcrumb.focusForeground': p.ink,

    'titleBar.activeBackground': p.ground, 'titleBar.activeForeground': p.ink,
    'titleBar.inactiveBackground': p.ground, 'titleBar.inactiveForeground': on(p['ink-soft'], p.ground), 'titleBar.border': p.line,
    'activityBar.background': p.rail, 'activityBar.foreground': p.ink, 'activityBar.inactiveForeground': on(p['ink-soft'], p.rail),
    'activityBar.border': p.line, 'activityBar.activeBorder': accent,
    'activityBarBadge.background': p.btn, 'activityBarBadge.foreground': p['btn-ink'],
    'sideBar.background': p.rail, 'sideBar.foreground': p.ink, 'sideBar.border': p.line,
    'sideBarTitle.foreground': on(p['ink-soft'], p.rail),
    'sideBarSectionHeader.background': p.rail, 'sideBarSectionHeader.foreground': p.ink, 'sideBarSectionHeader.border': p.line,
    'list.activeSelectionBackground': p.tint, 'list.activeSelectionForeground': p.ink,
    'list.inactiveSelectionBackground': p.hover, 'list.inactiveSelectionForeground': p.ink,
    'list.hoverBackground': p.hover, 'list.hoverForeground': p.ink, 'list.focusOutline': p.focus,
    'list.highlightForeground': on(accent, p.tint), 'tree.indentGuidesStroke': p['line-strong'],
    'tab.activeBackground': bg, 'tab.activeForeground': p.ink, 'tab.activeBorderTop': accent,
    'tab.inactiveBackground': p.ground, 'tab.inactiveForeground': on(p['ink-soft'], p.ground),
    'tab.hoverBackground': p.hover, 'tab.border': p.line,
    'panel.background': p.ground, 'panel.border': p.line,
    'panelTitle.activeForeground': p.ink, 'panelTitle.activeBorder': accent, 'panelTitle.inactiveForeground': on(p['ink-soft'], p.ground),
    'terminal.background': p.ground, 'terminal.foreground': p.ink, 'terminalCursor.foreground': accent,
    'statusBar.background': p.btn, 'statusBar.foreground': p['btn-ink'], 'statusBar.border': p.btn,
    'statusBar.noFolderBackground': p.btn, 'statusBar.debuggingBackground': p['warn-bg'], 'statusBar.debuggingForeground': p.ink,
    'statusBarItem.hoverBackground': p['btn-hi'], 'statusBarItem.remoteBackground': p['btn-hi'], 'statusBarItem.remoteForeground': p['btn-ink'],
    'button.background': p.btn, 'button.foreground': p['btn-ink'], 'button.hoverBackground': p['btn-hi'],
    'button.secondaryBackground': p.hover, 'button.secondaryForeground': p.ink, 'button.secondaryHoverBackground': p.tint,
    'badge.background': p.btn, 'badge.foreground': p['btn-ink'], 'progressBar.background': accent,
    'input.background': p.panel, 'input.foreground': p.ink, 'input.border': p['line-strong'], 'input.placeholderForeground': soft,
    'inputOption.activeBorder': p.focus, 'inputOption.activeBackground': p.tint,
    'dropdown.background': p.panel, 'dropdown.foreground': p.ink, 'dropdown.border': p['line-strong'],
    'checkbox.background': p.panel, 'checkbox.border': p['line-strong'], 'checkbox.foreground': p.ink,
    'quickInput.background': p.panel, 'quickInput.foreground': p.ink, 'quickInputList.focusBackground': p.tint,
    'quickInputList.focusForeground': p.ink, 'pickerGroup.foreground': accent, 'pickerGroup.border': p.line,
    'menu.background': p.panel, 'menu.foreground': p.ink, 'menu.selectionBackground': p.tint, 'menu.selectionForeground': p.ink,
    'menu.separatorBackground': p.line, 'menu.border': p['line-strong'],
    'notifications.background': p.panel, 'notifications.foreground': p.ink, 'notifications.border': p['line-strong'],
    'notificationCenterHeader.background': p.rail,
    'peekView.border': p['mark-line'], 'peekViewEditor.background': p.ground, 'peekViewResult.background': p.rail,
    'peekViewTitle.background': p.rail, 'peekViewEditor.matchHighlightBackground': p['mark-on'],
    'gitDecoration.addedResourceForeground': on(p['ins-ink'], p.rail), 'gitDecoration.untrackedResourceForeground': on(p['ins-ink'], p.rail),
    'gitDecoration.modifiedResourceForeground': on(p['mark-line'], p.rail), 'gitDecoration.deletedResourceForeground': on(p['del-ink'], p.rail),
    'gitDecoration.conflictingResourceForeground': on(p.err, p.rail), 'gitDecoration.ignoredResourceForeground': p['ink-soft'],
  };
  const tok = (scope, foreground, fontStyle) => ({ scope, settings: fontStyle ? { foreground, fontStyle } : { foreground } });
  const tokenColors = [
    tok(['comment', 'punctuation.definition.comment'], soft, 'italic'),
    tok(['keyword', 'storage', 'storage.type', 'keyword.control', 'keyword.operator.new'], accent, 'bold'),
    tok(['keyword.operator', 'punctuation'], p['ink-2']),
    tok(['string', 'markup.inline.raw', 'markup.fenced_code', 'string.other.link.description'], string),
    tok(['constant.numeric', 'constant.language', 'constant.character', 'support.constant', 'variable.other.constant'], number),
    tok(['entity.name.function', 'support.function', 'meta.function-call'], second),
    tok(['entity.name.type', 'entity.name.class', 'support.type', 'support.class', 'entity.other.inherited-class'], second, 'italic'),
    tok(['entity.name.tag', 'entity.other.attribute-name'], accent),
    tok(['variable', 'variable.parameter', 'meta.definition.variable'], p.ink),
    tok(['invalid'], on(p.err)),
    tok(['markup.heading', 'entity.name.section'], accent, 'bold'),
    tok(['markup.bold'], p.ink, 'bold'),
    tok(['markup.italic'], p.ink, 'italic'),
    tok(['markup.strikethrough'], soft, 'strikethrough'),
    tok(['markup.underline.link', 'string.other.link', 'markup.link'], accent, 'underline'),
    tok(['markup.quote'], soft, 'italic'),
    tok(['markup.list', 'punctuation.definition.list.begin'], accent),
    tok(['markup.inserted'], string), tok(['markup.deleted'], number), tok(['markup.changed'], second),
  ];
  return { $schema: 'vscode://schemas/color-theme', name, type: dark ? 'dark' : 'light', semanticHighlighting: true, colors, tokenColors };
}

// All themes: [{ file, label, uiTheme, theme }]. file is relative to the plugin folder.
function buildThemes(css) {
  const out = readSkins(css).map(({ id, name, p }) => ({ id, name, p, dark: false }));
  out.splice(1, 0, { id: 'quiet-dark', name: 'Quiet Dark', p: QUIET_DARK, dark: true });
  return out.map(({ id, name, p, dark }) => ({
    file: `themes/${id}-color-theme.json`, label: `Modern MD: ${name}`, uiTheme: dark ? 'vs-dark' : 'vs',
    theme: makeTheme(`Modern MD: ${name}`, p, dark),
  }));
}

function writeThemes(root, pluginDir) {
  const css = fs.readFileSync(path.join(root, 'static', 'app.css'), 'utf8');
  const themes = buildThemes(css);
  fs.rmSync(path.join(pluginDir, 'themes'), { recursive: true, force: true });
  fs.mkdirSync(path.join(pluginDir, 'themes'), { recursive: true });
  for (const t of themes) fs.writeFileSync(path.join(pluginDir, t.file), JSON.stringify(t.theme, null, 2) + '\n');
  return themes;
}

module.exports = { buildThemes, writeThemes, contrast, readSkins, SKINS, selection, readable, distinct };
