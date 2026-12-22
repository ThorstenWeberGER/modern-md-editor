// Modern MD Editor for VS Code: opens markdown files in the formatted editor with the AI panel.
// VS Code owns the file: the webview hands every change to the TextDocument, and VS Code saves, commits and pushes.
'use strict';
const vscode = require('vscode');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const B = require('./backends');
const { buildPrompt, splitReply } = require('./media/prompt.js');

const VIEW_TYPE = 'modernMdEditor.editor';
const MAX_ASK_CHARS = 150000;
const IMAGE_TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const MAX_IMAGE = 10 * 1024 * 1024;

// An image inside root as a data: URL, with the same rules as the app's /api/image: never outside root, never in a
// hidden folder, only image types, at most 10 MB, read only. The webview never loads files itself.
function readImage(root, rel) {
  if (!root || typeof rel !== 'string' || !rel || rel.includes('\0')) throw new B.BackendError('Image not found');
  let realRoot, real;
  try {
    realRoot = fs.realpathSync(root);
    real = fs.realpathSync(path.resolve(realRoot, rel));
  } catch (e) {
    throw new B.BackendError('Image not found');
  }
  const inside = path.relative(realRoot, real);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) throw new B.BackendError('Image is outside the folder');
  if (inside.split(path.sep).some((p) => p.startsWith('.'))) throw new B.BackendError('Image is in a hidden folder');
  const mime = IMAGE_TYPES[path.extname(real).toLowerCase()];
  if (!mime) throw new B.BackendError('Not an image file');
  const st = fs.statSync(real);
  if (!st.isFile()) throw new B.BackendError('Image not found');
  if (st.size > MAX_IMAGE) throw new B.BackendError('Image is larger than 10 MB');
  const data = fs.readFileSync(real);
  if (data.length > MAX_IMAGE) throw new B.BackendError('Image is larger than 10 MB');
  return { url: `data:${mime};base64,${data.toString('base64')}` };
}

// Paths of the image files under root, for the image button. Same folders skipped as in md_editor.py (local_md).
const SKIP_DIRS = new Set(['node_modules', '__pycache__', 'venv', 'site-packages']);
async function listImages(root) {
  const out = [], todo = root ? [''] : [];
  while (todo.length && out.length < 2000) {
    const dir = todo.shift();
    let entries = [];
    try { entries = await fs.promises.readdir(path.join(root, dir), { withFileTypes: true }); } catch (e) { continue; }
    if (dir && entries.some((e) => e.name === '.git')) continue; // a repo inside the folder
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const rel = dir ? dir + '/' + e.name : e.name;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) todo.push(rel); } // links are neither a directory nor a file here
      else if (e.isFile() && IMAGE_TYPES[path.extname(e.name).toLowerCase()]) out.push(rel);
    }
  }
  return { files: out.slice(0, 2000) };
}

function activate(context) {
  const provider = new EditorProvider(context);
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.commands.registerCommand('modernMdEditor.open', (uri) => {
      const target = uri || (vscode.window.activeTextEditor && vscode.window.activeTextEditor.document.uri);
      if (target) return vscode.commands.executeCommand('vscode.openWith', target, VIEW_TYPE);
    }),
    vscode.commands.registerCommand('modernMdEditor.openAsText', (uri) => {
      const target = uri || provider.activeUri;
      if (target) return vscode.commands.executeCommand('vscode.openWith', target, 'default');
    }),
  );
  return provider; // for tests
}

class EditorProvider {
  constructor(context) {
    this.context = context;
    this.media = vscode.Uri.joinPath(context.extensionUri, 'media');
    this.activeUri = null;
  }

