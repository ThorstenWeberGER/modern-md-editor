// Colour themes: they match the skins in static/app.css and package.json, and all text keeps 4.5:1 contrast.
// Run: node vscode/build.js && node vscode/test/test_themes.js
'use strict';
const fs = require('fs');
const path = require('path');
const { buildThemes, readSkins, contrast, SKINS } = require('../themes');

const PLUGIN = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(PLUGIN, '..', 'static', 'app.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'package.json'), 'utf8'));
const problems = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };

const expected = buildThemes(css);
const listed = pkg.contributes.themes || [];
check(listed.length === SKINS.length + 1, `package.json lists ${listed.length} themes, expected ${SKINS.length + 1}`);
check(JSON.stringify(listed) === JSON.stringify(expected.map((t) => ({ label: t.label, uiTheme: t.uiTheme, path: './' + t.file }))),
  'package.json themes do not match vscode/themes.js (labels, order or paths)');

const skins = Object.fromEntries(readSkins(css).map((s) => [s.id, s.p]));
const TEXT = [ // [foreground, background] pairs that carry text
  ['editor.foreground', 'editor.background'], ['editorLineNumber.foreground', 'editor.background'],
  ['editorLineNumber.activeForeground', 'editor.background'], ['sideBar.foreground', 'sideBar.background'],
  ['sideBarTitle.foreground', 'sideBar.background'], ['activityBar.inactiveForeground', 'activityBar.background'],
  ['tab.activeForeground', 'tab.activeBackground'], ['tab.inactiveForeground', 'tab.inactiveBackground'],
  ['titleBar.activeForeground', 'titleBar.activeBackground'], ['titleBar.inactiveForeground', 'titleBar.inactiveBackground'],
  ['statusBar.foreground', 'statusBar.background'], ['button.foreground', 'button.background'],
  ['badge.foreground', 'badge.background'], ['list.activeSelectionForeground', 'list.activeSelectionBackground'],
  ['list.highlightForeground', 'list.activeSelectionBackground'], ['input.foreground', 'input.background'],
  ['input.placeholderForeground', 'input.background'], ['menu.foreground', 'menu.background'],
  ['textLink.foreground', 'editor.background'], ['descriptionForeground', 'editor.background'],
  ['terminal.foreground', 'terminal.background'], ['breadcrumb.foreground', 'breadcrumb.background'],
  ['panelTitle.inactiveForeground', 'panel.background'], ['gitDecoration.modifiedResourceForeground', 'sideBar.background'],
  ['gitDecoration.addedResourceForeground', 'sideBar.background'], ['gitDecoration.deletedResourceForeground', 'sideBar.background'],
];

for (const t of expected) {
  const file = path.join(PLUGIN, t.file);
  if (!fs.existsSync(file)) { problems.push(`${t.file} missing: run node vscode/build.js`); continue; }
  const theme = JSON.parse(fs.readFileSync(file, 'utf8'));
  const c = theme.colors;
  check(JSON.stringify(theme) === JSON.stringify(t.theme), `${t.file} is out of date: run node vscode/build.js`);
  check(theme.name === t.label, `${t.file}: name ${theme.name} is not ${t.label}`);
  check(theme.type === (t.uiTheme === 'vs-dark' ? 'dark' : 'light'), `${t.file}: type ${theme.type} does not fit ${t.uiTheme}`);
  for (const [k, v] of Object.entries(c)) check(/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v), `${t.file}: ${k} = ${v} is not a colour`);
  for (const [fg, bg] of TEXT) {
    const r = contrast(c[fg], c[bg]);
    check(r >= 4.5, `${t.label}: ${fg} on ${bg} has contrast ${r.toFixed(2)}, needs 4.5`);
  }
  for (const tc of theme.tokenColors) {
    const r = contrast(tc.settings.foreground, c['editor.background']);
    check(r >= 4.5, `${t.label}: code colour for ${tc.scope[0]} has contrast ${r.toFixed(2)}, needs 4.5`);
  }
  const sel = c['editor.selectionBackground'], selPage = contrast(sel, c['editor.background']), selText = contrast(c['editor.foreground'], sel);
  check(selPage >= 1.6 && selText >= 4.5, `${t.label}: selection ${sel} stands out ${selPage.toFixed(2)} (needs 1.6), text on it ${selText.toFixed(2)} (needs 4.5)`);
  const id = path.basename(t.file).replace('-color-theme.json', '');
  if (skins[id]) { // a light theme follows its skin
    check(c['editor.background'] === skins[id].panel, `${t.label}: editor background ${c['editor.background']} is not the skin's ${skins[id].panel}`);
    check(c['editor.foreground'] === skins[id].ink, `${t.label}: editor text ${c['editor.foreground']} is not the skin's ${skins[id].ink}`);
    check(sel === skins[id].sel, `${t.label}: selection ${sel} is not the skin's ${skins[id].sel}`);
    check(c['sideBar.background'] === skins[id].rail, `${t.label}: sidebar ${c['sideBar.background']} is not the skin's ${skins[id].rail}`);
  } else {
    check(id === 'quiet-dark' && theme.type === 'dark', `${t.label}: unexpected theme without a skin`);
  }
}

// Selected text in the app: every skin's --sel stands out from its page, and text on it stays readable.
for (const s of readSkins(css, [...SKINS, ['dark2026', 'Dark 2026']])) {
  const a = contrast(s.p.sel, s.p.panel), b = contrast(s.p.ink, s.p.sel);
  check(a >= 1.6 && b >= 4.5, `skin ${s.name}: selection ${s.p.sel} stands out ${a.toFixed(2)} (needs 1.6), text on it ${b.toFixed(2)} (needs 4.5)`);
}

console.log(problems.length ? problems.join('\n') : `${expected.length} themes checked. ALL PASSED`);
process.exit(problems.length ? 1 : 0);
