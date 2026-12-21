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
    // No imageUrl: app.js asks for images through api('/api/image'), and the plugin sends them as data: URLs.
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
