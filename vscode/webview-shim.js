// Runs inside the VS Code webview before app.js. Replaces the local server with messages to the plugin.
(() => {
  const vscode = acquireVsCodeApi();
  document.documentElement.classList.add('vscode'); // app.css takes the text sizes from VS Code under html.vscode
  const init = JSON.parse(document.querySelector('meta[name="mde-init"]').content);
  const pending = new Map();
  let nextId = 1;
  const host = {
    embedded: true,
    file: init.file,
    prefs: init.prefs || {},
    api(url, body) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        vscode.postMessage({ type: 'request', id, url, body });
      });
    },
    changed(text) { vscode.postMessage({ type: 'changed', text }); },
    save() { vscode.postMessage({ type: 'save' }); },
    setPref(key, value) { vscode.postMessage({ type: 'pref', key, value: String(value) }); },
    // A relative image path becomes a webview URL inside the workspace folder; anything else stays alt text.
    imageUrl(src) {
      if (!init.imageRoot || !init.imageDir || typeof src !== 'string') return null;
      src = src.trim();
      if (!src || /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//') || src.startsWith('\\')) return null;
      const root = new URL(init.imageRoot.replace(/\/$/, '') + '/').href;
      const url = src.startsWith('/') ? new URL(src.slice(1), root) : new URL(src, init.imageDir.replace(/\/$/, '') + '/');
      url.hash = '';
      return url.href.startsWith(root) ? url.href : null;
    },
    reload: null, // set by app.js
  };
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (!m || typeof m !== 'object') return;
    if (m.type === 'response' && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if (m.ok) p.resolve(m.data); else p.reject(new Error(m.error || 'Request failed'));
    } else if (m.type === 'external' && typeof m.text === 'string' && host.reload) {
      host.reload(m.text);
    }
  });
  window.MDE_HOST = host;
})();