  // ---- settings: backend and models in global state, API keys in VS Code's secret storage
  async settingsCfg() {
    const st = this.context.globalState.get('mde.ai') || {};
    const cfg = { backend: B.BACKENDS.includes(st.backend) ? st.backend : 'auto' };
    for (const p of Object.keys(B.PROVIDERS)) {
      const saved = (await this.context.secrets.get('mde.key.' + p)) || '';
      const env = process.env[B.PROVIDERS[p].env] || '';
      const model = st[p] && typeof st[p].model === 'string' && B.MODEL_RE.test(st[p].model) ? st[p].model : '';
      cfg[p] = { key: saved || env, source: saved ? 'settings' : env ? 'environment' : null, model };
    }
    return cfg;
  }
  async settingsView() {
    const cfg = await this.settingsCfg();
    const out = { version: require('./package.json').version, backend: cfg.backend, key_store: "VS Code's secret storage (encrypted by your system)", cli: { found: !!B.findCli() } };
    for (const [p, info] of Object.entries(B.PROVIDERS)) {
      out[p] = { key: cfg[p].source, model: cfg[p].model || info.model, default_model: info.model, env: info.env };
    }
    return out;
  }
  async settingsSave(d) {
    const st = { ...(this.context.globalState.get('mde.ai') || {}) };
    if ('backend' in d) {
      if (!B.BACKENDS.includes(d.backend)) throw new B.BackendError('Unknown backend');
      st.backend = d.backend;
    }
    for (const p of Object.keys(B.PROVIDERS)) {
      const v = d[p];
      if (v == null) continue;
      if (typeof v !== 'object') throw new B.BackendError(p + ' must be an object');
      if (v.clear_key === true) await this.context.secrets.delete('mde.key.' + p);
      else if (v.key) {
        const key = typeof v.key === 'string' ? v.key.trim() : '';
        if (!B.KEY_RE.test(key)) throw new B.BackendError('That does not look like an API key (no spaces, 8 to 400 characters)');
        await this.context.secrets.store('mde.key.' + p, key);
      }
      if ('model' in v) {
        const model = typeof v.model === 'string' ? v.model.trim() : '';
        if (model && !B.MODEL_RE.test(model)) throw new B.BackendError('Model names use letters, digits and . _ : / @ - only');
        st[p] = { model: !model || model === B.PROVIDERS[p].model ? '' : model };
      }
    }
    await this.context.globalState.update('mde.ai', st);
    return this.settingsView();
  }
  async settingsTest(d) {
    if (!B.BACKENDS.slice(1).includes(d.backend)) throw new B.BackendError('Unknown backend');
    const t0 = Date.now();
    try {
      const text = await B.runBackend(await this.settingsCfg(), 'Reply with the single word OK.', null, d.backend);
      return { ok: true, reply: text.trim().slice(0, 80), seconds: Math.round((Date.now() - t0) / 100) / 10 };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }
  async ask(d, relPath) {
    const messages = d.messages;
    if (!Array.isArray(messages) || !messages.length || messages.length > 60 ||
        !messages.every((m) => m && (m.role === 'user' || m.role === 'claude') && typeof m.text === 'string')) {
      throw new B.BackendError('messages must be a list of {role: user|claude, text}');
    }
    const last = messages[messages.length - 1];
    if (last.role !== 'user' || !last.text.trim()) throw new B.BackendError('Write a message first');
    const selection = typeof d.selection === 'string' ? d.selection : '';
    const doc = typeof d.document === 'string' ? d.document : '';
    if (doc.length + selection.length + messages.reduce((n, m) => n + m.text.length, 0) > MAX_ASK_CHARS) {
      throw new B.BackendError('File and thread are too large for Ask AI. Close the thread and start a new one.');
    }
    const prompt = buildPrompt(relPath, messages, selection, doc);
    const rules = d.personal === true ? B.personalRulesFile() : null;
    const out = splitReply(await B.runBackend(await this.settingsCfg(), prompt, rules));
    if (!out.text) throw new B.BackendError('The assistant returned an empty answer');
    return out;
  }

  // ---- the editor
  async resolveCustomTextEditor(document, panel) {
    const webview = panel.webview;
    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    // Images: the plugin reads them from the workspace folder (or the file's own folder) and sends data: URLs.
    const isFile = document.uri.scheme === undefined || document.uri.scheme === 'file';
    const imageRoot = isFile ? (folder ? folder.uri.fsPath : path.dirname(document.uri.fsPath)) : null;
    webview.options = { enableScripts: true, localResourceRoots: [this.media] };
    const relPath = folder ? path.relative(folder.uri.fsPath, document.uri.fsPath).split(path.sep).join('/') : path.basename(document.uri.fsPath);
    const branch = gitBranch(folder);
    const norm = (t) => t.replace(/\r\n/g, '\n');
    let lastFromWebview = null;
    const prefs = { ...(this.context.globalState.get('mde.prefs') || {}) };
    webview.html = this.html(webview, { file: relPath, folder: folder ? folder.name : '', branch, prefs });
    this.activeUri = document.uri;

    const post = (msg) => webview.postMessage(msg);
    const routes = {
      '/api/repos': () => [{ name: folder ? folder.name : 'file', branch }],
      '/api/files': () => ({ files: [relPath], branch }),
      '/api/branches': () => ({ current: branch, local: branch ? [branch] : [], remote_only: [] }),
      '/api/file': () => ({ content: norm(document.getText()), branch }),
      '/api/settings': (body) => (body ? this.settingsSave(body) : this.settingsView()),
      '/api/settings/test': (body) => this.settingsTest(body || {}),
      '/api/ask': (body) => this.ask(body || {}, relPath),
      '/api/images': () => listImages(imageRoot),
      '/api/image': (body, query) => readImage(imageRoot, query.get('path')), // path from the folder root
    };
    const subs = [
      webview.onDidReceiveMessage(async (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.type === 'changed' && typeof m.text === 'string') {
          if (m.text === norm(document.getText())) return;
          lastFromWebview = m.text;
          const text = document.eol === vscode.EndOfLine.CRLF ? m.text.replace(/\n/g, '\r\n') : m.text;
          const edit = new vscode.WorkspaceEdit();
          edit.replace(document.uri, new vscode.Range(0, 0, document.lineCount, 0), text);
          await vscode.workspace.applyEdit(edit);
        } else if (m.type === 'save') {
          await document.save();
        } else if (m.type === 'pref' && typeof m.key === 'string' && typeof m.value === 'string' && /^[a-z]{1,20}$/.test(m.key)) {
          prefs[m.key] = m.value.slice(0, 40);
          await this.context.globalState.update('mde.prefs', prefs);
        } else if (m.type === 'request' && typeof m.id === 'number') {
          const [name, query] = String(m.url || '').split(/\?(.*)/s);
          const route = routes[name];
          try {
            if (!route) throw new B.BackendError('Not available in VS Code');
            post({ type: 'response', id: m.id, ok: true, data: await route(m.body, new URLSearchParams(query || '')) });
          } catch (e) {
            post({ type: 'response', id: m.id, ok: false, error: e.message });
          }
        }
      }),
      // Changes made elsewhere (text editor, git, undo in VS Code) go to the webview.
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString() || !e.contentChanges.length) return;
        const text = norm(document.getText());
        if (text === lastFromWebview) return; // our own edit coming back
        lastFromWebview = null;
        post({ type: 'external', text });
      }),
      panel.onDidChangeViewState(() => { if (panel.active) this.activeUri = document.uri; }),
    ];
    panel.onDidDispose(() => subs.forEach((s) => s.dispose()));
  }

  html(webview, init) {
    const nonce = crypto.randomBytes(16).toString('base64');
    const src = (f) => webview.asWebviewUri(vscode.Uri.joinPath(this.media, f)).toString();
    let html = fs.readFileSync(path.join(this.media.fsPath, 'index.html'), 'utf8');
    const csp = `default-src 'none'; script-src 'nonce-${nonce}'; style-src ${webview.cspSource} 'unsafe-inline'; ` +
      `font-src ${webview.cspSource}; img-src ${webview.cspSource} data:; connect-src 'none'; base-uri 'none'; form-action 'none'`;
    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n?/, ''); // the page's own CSP is for the app and the window
    html = html.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n` +
      `<meta name="mde-init" content="${escapeAttr(JSON.stringify(init))}">`);
    html = html.replace('href="app.css"', `href="${src('app.css')}"`);
    html = html.replace(/<html(?=[\s>])/, '<html class="vscode"'); // plugin sizes apply from the first paint (webview-shim.js sets it too)
    html = html.replace(/<script src="desktop-shim.js"><\/script>\r?\n?/, '');
    html = html.replace('<script src="editor.js"></script>',
      `<script nonce="${nonce}" src="${src('editor.js')}"></script>\n<script nonce="${nonce}" src="${src('webview-shim.js')}"></script>`);
    html = html.replace('<script src="app.js"></script>', `<script nonce="${nonce}" src="${src('app.js')}"></script>`);
    if (/<script src=|href="app\.css"|Content-Security-Policy" content="default-src 'none'; script-src 'self'/.test(html)) {
      throw new Error('index.html changed: update the webview html()');
    }
    return html;
  }
}

function escapeAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The current branch, read from .git/HEAD (no git process needed). Empty when unknown.
function gitBranch(folder) {
  if (!folder) return '';
  try {
    const head = fs.readFileSync(path.join(folder.uri.fsPath, '.git', 'HEAD'), 'utf8').trim();
    const m = head.match(/^ref: refs\/heads\/(.+)$/);
    return m ? m[1] : '';
  } catch (e) { return ''; }
}

function deactivate() {}

module.exports = { activate, deactivate, EditorProvider };
