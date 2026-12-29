// Tests the VS Code plugin without VS Code: a stand-in for the `vscode` module runs extension.js,
// and Chromium renders the real webview HTML (with its Content-Security-Policy) and talks to it.
// Run: node vscode/test/test_vscode.js   (needs Playwright and `node vscode/build.js` first;
// uses the fake claude CLI from tests/setup_repos.sh when it is on PATH)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const Module = require('module');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '..');
const fails = [];
const check = (name, ok, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  ' + JSON.stringify(extra))); if (!ok) fails.push(name); };

// ---- a small stand-in for the vscode API
const listeners = { change: [] };
class Range { constructor(a, b, c, d) { Object.assign(this, { a, b, c, d }); } }
class WorkspaceEdit { constructor() { this.ops = []; } replace(uri, range, text) { this.ops.push({ uri, text }); } }
const Uri = {
  file: (p) => ({ fsPath: p, toString: () => 'file://' + p }),
  joinPath: (u, ...p) => Uri.file(path.join(u.fsPath, ...p)),
};
const docs = new Map();
const vscode = {
  Uri, Range, WorkspaceEdit, EndOfLine: { LF: 1, CRLF: 2 },
  workspace: {
    getWorkspaceFolder: (u) => ({ name: 'demo', uri: Uri.file(path.dirname(path.dirname(u.fsPath))) }),
    onDidChangeTextDocument: (cb) => { listeners.change.push(cb); return { dispose() {} }; },
    applyEdit: async (edit) => { for (const op of edit.ops) docs.get(op.uri.toString()).set(op.text); return true; },
  },
  window: { registerCustomEditorProvider: (type, p) => { vscode._provider = p; return { dispose() {} }; } },
  commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async () => {} },
};
const resolve0 = Module._resolveFilename;
Module._resolveFilename = function (req, ...a) { return req === 'vscode' ? 'vscode' : resolve0.call(this, req, ...a); };
require.cache.vscode = { id: 'vscode', filename: 'vscode', loaded: true, exports: vscode };

function makeDoc(file, eol) {
  let text = fs.readFileSync(file, 'utf8');
  const doc = {
    uri: Uri.file(file), eol, saves: 0,
    getText: () => text,
    get lineCount() { return text.split('\n').length; },
    set(t) { text = t; this.dirty = true; for (const cb of listeners.change) cb({ document: doc, contentChanges: [{}] }); },
    save: async () => { fs.writeFileSync(file, text); doc.dirty = false; doc.saves++; return true; },
  };
  docs.set(doc.uri.toString(), doc);
  return doc;
}
function makeContext() {
  const state = new Map(), secrets = new Map();
  return {
    extensionUri: Uri.file(EXT), subscriptions: [], _secrets: secrets, _state: state,
    globalState: { get: (k) => state.get(k), update: async (k, v) => { state.set(k, v); } },
    secrets: { get: async (k) => secrets.get(k), store: async (k, v) => { secrets.set(k, v); }, delete: async (k) => { secrets.delete(k); } },
  };
}

