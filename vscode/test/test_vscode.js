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
  const panel = {
    active: true,
    webview: {
      options: {}, html: '', cspSource: 'http://mde.test',
      asWebviewUri: (u) => ({ toString: () => 'http://mde.test/' + path.relative(path.join(EXT, 'media'), u.fsPath).split(path.sep).join('/') }),
      postMessage: async (m) => { await page.evaluate((x) => window.postMessage(x, '*'), m); return true; },
      onDidReceiveMessage: (cb) => { onMessage = cb; return { dispose() {} }; },
    },
    onDidDispose: () => ({ dispose() {} }),
    onDidChangeViewState: () => ({ dispose() {} }),
  };
  const doc = makeDoc(file, vscode.EndOfLine.CRLF);
  await provider.resolveCustomTextEditor(doc, panel, {});
  check('webview html has CSP with nonce', /Content-Security-Policy/.test(panel.webview.html) && /script-src 'nonce-/.test(panel.webview.html));

  await page.exposeFunction('__toHost', (s) => onMessage(JSON.parse(s)));
  await page.addInitScript(() => { window.acquireVsCodeApi = () => ({ postMessage: (m) => window.__toHost(JSON.stringify(m)) }); });
  await page.route('http://mde.test/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/webview') return route.fulfill({ body: panel.webview.html, contentType: 'text/html' });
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
  await page.keyboard.press('Control+s');
  await new Promise((r) => setTimeout(r, 300));
  check('Ctrl+S saves through VS Code', doc.saves === 1 && fs.readFileSync(file, 'utf8').includes('Added.'), doc.saves);

  // a change made elsewhere shows up in the webview
  doc.set('# Guide\r\n\r\nChanged outside.\r\n');
  await page.locator('#editor p', { hasText: 'Changed outside.' }).waitFor({ timeout: 3000 });
  check('outside change shown in the editor', (await page.locator('#editor p').count()) === 1);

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
  await page.locator('.skin-opt', { hasText: 'Risograph' }).click();
  await new Promise((r) => setTimeout(r, 200));
  check('skin saved in VS Code state', (context._state.get('mde.prefs') || {}).skin === 'riso', context._state.get('mde.prefs'));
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

  check('no console or page errors', errs.length === 0, errs);
  await browser.close();
  fs.rmSync(root, { recursive: true, force: true });
  console.log(fails.length ? '\nFAILED: ' + JSON.stringify(fails) : '\nALL PASSED []');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
