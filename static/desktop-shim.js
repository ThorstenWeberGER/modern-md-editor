// Desktop window only (pywebview): replaces the local server with direct calls into Python.
// Does nothing in the browser, the preview or VS Code (they are not loaded from a file, or set MDE_HOST themselves).
(() => {
  if (window.MDE_HOST || location.protocol !== 'file:') return;
  const ready = new Promise((resolve) => {
    if (window.pywebview && window.pywebview.api && window.pywebview.api.request) resolve();
    else window.addEventListener('pywebviewready', () => resolve(), { once: true });
  });
  window.MDE_HOST = {
    desktop: true, // can open folders: the start screen and the Open folder button
    async api(url, body) {
      await ready;
      const r = await window.pywebview.api.request(url, body || null);
      if (!r || !r.ok) throw new Error((r && r.error) || 'Request failed');
      return r.data;
    },
  };
})();