(async () => {
  // a folder that looks like a repo, with a CRLF file
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mde-vsc-'));
  fs.mkdirSync(path.join(root, '.git')); fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/docs-update\n');
  fs.mkdirSync(path.join(root, 'docs'));
  const file = path.join(root, 'docs', 'guide.md');
  fs.writeFileSync(file, '# Guide\r\n\r\nFirst paragraph.\r\n\r\nSecond paragraph.\r\n');
  process.env.CLAUDE_CONFIG_DIR = path.join(root, 'no-claude-config');

  const ext = require(path.join(EXT, 'extension.js'));
  const context = makeContext();
  ext.activate(context);
  const provider = vscode._provider;
  check('provider registered', !!provider);

  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

  let onMessage = null;
  // media files at /, any other file at /ws/<absolute path> (like VS Code's resource URLs)
  const webviewUrl = (p) => {
    const rel = path.relative(path.join(EXT, 'media'), p);
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) return 'http://mde.test/' + rel.split(path.sep).join('/');
    return 'http://mde.test/ws/' + encodeURI(p.split(path.sep).join('/').replace(/^\//, ''));
  };
  const panel = {
    active: true,
    webview: {
      options: {}, html: '', cspSource: 'http://mde.test',
      asWebviewUri: (u) => ({ toString: () => webviewUrl(u.fsPath) }),
      postMessage: async (m) => { await page.evaluate((x) => window.postMessage(x, '*'), m); return true; },
      onDidReceiveMessage: (cb) => { onMessage = cb; return { dispose() {} }; },
    },
    onDidDispose: () => ({ dispose() {} }),
    onDidChangeViewState: () => ({ dispose() {} }),
  };
  let current = panel;
  const doc = makeDoc(file, vscode.EndOfLine.CRLF);
  await provider.resolveCustomTextEditor(doc, panel, {});
  check('webview html has CSP with nonce', /Content-Security-Policy/.test(panel.webview.html) && /script-src 'nonce-/.test(panel.webview.html));

  await page.exposeFunction('__toHost', (s) => onMessage(JSON.parse(s)));
  await page.addInitScript(() => { window.acquireVsCodeApi = () => ({ postMessage: (m) => window.__toHost(JSON.stringify(m)) }); });
  await page.route('http://mde.test/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/webview') return route.fulfill({ body: current.webview.html, contentType: 'text/html' });
    if (u.pathname.startsWith('/ws/')) return route.fulfill({ status: 404, body: '' }); // the webview never loads workspace files
    const f = path.join(EXT, 'media', decodeURIComponent(u.pathname));
    if (!f.startsWith(path.join(EXT, 'media')) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    const type = f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : f.endsWith('.woff2') ? 'font/woff2' : 'text/plain';
    return route.fulfill({ body: fs.readFileSync(f), contentType: type });
  });
  await page.goto('http://mde.test/webview');
  await page.locator('#editor h1').waitFor();
  check('file opens in the formatted editor', (await page.locator('#editor h1').innerText()) === 'Guide');
  check('git sidebar hidden, path shown', !(await page.locator('.side').isVisible()) && (await page.locator('#path').innerText()) === 'docs/guide.md');
  check('opening does not change the file', doc.getText() === '# Guide\r\n\r\nFirst paragraph.\r\n\r\nSecond paragraph.\r\n' && !doc.dirty);

  // typing goes to the VS Code document, with its CRLF line endings
  await page.locator('#editor p', { hasText: 'First paragraph' }).click();
  await page.keyboard.press('End'); await page.keyboard.type(' Added.');
  await page.waitForFunction(() => true, null, { timeout: 400 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 400));
  check('edit reaches the document, CRLF kept', doc.dirty && doc.getText().includes('First paragraph. Added.\r\n'), doc.getText());
  await page.keyboard.press('Control+p');
  check('Ctrl+P stays with VS Code (no Go to file dialog)', await page.locator('#quick').isHidden());
  await page.keyboard.press('Control+s');
  await new Promise((r) => setTimeout(r, 300));
  check('Ctrl+S saves through VS Code', doc.saves === 1 && fs.readFileSync(file, 'utf8').includes('Added.'), doc.saves);

  // a change made elsewhere shows up in the webview
  doc.set('# Guide\r\n\r\nChanged outside.\r\n');
  await page.locator('#editor p', { hasText: 'Changed outside.' }).waitFor({ timeout: 3000 });
  check('outside change shown in the editor', (await page.locator('#editor p').count()) === 1);

  // text sizes follow VS Code's CSS variables (VS Code sets them on <html> and updates them live)
  doc.set('# Guide\r\n\r\nChanged outside.\r\n\r\n```\r\ncode\r\n```\r\n\r\n<section>raw html</section>\r\n');
  await page.locator('#editor .md-html').waitFor({ timeout: 3000 });
  const sizes = (ui, ed) => page.evaluate(([u, e]) => {
    const r = document.documentElement.style;
    if (u) { r.setProperty('--vscode-font-size', u); r.setProperty('--vscode-editor-font-size', e); }
    const f = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
    return { vscode: document.documentElement.classList.contains('vscode'), body: f('body'), button: f('#settings-btn'), path: f('#path'),
      doc: f('.ProseMirror'), h1: f('#editor h1'), source: f('#source'), pre: f('#editor pre'), html: f('#editor .md-html') };
  }, [ui, ed]);
  const near = (a, b) => Math.abs(a - b) < 0.05;
  let s = await sizes(null, null);
  check('plugin marks the page as VS Code', s.vscode, s);
  s = await sizes('13px', '17px');
  // VS Code puts its own default style before the page's: body { padding: 0 20px }
  const bar = await page.evaluate(() => {
    const st = document.createElement('style'); st.textContent = 'body { padding: 0 20px; }'; document.head.prepend(st);
    document.documentElement.style.setProperty('--vscode-font-family', '"VS Font", sans-serif');
    const b = document.querySelector('.bar').getBoundingClientRect(), g = document.getElementById('settings-btn').getBoundingClientRect();
    const font = (q) => getComputedStyle(document.querySelector(q)).fontFamily.replace(/"/g, '');
    const out = { left: b.left, right: innerWidth - b.right, gear: innerWidth - g.right, bar: font('.bar button'), ai: font('.claude'), doc: font('.ProseMirror') };
    st.remove(); return out;
  });
  check('top bar from edge to edge, buttons on the right', bar.left === 0 && bar.right === 0 && bar.gear < 30, bar);
  check('bar and AI panel use the interface font of VS Code, the document its own', bar.bar === 'VS Font, sans-serif' && bar.ai === bar.bar && !bar.doc.includes('VS Font'), bar);
  check('interface text uses --vscode-font-size', s.body === 13 && s.button === 13 && near(s.path, 13 * 13 / 14), s);
  check('document text uses --vscode-editor-font-size', s.doc === 17 && s.h1 === 34 && s.source === 17 && s.pre === 14 && s.html === 13, s);
  s = await sizes('11px', '20px');
  check('changing the variables changes the sizes', s.body === 11 && s.button === 11 && near(s.path, 11 * 13 / 14) && s.doc === 20 && s.h1 === 40 && s.source === 20
    && near(s.pre, 20 * 14 / 17) && near(s.html, 20 * 13 / 17), s);
  const skinDoc = await page.evaluate(() => { const h = document.documentElement, old = h.dataset.skin; h.dataset.skin = 'contact';
    const v = parseFloat(getComputedStyle(document.querySelector('.ProseMirror')).fontSize); if (old) h.dataset.skin = old; else delete h.dataset.skin; return v; });
  check('a skin with its own document size still follows VS Code', skinDoc === 20, skinDoc);
  await sizes('13px', '14px');

  // colours: the VS Code skin is the default in the plugin and takes every colour from the VS Code theme, at once
  const look = await page.evaluate(async () => {
    const h = document.documentElement, b = document.body, get = (el, p) => getComputedStyle(el)[p];
    const settle = () => new Promise((r) => setTimeout(r, 300)); // buttons fade their colour for .15 s
    const out = { skin: h.dataset.skin };
    h.style.setProperty('--vscode-editor-background', 'rgb(30, 31, 32)');
    h.style.setProperty('--vscode-editor-foreground', 'rgb(204, 204, 204)');
    h.style.setProperty('--vscode-button-background', 'rgb(0, 120, 212)');
    h.style.setProperty('--vscode-editor-selectionBackground', 'rgb(38, 79, 120)');
    b.classList.add('vscode-dark');
    await settle();
    out.panel = getComputedStyle(h).getPropertyValue('--panel').trim();
    out.doc = get(document.querySelector('.ProseMirror'), 'color');
    out.button = get(document.querySelector('#ask-btn'), 'backgroundColor');
    out.scheme = get(b, 'colorScheme');
    out.selection = getComputedStyle(document.querySelector('#path'), '::selection').backgroundColor; // the editor hides it while a node is selected
    h.style.setProperty('--vscode-button-background', 'rgb(200, 30, 40)');
    await settle();
    out.switched = get(document.querySelector('#ask-btn'), 'backgroundColor');
    ['--vscode-editor-background', '--vscode-editor-foreground', '--vscode-button-background', '--vscode-editor-selectionBackground'].forEach((v) => h.style.removeProperty(v));
    b.classList.remove('vscode-dark');
    return out;
  });
  check('the plugin always uses the VS Code skin', look.skin === 'vscode', look);
  check('VS Code skin takes the theme colours', look.panel === 'rgb(30, 31, 32)' && look.doc === 'rgb(204, 204, 204)' && look.button === 'rgb(0, 120, 212)' && look.scheme === 'dark', look);
  check('a theme switch changes the colours at once', look.switched === 'rgb(200, 30, 40)', look);
  check("selected text uses VS Code's selection colour", look.selection === 'rgb(38, 79, 120)', look);

  // checklists: a checkbox in the page, plain "- [ ]" in the file, spacing kept; numbered and mixed lists stay as written
  const edited = async (md) => {
    doc.set('# Tasks\r\n\r\nMarker ' + md.length + '.\r\n\r\n' + md.replace(/\n/g, '\r\n'));
    await page.locator('#editor p', { hasText: 'Marker ' + md.length + '.' }).waitFor();
    await page.locator('#editor li p').last().click(); await page.keyboard.press('End'); await page.keyboard.type('Y');
    await new Promise((r) => setTimeout(r, 400));
    return doc.getText().replace(/\r\n/g, '\n').split('.\n\n')[1];
  };
  let out = await edited('- [x] Read\n- [ ] Join\n');
  check('checklist shows checkboxes, no raw HTML', (await page.locator('#editor li input[type=checkbox]').count()) === 2 && (await page.locator('#editor .md-html-inline').count()) === 0);
  check('checklist edited: file stays clean', out === '- [x] Read\n- [ ] JoinY\n', out);
  await page.locator('#editor li input').last().click(); await new Promise((r) => setTimeout(r, 400));
  check('ticking a box writes [x]', doc.getText().includes('- [x] Read\r\n- [x] JoinY'), doc.getText());
  for (const [name, md, want] of [
    ['nested', '- [ ] A\n  - [x] B\n- [x] D\n', '- [ ] A\n  - [x] B\n- [x] DY\n'],
    ['with blank lines', '- [ ] A\n\n- [x] B\n', '- [ ] A\n\n- [x] BY\n'],
    ['numbered', '1. [ ] A\n2. [x] B2\n', '1. [ ] A\n2. [x] B2Y\n'],
    ['mixed', '- [ ] A\n- plain\n', '- [ ] A\n- plainY\n'],
  ]) { out = await edited(md); check('checklist ' + name + ': only the edit changes', out === want, JSON.stringify(out)); }
  doc.set('# Guide\r\n\r\nChanged outside.\r\n');
  await page.locator('#editor p', { hasText: 'Changed outside.' }).waitFor();

  // diagrams: the library loads under the webview's CSP (nonce), the picture takes the VS Code colours, the file stays
  const diagram = '# Guide\r\n\r\n```mermaid\r\nflowchart LR\r\n  A --> B\r\n```\r\n\r\nChanged outside.\r\n';
  doc.set(diagram);
  const drawn = () => page.waitForFunction((old) => { const i = document.querySelector('.diagram img'); return i && i.naturalWidth > 0 && i.src !== old && i.src; }, drawn.last || '', { timeout: 15000 }).then((h) => h.jsonValue()).then((v) => (drawn.last = v));
  const light = await drawn();
  check('diagram drawn in the plugin, its text hidden', light.startsWith('data:image/svg+xml') && !(await page.locator('.diagram pre').isVisible()));
  await page.evaluate(() => { document.documentElement.style.setProperty('--vscode-editor-foreground', 'rgb(1, 200, 3)'); });
  check('diagram follows the VS Code theme', decodeURIComponent(await drawn()).includes('#01c803'));
  check('showing a diagram does not change the file', doc.getText() === diagram, doc.getText());
  await page.evaluate(() => { document.documentElement.style.removeProperty('--vscode-editor-foreground'); });
  doc.set('# Guide\r\n\r\nChanged outside.\r\n');
  await page.locator('.diagram').waitFor({ state: 'detached' });

  // Ask Claude through the plugin (fake claude CLI on PATH)
  const hasFake = (process.env.PATH || '').split(path.delimiter).some((d) => d === '/tmp/mdtest/bin');
  if (hasFake) {
    await page.locator('#editor p', { hasText: 'Changed outside' }).click({ clickCount: 3 });
    await page.click('#b-ask');
    await page.keyboard.type('How could this read better?'); await page.keyboard.press('Enter');
    await page.locator('.thread.on .msg.from-claude:not(.thinking)').waitFor();
    check('thread answered through the plugin', (await page.locator('.thread.on .msg.from-claude').innerText()).includes('Which one'));
    await page.fill('.thread.on textarea', 'use B'); await page.keyboard.press('Enter');
    await page.locator('#editor strong', { hasText: 'Rewritten' }).waitFor();
    await new Promise((r) => setTimeout(r, 400));
    check('applied change reaches the document', doc.getText().includes('**Rewritten** by fake claude'), doc.getText());
  } else {
    console.log('SKIP Ask Claude (run tests/setup_repos.sh and put /tmp/mdtest/bin on PATH)');
  }

  // settings: skin kept by VS Code, keys in secret storage and never sent back
  await page.click('#settings-btn');
  await page.locator('#backend').waitFor();
  check('AI settings name the secret storage', (await page.locator('#ai').innerText()).includes("VS Code's secret storage (encrypted"));
  check('no skin choice in the plugin: it follows VS Code', await page.locator('#skin-set').isHidden() && await page.locator('.skin-opt').count() === 1);
  await page.selectOption('#backend', 'openrouter');
  await page.locator('#key-openrouter').waitFor();
  await page.fill('#key-openrouter', 'or-vscode-test-key'); await page.fill('#model-openrouter', 'vendor/model-2');
  await page.locator('.prov[data-p="openrouter"] button', { hasText: 'Save' }).click();
  await page.locator('.prov[data-p="openrouter"]', { hasText: 'API key saved.' }).waitFor();
  check('key in secret storage, model in state', context._secrets.get('mde.key.openrouter') === 'or-vscode-test-key' && context._state.get('mde.ai').openrouter.model === 'vendor/model-2');
  check('key not shown in the page', !(await page.content()).includes('or-vscode-test-key'));

  // OpenRouter and Anthropic through a fake server
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      seen.push({ url: req.url, headers: req.headers, body: JSON.parse(b) });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(req.url === '/or/chat/completions' ? { choices: [{ message: { content: 'OK from OpenRouter' } }] } : { content: [{ type: 'text', text: 'OK from Anthropic' }] }));
    });
  }).listen(8899);
  process.env.OPENROUTER_BASE_URL = 'http://127.0.0.1:8899/or';
  process.env.ANTHROPIC_BASE_URL = 'http://127.0.0.1:8899';
  await page.locator('.prov[data-p="openrouter"] .test').click();
  await page.locator('.prov[data-p="openrouter"] .ai-result', { hasText: 'Works' }).waitFor();
  const last = seen[seen.length - 1];
  check('OpenRouter test call: bearer key and model', last.headers.authorization === 'Bearer or-vscode-test-key' && last.body.model === 'vendor/model-2', last);
  const B = require(path.join(EXT, 'backends.js'));
  const text = await B.runBackend({ backend: 'anthropic', anthropic: { key: 'k-test-123', model: '' }, openrouter: { key: '', model: '' } }, 'hi', null);
  check('Anthropic call: key header and default model', text === 'OK from Anthropic' && seen[seen.length - 1].headers['x-api-key'] === 'k-test-123' && seen[seen.length - 1].body.model === B.PROVIDERS.anthropic.model);
  let err = '';
  try { await B.runBackend({ backend: 'openrouter', anthropic: { key: '' }, openrouter: { key: '' } }, 'hi', null); } catch (e) { err = e.message; }
  check('missing key: clear message', /no API key/.test(err), err);
  srv.close();

  // images: relative paths from the workspace folder show as pictures (sent by the plugin as data: URLs), everything else as alt text
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  fs.writeFileSync(path.join(root, 'docs', 'shot.png'), png);
  fs.mkdirSync(path.join(root, '.hidden'), { recursive: true });
  fs.writeFileSync(path.join(root, '.hidden', 'shot.png'), png);
  fs.writeFileSync(path.join(root, 'docs', 'notes.txt'), 'not an image');
  const picsMd = '# Pictures\n\n![Shot](shot.png)\n\n![Root](/docs/shot.png)\n\n![Web](https://example.com/x.png)\n\n![Outside](../../outside.png)\n\n![Missing](nope.png)\n\n![Hidden](/.hidden/shot.png)\n\n![Text](notes.txt)\n\nText.\n';
  const picsFile = path.join(root, 'docs', 'pics.md');
  fs.writeFileSync(picsFile, picsMd);
  const pics = makeDoc(picsFile, vscode.EndOfLine.LF);
  await context.globalState.update('mde.prefs', { ...(context._state.get('mde.prefs') || {}), skin: 'dark2026' }); // saved by 1.0
  current = { ...panel, webview: { ...panel.webview, options: {}, html: '' } };
  await provider.resolveCustomTextEditor(pics, current, {});
  check('webview reads only the plugin files', (current.webview.options.localResourceRoots || []).every((u) => u.fsPath === path.join(EXT, 'media')), current.webview.options.localResourceRoots);
  await page.goto('http://mde.test/webview');
  await page.locator('#editor h1').waitFor();
  check('a skin saved by 1.0 is ignored: VS Code colours', await page.evaluate(() => document.documentElement.dataset.skin) === 'vscode');
  await page.waitForFunction(() => [...document.querySelectorAll('#editor img.md-img')].filter((i) => i.complete && i.naturalWidth > 0).length === 2, null, { timeout: 5000 }).catch(() => {});
  const shown = await page.$$eval('#editor img.md-img', (els) => els.map((e) => e.alt + ':' + e.naturalWidth + ':' + e.src.slice(0, 21)));
  check('relative and root images show as pictures', JSON.stringify(shown) === JSON.stringify(['Shot:1:data:image/png;base64', 'Root:1:data:image/png;base64']), shown);
  await page.waitForFunction(() => document.querySelectorAll('#editor .md-image').length === 5, null, { timeout: 3000 }).catch(() => {});
  const alts = await page.$$eval('#editor .md-image', (els) => els.map((e) => e.textContent));
  check('web, outside, missing, hidden and non-image files show alt text', JSON.stringify(alts) === JSON.stringify(['Web', 'Outside', 'Missing', 'Hidden', 'Text']), alts);
  await page.locator('#editor p', { hasText: 'Text.' }).click();
  await page.keyboard.press('End'); await page.keyboard.type(' More.');
  await new Promise((r) => setTimeout(r, 400));
  check('image markdown kept on edit', pics.getText() === picsMd.replace('Text.', 'Text. More.'), pics.getText());
  await page.locator('#editor p', { hasText: 'Text.' }).click({ button: 'right', position: { x: 300, y: 8 } });
  await page.click('#b-image');
  await page.locator('#img-list li').first().waitFor();
  const folders = await page.locator('#img-list li').allTextContents();
  await page.fill('#img-path', 'shot');
  const found = await page.locator('#img-list li').allTextContents();
  check('image button lists workspace images, no hidden folders', JSON.stringify([folders, found]) === JSON.stringify([['docs/'], ['docs/shot.png']]), [folders, found]);
  await page.locator('#img-list li').first().click();
  await new Promise((r) => setTimeout(r, 400));
  check('image button inserts the path from the open file', pics.getText() === picsMd.replace('Text.', 'Text. More.![shot](shot.png)'), pics.getText());
  // the missing image is meant to fail: drop its load error
  for (let i = errs.length - 1; i >= 0; i--) if (/404/.test(errs[i])) errs.splice(i, 1);

  check('no console or page errors', errs.length === 0, errs);
  await browser.close();
  fs.rmSync(root, { recursive: true, force: true });
  console.log(fails.length ? '\nFAILED: ' + JSON.stringify(fails) : '\nALL PASSED []');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
