(() => {
  const $ = (id) => document.getElementById(id);
  const token = new URLSearchParams(location.search).get('t') || '';
  const FM_RE = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
  const SLASH_ITEMS = [
    { id: 'h1', label: 'Heading 1' }, { id: 'h2', label: 'Heading 2' }, { id: 'h3', label: 'Heading 3' },
    { id: 'bullet', label: 'Bullet list' }, { id: 'ordered', label: 'Numbered list' }, { id: 'task', label: 'Task list' },
    { id: 'quote', label: 'Quote' }, { id: 'codeblock', label: 'Code block' }, { id: 'diagram', label: 'Diagram (Mermaid)' }, { id: 'table', label: 'Table' }, { id: 'hr', label: 'Divider' },
  ];

  const S = { repo: '', local: false, version: '', path: '', files: [], branch: '', mode: 'fmt', frontMatter: '', baseline: '', dirty: false, busy: false, threads: [], active: null };
  const slash = { info: null, items: [], idx: 0, shownKey: '', dismissed: '' };
  let ed = null;
  let dirtyTimer = null;
  let nextThread = 1;

  // ---- settings (kept in this browser only)
  // A host replaces the local server: the hosted preview and the VS Code plugin set window.MDE_HOST.
  const HOST = window.MDE_HOST || null;
  const EMBEDDED = !!(HOST && HOST.embedded); // inside VS Code: one file, VS Code saves and commits
  if (EMBEDDED) document.documentElement.classList.add('embedded');
  // Inside VS Code there is one skin only: every colour from the VS Code theme. Elsewhere it is not offered.
  const SKINS = EMBEDDED ? [['vscode', 'VS Code']] : [
    ['quiet', 'Quiet'], ['git', 'Git block'], ['contact', 'Contact sheet'], ['departure', 'Departure board'],
    ['riso', 'Risograph'], ['darkroom', 'Darkroom'], ['distill', 'Distillation'], ['dark2026', 'Dark 2026'],
  ];
  const DEFAULT_SKIN = SKINS[0][0];
  const pref = {
    get(k, d) {
      if (HOST && HOST.prefs) return k in HOST.prefs ? HOST.prefs[k] : d;
      try { const v = localStorage.getItem('mde.' + k); return v === null ? d : v; } catch (e) { return d; }
    },
    set(k, v) {
      if (HOST && HOST.prefs) { HOST.prefs[k] = v; if (HOST.setPref) HOST.setPref(k, v); return; }
      try { localStorage.setItem('mde.' + k, v); } catch (e) { /* private mode: keep for this visit */ }
    },
  };
  const settings = { skin: DEFAULT_SKIN, personal: true };
  function applySkin(id) {
    if (!SKINS.some(([k]) => k === id)) id = DEFAULT_SKIN; // a saved VS Code skin outside VS Code: Quiet
    settings.skin = id;
    if (id === 'quiet') delete document.documentElement.dataset.skin; else document.documentElement.dataset.skin = id;
  }
  // Desktop window: Ctrl + and Ctrl - change the size of everything, Ctrl 0 resets it, like in VS Code. The browser has
  // its own zoom, and so has VS Code.
  const ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
  let zoom = 1;
  function setZoom(z) {
    zoom = ZOOMS.includes(z) ? z : 1;
    document.documentElement.style.zoom = zoom === 1 ? '' : zoom;
    document.documentElement.style.setProperty('--zoom', zoom);
  }
  // Desktop window on Windows: the title bar takes the colours of the bar under it.
  function colorTitleBar() {
    if (!HOST || !HOST.desktop) return;
    const hex = (c) => '#' + (c.match(/\d+/g) || []).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('');
    const bar = document.querySelector('.bar'), path = $('path');
    HOST.api('/api/title-bar', { back: hex(getComputedStyle(bar).backgroundColor), text: hex(getComputedStyle(path).color) }).catch(() => { /* looks only */ });
  }
  applySkin(pref.get('skin', DEFAULT_SKIN)); // in VS Code a skin saved by 1.0 is not in SKINS: VS Code // before first paint of the rest of the page
  settings.personal = pref.get('personal', 'on') !== 'off';

  async function api(url, body) {
    if (HOST) return HOST.api(url, body);
    const opts = { headers: { 'X-Token': token } };
    if (body) { opts.method = 'POST'; opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(url, opts);
    let j = {};
    try { j = await r.json(); } catch (e) { /* keep empty */ }
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }

  // ---- helpers
  // Images in the desktop window and browser mode: a src relative to the open file (or with a leading / to the repo
  // root) becomes a repo path; Python checks it and sends a data: URL. Web addresses and paths leaving the repo: none.
  const imageCache = new Map();
  function imagePath(src) {
    src = (src || '').trim().replace(/[?#].*$/, '');
    if (!src || /^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('//') || src.includes('\\')) return null;
    const parts = src.startsWith('/') ? [] : (S.path || '').split('/').slice(0, -1);
    for (let p of src.split('/')) {
      try { p = decodeURIComponent(p); } catch (e) { return null; }
      if (/[\\/]/.test(p)) return null;
      if (!p || p === '.') continue;
      if (p === '..') { if (!parts.length) return null; parts.pop(); } else parts.push(p);
    }
    return parts.length ? parts.join('/') : null;
  }
  function serverImageUrl(src) {
    const path = imagePath(src);
    if (!path || !S.repo) return null;
    const key = S.repo + '\n' + path;
    if (!imageCache.has(key)) {
      imageCache.set(key, api('/api/image?repo=' + encodeURIComponent(S.repo) + '&path=' + encodeURIComponent(path))
        .then((j) => j.url || null, () => null));
    }
    return imageCache.get(key);
  }
  function splitFrontMatter(text) {
    const m = text.match(FM_RE);
    return m ? [m[0], text.slice(m[0].length)] : ['', text];
  }
  function reformatCount(a, b) {
    const norm = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
    const cnt = (arr) => arr.reduce((m, l) => (m.set(l, (m.get(l) || 0) + 1), m), new Map());
    const ca = cnt(norm(a)), cb = cnt(norm(b));
    let diff = 0;
    for (const [l, n] of ca) diff += Math.max(0, n - (cb.get(l) || 0));
    return diff;
  }
  // Word-level diff for the suggestion card: [{t:'eq'|'del'|'ins', s}]
  function wordDiff(a, b) {
    const ta = a.split(/(\s+)/).filter((x) => x !== ''), tb = b.split(/(\s+)/).filter((x) => x !== '');
    const n = ta.length, m = tb.length;
    if (n * m > 4e6) return [{ t: 'del', s: a }, { t: 'ins', s: b }];
    const w = m + 1, dp = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * w + j] = ta[i] === tb[j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
      }
    }
    const out = [];
    const push = (t, s) => { const l = out[out.length - 1]; if (l && l.t === t) l.s += s; else out.push({ t, s }); };
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (ta[i] === tb[j]) { push('eq', ta[i]); i++; j++; }
      else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) push('del', ta[i++]);
      else push('ins', tb[j++]);
    }
    while (i < n) push('del', ta[i++]);
    while (j < m) push('ins', tb[j++]);
    return out;
  }
  function fullText() {
    return S.mode === 'md' ? $('source').value : S.frontMatter + ed.getMarkdown();
  }
  function setStatus(msg, kind) {
    if (EMBEDDED) { if (msg && kind === 'bad') showNotice(msg); return; } // no sidebar inside VS Code
    const el = $('status');
    el.textContent = msg || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  function showNotice(msg) {
    const el = $('notice');
    el.hidden = !msg;
    el.textContent = msg || '';
  }
  function renderState() {
    const el = $('state');
    if (!S.path) { el.textContent = ''; el.className = 'state'; }
    else { el.textContent = S.dirty ? 'Unsaved changes' : 'Saved'; el.className = 'state' + (S.dirty ? ' dirty' : ''); }
    $('save').disabled = !S.path || !S.dirty || S.busy;
    $('ask-btn').disabled = !S.path;
  }
  function checkDirty() {
    if (!S.path) return;
    if (EMBEDDED) { // VS Code owns the file: hand every change over, VS Code shows it as unsaved
      const t = fullText();
      if (t !== S.baseline) { S.baseline = t; HOST.changed(t); }
      S.dirty = false;
    } else {
      S.dirty = fullText() !== S.baseline;
    }
    renderState();
  }
  function scheduleDirty() {
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(checkDirty, 150);
  }
  function renderBranch(branch) {
    S.branch = branch || '';
    const sel = $('branch');
    if (![...sel.options].some((o) => o.value === S.branch)) {
      const o = document.createElement('option');
      o.value = S.branch; o.textContent = S.branch || '(detached HEAD)';
      sel.insertBefore(o, sel.firstChild);
    }
    sel.value = S.branch;
    const risky = !branch || branch === 'main' || branch === 'master';
    sel.className = risky ? 'warn' : '';
    sel.title = !risky ? 'Current branch' : branch
      ? 'Commits on ' + branch + ' go straight to the shared branch. Choose "New branch…" to keep them apart.'
      : 'Detached HEAD: commits need a new branch. Choose "New branch…".';
  }
  async function loadBranches(fetchFirst) {
    if (!S.repo) return;
    try {
      const j = await api('/api/branches?repo=' + encodeURIComponent(S.repo) + (fetchFirst ? '&fetch=1' : ''));
      const sel = $('branch');
      sel.textContent = '';
      const add = (parent, name, label) => {
        const o = document.createElement('option');
        o.value = name; o.textContent = label || name;
        parent.appendChild(o);
      };
      const g1 = document.createElement('optgroup'); g1.label = 'Local branches';
      j.local.forEach((n) => add(g1, n));
      add(sel, NEW_BRANCH, 'New branch…');
      sel.appendChild(g1);
      if (j.remote_only.length) {
        const g2 = document.createElement('optgroup'); g2.label = 'On GitHub, not checked out';
        j.remote_only.forEach((n) => add(g2, n, n + ' (GitHub)'));
        sel.appendChild(g2);
      }
      renderBranch(j.current);
      if (j.fetch_error) gitStatus('Fetch failed: ' + j.fetch_error, 'bad');
      else if (fetchFirst) gitStatus('Branch list and ↑↓ counts updated from GitHub.', 'ok');
    } catch (e) {
      if (fetchFirst) gitStatus(e.message, 'bad'); else setStatus(e.message, 'bad');
    }
  }
  async function fetchRemote() {
    $('fetch').disabled = true;
    gitStatus('Fetching from GitHub…');
    try { await loadBranches(true); await loadStatus(); } finally { $('fetch').disabled = false; }
  }
  // "New branch…" in the branch list: a name field takes the place of the row until the branch is made or cancelled.
  const NEW_BRANCH = ' new'; // no branch name can hold a space
  function askNewBranch(on) {
    renderBranch(S.branch);
    $('git-row').hidden = on; $('newbranch-row').hidden = !on;
    $('newbranch').value = '';
    if (on) $('newbranch').focus();
  }
  async function newBranch() {
    const name = $('newbranch').value.trim();
    if (!name || $('newbranch-go').disabled) return;
    $('newbranch-go').disabled = true;
    try {
      const r = await api('/api/new-branch', { repo: S.repo, name }); // the open file and all changes stay as they are
      askNewBranch(false);
      await loadBranches(false);
      SC.status = null;
      await loadStatus();
      gitStatus('New branch ' + r.branch + '. Your commits go there from now on.', 'ok');
      $('branch').focus();
    } catch (e) {
      gitStatus(e.message, 'bad');
    } finally {
      $('newbranch-go').disabled = false;
    }
  }
  async function switchBranch(name) {
    if (name === NEW_BRANCH) { askNewBranch(true); return; }
    if (name === S.branch) return;
    if (!confirmDiscard()) { renderBranch(S.branch); return; }
    try {
      const r = await api('/api/checkout', { repo: S.repo, branch: name });
      closeFile();
      const f = await api('/api/files?repo=' + encodeURIComponent(S.repo));
      S.files = f.files;
      renderFiles();
      await loadBranches(false);
      await loadStatus();
      gitStatus('Switched to ' + r.branch + '.', 'ok');
    } catch (e) {
      renderBranch(S.branch);
      gitStatus(e.message, 'bad');
    }
  }
  function confirmDiscard() {
    const n = S.threads.length;
    if (!S.dirty && !n) return true;
    const parts = [];
    if (S.dirty) parts.push('You have unsaved changes. They will be lost.');
    if (n) parts.push(n + ' AI thread' + (n > 1 ? 's' : '') + ' will close.');
    return confirm(parts.join(' ') + ' Continue?');
  }
  function confirmThreads(what) {
    const n = S.threads.length;
    if (!n) return true;
    if (!confirm(what + ' closes ' + n + ' AI thread' + (n > 1 ? 's' : '') + '. Continue?')) return false;
    clearThreads();
    return true;
  }

  // ---- modes
  function showMode(mode) {
    S.mode = mode;
    $('mode-fmt').classList.toggle('on', mode === 'fmt');
    $('mode-md').classList.toggle('on', mode === 'md');
    $('page').hidden = !(S.path && mode === 'fmt');
    $('source').hidden = !(S.path && mode === 'md');
    $('empty').hidden = !!S.path;
    hideBubble();
    hideSlash();
  }
  function toMarkdownMode() {
    if (S.mode === 'md') return;
    if (!confirmThreads('Switching to Markdown mode')) return;
    $('source').value = fullText();
    showMode('md');
  }
  function toFormattedMode() {
    if (S.mode === 'fmt') return;
    const text = $('source').value;
    if (!confirmThreads('Switching to Formatted mode')) return;
    const wasDirty = S.dirty;
    const [fm, body] = splitFrontMatter(text);
    S.frontMatter = fm;
    ed.setMarkdown(body);
    showMode('fmt');
    if (!wasDirty) S.baseline = fullText();
    checkDirty();
  }

  // ---- the open folder: its name on top of the sidebar, and where the user left off in it (not in VS Code)
  const WS = { root: '', base: '' };
  // Each folder load gets a number; a response that arrives after a newer load started is dropped.
  let loadSeq = 0;
  async function loadFolderHead(my) {
    if (EMBEDDED) return;
    let ws = null;
    try { ws = await api('/api/workspace'); } catch (e) { /* the hosted preview has no folder */ }
    if (my !== loadSeq) return;
    WS.root = (ws && ws.root) || '';
    $('folder-row').hidden = !WS.root;
    if (!WS.root) return;
    $('folder-text').textContent = ws.name || WS.root;
    WS.base = ws.base || '';
    $('folder-name').title = WS.root;
    if (!DESKTOP && WS.base) pref.set('project:' + WS.base, (ws.projects.find((p) => p.name === ws.name) || {}).id || '');
  }
  // Windows paths compare without case (like Python's normcase), so C:\Docs and c:\docs share one place.
  const placeKey = () => 'last:' + (/^[a-zA-Z]:|\\/.test(WS.root) ? WS.root.toLowerCase() : WS.root);
  function lastPlace() {
    if (!WS.root) return null;
    try { return JSON.parse(pref.get(placeKey(), 'null')); } catch (e) { return null; }
  }
  function rememberPlace(file) {
    if (WS.root && S.repo) pref.set(placeKey(), JSON.stringify({ file: file || '' }));
  }
  // A message above the file list: "Loading…" while repos and files load, or the error. Empty hides it.
  function filesMsg(text, kind) {
    const p = $('files-msg');
    if (text) $('files').textContent = '';
    p.textContent = text || '';
    p.className = 'files-msg' + (kind ? ' ' + kind : '');
    p.hidden = !text;
  }

  // ---- the open repo or folder: always exactly one
  // Errors show in the file list (not thrown), so they appear once.
  async function loadFolder() {
    const my = ++loadSeq;
    filesMsg('Loading…');
    try {
      await loadFolderHead(my);
      if (my !== loadSeq) return;
      const [repo] = await api('/api/repos');
      if (my !== loadSeq) return;
      if (!repo) { filesMsg(''); return; }
      await selectRepo(repo.name, (lastPlace() || {}).file);
    } catch (e) {
      if (my === loadSeq) filesMsg(e.message, 'bad');
    }
  }
  // file: open it too, if it is still in the repo's file list (restoring the last place; no branch switch).
  async function selectRepo(name, file) {
    const my = ++loadSeq;
    S.repo = name;
    closeFile();
    gitStatus(''); SC.status = null; SC.unchecked.clear(); SC.seq++; renderSC(); // nothing from the last repo
    S.files = [];
    filesMsg('Loading…');
    let j;
    try {
      j = await api('/api/files?repo=' + encodeURIComponent(name));
    } catch (e) {
      if (my === loadSeq) filesMsg(e.message, 'bad');
      return;
    }
    if (my !== loadSeq) return;
    S.files = j.files;
    showLocal(!!j.local);
    filesMsg('');
    renderFiles();
    if (file && S.files.includes(file)) await openFile(file);
    else rememberPlace('');
    if (my !== loadSeq) return;
    if (!S.local) { await loadBranches(false); if (my === loadSeq) await loadStatus(); }
  }
  // Local folders have no Git: no branch, no commit message, Save writes the file.
  function showLocal(local) {
    S.local = local;
    $('git-row').hidden = false; $('newbranch-row').hidden = true;
    $('branch').disabled = $('fetch').disabled = local;
    if (local) {
      $('branch').replaceChildren(el('option', '', 'No Git'));
      $('branch').classList.remove('warn');
      $('branch').title = 'This folder has no Git. Save writes the file on this computer.';
    }
    renderSC();
  }
  // ---- file tree, like VS Code's Explorer. Built here from the file list; open folders kept per repo.
  const tree = { repo: null, open: new Set() };
  const CHEVRON = '<svg class="ico chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
  function treeState() {
    if (tree.repo === S.repo) return;
    tree.repo = S.repo; tree.open = new Set();
    try {
      const v = JSON.parse(localStorage.getItem('mde.tree.' + S.repo) || '[]');
      if (Array.isArray(v)) tree.open = new Set(v.filter((x) => typeof x === 'string'));
    } catch (e) { /* no storage: start closed */ }
  }
  function saveTree() {
    try { localStorage.setItem('mde.tree.' + S.repo, JSON.stringify([...tree.open])); } catch (e) { /* keep for this visit */ }
  }
  function revealFile(path) { // open the folders a file sits in
    treeState();
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) tree.open.add(parts.slice(0, i).join('/'));
    saveTree();
  }
  // Visible rows: [{dir, path, name, level}], folders first, then files, by name.
  function treeRows(files) {
    const root = { dirs: new Map(), files: [] };
    for (const f of files) {
      const parts = f.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!node.dirs.has(parts[i])) node.dirs.set(parts[i], { path: parts.slice(0, i + 1).join('/'), dirs: new Map(), files: [] });
        node = node.dirs.get(parts[i]);
      }
      node.files.push(f);
    }
    const rows = [];
    (function walk(node, level) {
      for (const name of [...node.dirs.keys()].sort(byName)) {
        const d = node.dirs.get(name);
        rows.push({ dir: true, path: d.path, name, level });
        if (tree.open.has(d.path)) walk(d, level + 1);
      }
      for (const f of node.files.sort((a, b) => byName(a.slice(a.lastIndexOf('/') + 1), b.slice(b.lastIndexOf('/') + 1)))) {
        rows.push({ dir: false, path: f, name: f.slice(f.lastIndexOf('/') + 1), level });
      }
    })(root, 0);
    return rows;
  }
  function renderFiles(focus) {
    treeState();
    const q = $('filter').value.trim().toLowerCase();
    const ul = $('files');
    const had = document.activeElement && document.activeElement.parentNode === ul ? document.activeElement : null;
    if (!focus && had) focus = { path: had.dataset.path, dir: !!had.dataset.dir }; // keep keyboard focus in the tree
    ul.textContent = '';
    ul.classList.toggle('flat', !!q);
    // Filter: a flat list of matches with their folder, as in VS Code.
    const rows = q ? S.files.filter((f) => f.toLowerCase().includes(q)).sort(byName).map((f) => ({ dir: false, path: f, name: f.slice(f.lastIndexOf('/') + 1), level: 0, flat: true }))
      : treeRows(S.files);
    for (const r of rows) {
      const li = document.createElement('li');
      li.dataset.path = r.path;
      li.setAttribute('role', 'treeitem');
      li.setAttribute('aria-level', String(r.level + 1));
      li.style.setProperty('--lvl', r.level);
      li.tabIndex = -1;
      li.title = r.path;
      if (r.dir) {
        li.className = 'folder';
        li.dataset.dir = '1';
        li.setAttribute('aria-expanded', String(tree.open.has(r.path)));
        li.innerHTML = CHEVRON;
      } else {
        li.className = 'file' + (r.path === S.path ? ' on' : '');
        if (r.path === S.path) li.setAttribute('aria-selected', 'true');
      }
      li.appendChild(el('span', 'name', r.name));
      const i = r.path.lastIndexOf('/');
      if (r.flat && i >= 0) li.appendChild(el('span', 'dir', r.path.slice(0, i)));
      ul.appendChild(li);
    }
    // One row is reached with Tab (the open file, else the first); arrow keys move between rows.
    const target = focus && [...ul.children].find((x) => x.dataset.path === focus.path && !!x.dataset.dir === focus.dir);
    const tab = target || ul.querySelector('li.on') || ul.firstElementChild;
    if (tab) tab.tabIndex = 0;
    if (target) target.focus();
  }
  function toggleFolder(path, open) {
    if (open === undefined) open = !tree.open.has(path);
    if (open) tree.open.add(path); else tree.open.delete(path);
    saveTree();
    renderFiles({ path, dir: true });
  }
  function onFileRow(li) {
    if (li.dataset.dir) toggleFolder(li.dataset.path); else openFile(li.dataset.path);
  }
  function onFilesKey(e) {
    const li = e.target.closest && e.target.closest('#files li');
    if (!li) return;
    const rows = [...$('files').children], i = rows.indexOf(li), dir = !!li.dataset.dir;
    const go = (n) => { if (rows[n]) rows[n].focus(); };
    if (e.key === 'Enter' || e.key === ' ') onFileRow(li);
    else if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(rows.length - 1);
    else if (e.key === 'ArrowRight' && dir) { if (tree.open.has(li.dataset.path)) go(i + 1); else toggleFolder(li.dataset.path, true); }
    else if (e.key === 'ArrowLeft') {
      if (dir && tree.open.has(li.dataset.path)) toggleFolder(li.dataset.path, false);
      else { const parent = li.dataset.path.slice(0, Math.max(0, li.dataset.path.lastIndexOf('/'))); go(rows.findIndex((x) => x.dataset.dir && x.dataset.path === parent)); }
    } else return;
    e.preventDefault();
  }

  // ---- Go to file (Ctrl+P): every repo and local folder of the open folder
  const quick = { items: [], idx: 0, back: null };
  // Lowercased path and file name, worked out once per file list (lists are replaced, never changed).
  const quickIndex = new WeakMap();
  function quickEntries(files) {
    if (!quickIndex.has(files)) {
      quickIndex.set(files, files.map((f) => ({ path: f, full: f.toLowerCase(), name: f.slice(f.lastIndexOf('/') + 1).toLowerCase() })));
    }
    return quickIndex.get(files);
  }
  function quickScore(words, letters, it) {
    if (!words.length) return 1;
    if (words.every((w) => it.full.includes(w))) return 3 + (words.some((w) => it.name.includes(w)) ? 2 : 0);
    let k = 0;
    for (const ch of it.full) if (ch === letters[k] && ++k === letters.length) return 1; // letters in order
    return 0;
  }
  // Scores and sorts every file: only when the text changes or a list arrives.
  function renderQuick() {
    const q = $('quick-input').value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean), letters = words.join('');
    const all = [];
    for (const it of quickEntries(S.files)) {
      const score = quickScore(words, letters, it);
      if (score) all.push({ it, score });
    }
    all.sort((a, b) => b.score - a.score || a.it.path.length - b.it.path.length || byName(a.it.full, b.it.full));
    quick.items = all.slice(0, 50).map((x) => x.it);
    quick.idx = Math.min(quick.idx, Math.max(0, quick.items.length - 1));
    const ul = $('quick-list');
    ul.textContent = '';
    quick.items.forEach((it, n) => {
      const li = el('li');
      li.id = 'quick-' + n;
      li.setAttribute('role', 'option');
      const i = it.path.lastIndexOf('/');
      li.append(el('span', 'name', it.path.slice(i + 1)), el('span', 'dir', it.path.slice(0, i + 1)));
      li.title = it.path;
      li.onmousedown = (e) => { e.preventDefault(); pickQuick(it); };
      ul.appendChild(li);
    });
    $('quick-input').setAttribute('aria-expanded', String(quick.items.length > 0));
    $('quick-note').textContent = !quick.items.length ? 'No matching file.' : all.length > quick.items.length ? (all.length - quick.items.length) + ' more: type more to narrow.' : '';
    markQuick();
  }
  // Arrow keys only move the highlight.
  function markQuick() {
    const input = $('quick-input');
    [...$('quick-list').children].forEach((li, n) => { li.classList.toggle('on', n === quick.idx); li.setAttribute('aria-selected', String(n === quick.idx)); });
    if (quick.items.length) input.setAttribute('aria-activedescendant', 'quick-' + quick.idx); else input.removeAttribute('aria-activedescendant');
    const on = $('quick-list').querySelector('li.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function openQuick() {
    if (EMBEDDED || !S.repo || !$('welcome').hidden) return; // not over the start screen
    if (!$('quick').hidden) { $('quick-input').focus(); $('quick-input').select(); return; } // already open: keep the text
    quick.back = document.activeElement;
    $('quick').hidden = false;
    $('quick-input').value = ''; quick.idx = 0;
    $('quick-input').focus();
    renderQuick();
  }
  function quickRefocus() {
    if (quick.back && quick.back.isConnected && quick.back.focus) quick.back.focus();
  }
  function closeQuick(refocus) {
    if ($('quick').hidden) return;
    $('quick').hidden = true;
    if (refocus) quickRefocus();
  }
  async function pickQuick(it) {
    closeQuick(false);
    await openFile(it.path);
    if (S.path !== it.path) quickRefocus(); // cancelled or failed
  }
  function onQuickKey(e) {
    const n = quick.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (n) { quick.idx = (quick.idx + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; markQuick(); }
    } else if (e.key === 'Enter') { if (n) pickQuick(quick.items[quick.idx]); }
    else if (e.key === 'Escape') closeQuick(true);
    else return;
    e.preventDefault();
  }
  function closeFile() {
    clearThreads();
    S.path = ''; S.dirty = false; S.baseline = '';
    $('path').textContent = 'No file open';
    showNotice(''); setStatus('');
    showMode('fmt');
    renderState();
  }
  async function openFile(path) {
    if (path === S.path) return;
    if (!confirmDiscard()) return;
    clearThreads();
    imageCache.clear(); // pictures may have changed on disk since
    setStatus('Loading…');
    try {
      const repo = S.repo;
      const j = await api('/api/file?repo=' + encodeURIComponent(repo) + '&path=' + encodeURIComponent(path));
      if (repo !== S.repo) return; // another repo was picked meanwhile
      S.path = path;
      S.version = j.version || '';
      $('path').textContent = path;
      if (!S.local) renderBranch(j.branch);
      showContent(j.content);
      setStatus('');
      $('canvas').scrollTop = 0;
      revealFile(path);
      renderFiles();
      const on = $('files').querySelector('li.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
      renderState();
      rememberPlace(path);
    } catch (e) {
      setStatus(e.message, 'bad');
    }
  }
  function showContent(content) {
    const [fm, body] = splitFrontMatter(content);
    S.frontMatter = fm;
    ed.setMarkdown(body);
    showMode('fmt');
    S.baseline = fullText();
    const n = reformatCount(content, S.baseline);
    showNotice(n ? 'The formatted editor will restyle about ' + n + ' line(s) of this file when you save. Use Markdown mode to keep exact control.' : '');
    S.dirty = false;
  }
  // The file changed outside this editor (VS Code text editor, git, undo there): show the new text.
  function reloadFromHost(content) {
    if (!S.path || content === fullText()) return;
    clearTimeout(dirtyTimer);
    const hadThreads = S.threads.length > 0;
    clearThreads();
    showContent(content);
    renderState();
    if (hadThreads) showNotice('The file changed outside this editor, so the AI threads were closed.');
  }

  // ---- save: writes the file only (in repos too). Commit and push live in Source Control.
  async function save() {
    clearTimeout(dirtyTimer);
    checkDirty();
    if (!S.path || !S.dirty || S.busy) return;
    S.busy = true; renderState(); setStatus('Saving…');
    const content = fullText();
    try {
      const r = await api('/api/save', { repo: S.repo, path: S.path, content, version: S.version });
      if (r.version) S.version = r.version;
      S.baseline = content;
      checkDirty();
      setStatus(r.saved ? (r.local ? 'Saved.' : 'Saved. Not committed yet: see Source Control.') : r.message, r.saved ? 'ok' : '');
      if (!r.local) await loadStatus();
    } catch (e) {
      setStatus(e.message, 'bad');
    } finally {
      S.busy = false; renderState();
    }
  }

  // ---- Source Control (Git repos, not inside VS Code): changed files, commit, sync with GitHub
  const SC = { status: null, unchecked: new Set(), busy: false, seq: 0 }; // seq: newest answer wins
  // Messages from git actions stay until dismissed or replaced by the next git action.
  function gitStatus(msg, kind) {
    if (EMBEDDED) return;
    const el = $('git-status');
    $('git-status-text').textContent = msg || '';
    el.className = 'status git-status' + (kind ? ' ' + kind : '');
    el.hidden = !msg;
  }
  async function loadStatus() {
    if (EMBEDDED || S.local || !S.repo) { renderSC(); return; }
    const repo = S.repo, seq = ++SC.seq;
    try {
      const st = await api('/api/status?repo=' + encodeURIComponent(repo));
      if (repo !== S.repo || seq !== SC.seq || st.busy) return; // busy: a push is running, keep what is shown
      if (SC.status && JSON.stringify(st) === JSON.stringify(SC.status)) return;
      SC.status = st;
    } catch (e) { gitStatus(e.message, 'bad'); return; }
    renderSC();
  }
  function syncAction(st) {
    if (!st.branch || st.problem) return null;
    if (!st.upstream) return { label: 'Publish', title: 'Push ' + st.branch + ' to GitHub for the first time. Pushes this branch only.' };
    if (st.ahead && st.behind) return { label: 'Diverged', off: true, title: 'Both sides have new commits. The app does not merge.' };
    if (st.behind) return { label: 'Pull', title: 'Get ' + st.behind + ' new commit(s) from GitHub (fast-forward only, never a merge).' };
    if (st.ahead) return { label: 'Push', title: 'Push ' + st.ahead + ' commit(s) on ' + st.branch + ' to GitHub. Pushes this branch only, never forced.' };
    return null;
  }
  function renderSC() {
    const st = SC.status;
    if (EMBEDDED) return;
    const sync = $('sc-sync');
    if (!st || S.local) { // nothing known yet, or no Git: the buttons stay in place, greyed out
      $('sc').hidden = true; $('sc-counts').textContent = '';
      sync.textContent = 'Push'; sync.disabled = true; sync.classList.remove('accent');
      sync.title = S.local ? 'This folder has no Git' : '';
      return;
    }
    const paths = st.changes.map((c) => c.path);
    for (const p of [...SC.unchecked]) if (!paths.includes(p)) SC.unchecked.delete(p);
    const counts = $('sc-counts');
    if (!st.branch) { counts.textContent = ''; counts.title = ''; }
    else if (!st.upstream && st.problem) { counts.textContent = 'deleted on GitHub'; counts.title = st.problem; }
    else if (!st.upstream) { counts.textContent = 'not on GitHub'; counts.title = 'This branch has no copy on GitHub yet.'; }
    else if (!st.ahead && !st.behind) { counts.textContent = '✓'; counts.title = 'Level with ' + st.upstream + ' (as of the last fetch).'; }
    else {
      counts.textContent = (st.ahead ? '↑' + st.ahead : '') + (st.ahead && st.behind ? ' ' : '') + (st.behind ? '↓' + st.behind : '');
      counts.title = st.ahead + ' commit(s) to push, ' + st.behind + ' to pull (' + st.upstream + ', as of the last fetch).';
    }
    const act = syncAction(st);
    sync.textContent = act ? act.label : 'Push';
    sync.title = act ? act.title : 'Nothing to push or pull (as of the last fetch).';
    sync.disabled = SC.busy || !act || !!act.off;
    sync.classList.toggle('accent', !!act && !act.off);
    const note = $('sc-note');
    note.textContent = st.problem || (act && act.off
      ? 'Your branch and GitHub\'s both have new commits. Merge them in git, then Fetch here.' : '');
    note.hidden = !note.textContent;
    $('sc').hidden = !paths.length && !note.textContent;
    $('sc-body').hidden = !paths.length;
    const ul = $('sc-files');
    ul.textContent = '';
    for (const c of st.changes) {
      const li = document.createElement('li');
      const lab = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox'; box.checked = !SC.unchecked.has(c.path); box.disabled = SC.busy;
      box.setAttribute('aria-label', 'Commit ' + c.path);
      box.onchange = () => { if (box.checked) SC.unchecked.delete(c.path); else SC.unchecked.add(c.path); renderCommit(); };
      const name = document.createElement('span');
      name.className = 'sc-path'; name.textContent = c.path; name.title = c.path;
      const tag = document.createElement('span');
      tag.className = 'sc-state'; tag.textContent = c.state;
      tag.title = { M: 'Changed', A: 'Added', D: 'Deleted', R: 'Renamed' }[c.state] || c.state;
      lab.append(box, name);
      li.append(lab, tag);
      ul.appendChild(li);
    }
    renderCommit();
  }
  function scChecked() {
    return SC.status ? SC.status.changes.map((c) => c.path).filter((p) => !SC.unchecked.has(p)) : [];
  }
  function renderCommit() {
    const n = scChecked().length;
    const b = $('sc-commit');
    b.disabled = SC.busy || !n;
    b.textContent = n > 1 ? 'Commit ' + n + ' files' : 'Commit';
  }
  function scBusy(on) {
    SC.busy = on;
    renderSC();
  }
  async function commit() {
    if (SC.busy || !SC.status) return;
    clearTimeout(dirtyTimer); checkDirty(); // the last keystrokes count
    if (S.dirty && S.path) {
      if (!confirm('The open file has unsaved changes. Save it, then commit?')) return;
      await save();
      if (S.dirty) return; // the save was refused; its message shows
      await loadStatus();
    }
    const paths = scChecked();
    if (!paths.length) return;
    scBusy(true); gitStatus('Committing…');
    try {
      const r = await api('/api/commit', { repo: S.repo, paths, message: $('message').value });
      $('message').value = '';
      SC.seq++; SC.status = r.status; SC.unchecked.clear();
      const next = r.status.upstream ? 'Push when you are ready.' : 'Publish the branch to put it on GitHub.';
      gitStatus('Committed ' + r.sha + ' on ' + r.branch + ' (' + r.count + ' file' + (r.count > 1 ? 's' : '') + '). ' + next, 'ok');
    } catch (e) {
      gitStatus(e.message, 'bad');
      SC.status = null;
      await loadStatus();
    } finally {
      scBusy(false);
    }
  }
  async function sync() {
    if (SC.busy || !SC.status) return;
    const act = syncAction(SC.status);
    if (!act || act.off) return;
    scBusy(true); gitStatus(act.label === 'Pull' ? 'Pulling from GitHub…' : act.label === 'Publish' ? 'Publishing…' : 'Syncing with GitHub…');
    try {
      const r = await api('/api/sync', { repo: S.repo });
      SC.seq++; SC.status = r.status;
      await loadBranches(false);
      const parts = [];
      if (r.pulled) parts.push('Pulled ' + r.pulled + ' commit' + (r.pulled > 1 ? 's' : '') + ' into ' + r.branch + '.');
      if (r.pushed) parts.push('Pushed ' + r.branch + ' to GitHub.');
      if (r.push_error) {
        gitStatus(parts.concat('Push failed: your commits stay on this computer (' + (r.status.ahead || 'not yet published') + ' to push), on branch ' + r.branch + '. ' + r.push_error).join(' '), 'bad');
      } else {
        gitStatus(parts.join(' ') || r.branch + ' is up to date with GitHub.', 'ok');
      }
      if (r.pulled) await reloadAfterPull();
    } catch (e) {
      gitStatus(e.message, 'bad');
      SC.status = null;
      await loadStatus();
    } finally {
      scBusy(false);
    }
  }
  // A pull may change files on disk: refresh the list and the open file (unless it has unsaved changes).
  async function reloadAfterPull() {
    const f = await api('/api/files?repo=' + encodeURIComponent(S.repo));
    S.files = f.files;
    renderFiles();
    if (!S.path) return;
    clearTimeout(dirtyTimer); checkDirty(); // S.dirty lags typing by 150 ms
    if (S.dirty) { showNotice('Files changed on disk after the pull. Save may be refused for this file; copy your text first.'); return; }
    const p = S.path;
    if (!S.files.includes(p)) { closeFile(); return; }
    const j = await api('/api/file?repo=' + encodeURIComponent(S.repo) + '&path=' + encodeURIComponent(p));
    if (j.version === S.version) return;
    clearThreads();
    S.version = j.version || '';
    showContent(j.content);
    renderState();
  }

  // ---- floating selection toolbar
  let menuAt = null; // where a right click opened the toolbar; it stays there without a selection
  function hideBubble() { $('bubble').hidden = true; menuAt = null; bubbleRow('main'); }
  function insideFloating(node) {
    return !!(node && node.closest && (node.closest('#bubble') || node.closest('#slash')));
  }
  function updateBubble() {
    const b = $('bubble');
    if (S.mode !== 'fmt' || !S.path) { hideBubble(); return; }
    const sel = ed.getSelection();
    if (!sel && !menuAt) { if (!insideFloating(document.activeElement)) hideBubble(); return; }
    b.hidden = false;
    const act = ed.active();
    b.querySelectorAll('[data-cmd]').forEach((btn) => btn.classList.toggle('on', !!act[{ bullet: 'bulletList', ordered: 'orderedList', quote: 'blockquote' }[btn.dataset.cmd] || btn.dataset.cmd]));
    $('b-link').classList.toggle('on', !!act.link);
    const w = b.offsetWidth * zoom, h = b.offsetHeight * zoom; // positions are screen pixels; what we set gets zoomed
    let top = menuAt ? menuAt.y + 8 : sel.rect.top - h - 8;
    if (top < 8) top = sel.rect.bottom + 8;
    top = Math.max(8, Math.min(top, innerHeight - h - 8));
    const mid = menuAt ? menuAt.x + w / 2 : (sel.rect.left + sel.rect.right) / 2;
    b.style.top = top / zoom + 'px'; b.style.left = Math.max(8, Math.min(mid - w / 2, innerWidth - w - 8)) / zoom + 'px';
  }
  function bubbleRow(name) { for (const n of ['main', 'link', 'image']) $('bubble-' + n).hidden = n !== name; }
  function showLinkRow(on) {
    bubbleRow(on ? 'link' : 'main');
    if (on) { $('link-url').value = ed.linkHref(); $('link-url').focus(); }
  }
  // Right click opens the toolbar at the pointer. Shift + right click keeps the normal menu (paste, spelling).
  function onContextMenu(e) {
    if (e.shiftKey || S.mode !== 'fmt' || !S.path) return;
    e.preventDefault();
    hideBubble();
    ed.cursorAt(e.clientX, e.clientY);
    menuAt = { x: e.clientX, y: e.clientY };
    updateBubble();
  }

  // ---- image picker in the toolbar: folders and images of the open repo or folder, one level at a time like a path
  // completion, plus images whose path contains the text
  const pick = { files: [], items: [], idx: -1, loading: false, gen: 0 };
  async function openImages() {
    const gen = ++pick.gen;
    Object.assign(pick, { files: [], idx: -1, loading: true });
    $('img-path').value = ''; $('img-alt').value = '';
    bubbleRow('image');
    $('img-path').focus();
    renderImages();
    let error = '';
    try { pick.files = (await api('/api/images?repo=' + encodeURIComponent(S.repo))).files; } catch (e) { error = e.message; }
    if (gen !== pick.gen || $('bubble-image').hidden) return;
    pick.loading = false;
    renderImages(error);
  }
  function renderImages(error) {
    const q = $('img-path').value.trim().replace(/^\//, ''), low = q.toLowerCase();
    const dir = low.slice(0, low.lastIndexOf('/') + 1), found = new Map();
    for (const f of pick.files) {
      const l = f.toLowerCase();
      if (!l.startsWith(low)) continue;
      const cut = f.indexOf('/', dir.length);
      const path = cut < 0 ? f : f.slice(0, cut + 1);
      found.set(path, { path, folder: cut >= 0 });
    }
    const items = [...found.values()].sort((a, b) => b.folder - a.folder || byName(a.path, b.path));
    if (low) for (const f of pick.files) if (!found.has(f) && f.toLowerCase().includes(low) && !f.toLowerCase().startsWith(low)) items.push({ path: f, folder: false });
    pick.items = items.slice(0, 50);
    pick.idx = Math.min(pick.idx, pick.items.length - 1);
    const ul = $('img-list');
    ul.textContent = '';
    pick.items.forEach((it, n) => {
      const li = el('li', n === pick.idx ? 'on' : '', it.path);
      li.id = 'img-' + n;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(n === pick.idx));
      li.onmousedown = (e) => { e.preventDefault(); chooseImage(it); };
      ul.appendChild(li);
    });
    const input = $('img-path');
    input.setAttribute('aria-expanded', String(pick.items.length > 0));
    if (pick.idx >= 0) { input.setAttribute('aria-activedescendant', 'img-' + pick.idx); ul.children[pick.idx].scrollIntoView({ block: 'nearest' }); } else input.removeAttribute('aria-activedescendant');
    $('img-note').textContent = error || (pick.loading ? 'Looking for images…' : !pick.files.length ? 'No images in this folder.' : !items.length ? 'No matching image. Insert uses the path as typed.' : items.length > 50 ? 'More images: type to narrow.' : '');
    updateBubble();
  }
  function chooseImage(it) { // a folder opens, an image is inserted
    $('img-path').value = it.path;
    pick.idx = -1;
    if (it.folder) renderImages(); else insertImage();
  }
  // The path from the open file's folder, as markdown needs it: spaces and brackets encoded.
  function relativePath(path) {
    const from = (S.path || '').split('/').slice(0, -1), to = path.split('/');
    let i = 0;
    while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
    return [...from.slice(i).map(() => '..'), ...to.slice(i)].join('/')
      .replace(/[%\s#?()<>]/g, (c) => (/[()]/.test(c) ? '%' + c.charCodeAt(0).toString(16) : encodeURIComponent(c)));
  }
  function insertImage() {
    const typed = $('img-path').value.trim();
    if (!typed) { $('img-path').focus(); return; }
    const known = pick.files.includes(typed.replace(/^\//, ''));
    const src = known ? relativePath(typed.replace(/^\//, '')) : typed.replace(/\s/g, '%20');
    const alt = $('img-alt').value.trim() || typed.split('/').pop().replace(/\.[a-z0-9]+$/i, '');
    hideBubble();
    imageCache.clear(); // the file may be new since it was last looked up
    ed.insertImage(src, alt);
  }
  function onImageKey(e) {
    const n = pick.items.length;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (n) { pick.idx = e.key === 'ArrowDown' ? (pick.idx + 1) % n : (pick.idx <= 0 ? n : pick.idx) - 1; renderImages(); }
    } else if (e.key === 'Tab' && !e.shiftKey && pick.idx >= 0) {
      const it = pick.items[pick.idx]; // Tab completes, Enter inserts
      $('img-path').value = it.path; pick.idx = -1; renderImages();
    } else if (e.key === 'Enter') { if (pick.idx >= 0) chooseImage(pick.items[pick.idx]); else insertImage(); }
    else return;
    e.preventDefault();
  }

  // ---- slash menu
  function hideSlash() { $('slash').hidden = true; slash.info = null; slash.shownKey = ''; }
  function renderSlash() {
    const el = $('slash');
    el.textContent = '';
    slash.items.forEach((it, i) => {
      const d = document.createElement('div');
      d.textContent = it.label;
      d.setAttribute('role', 'option');
      if (i === slash.idx) d.className = 'on';
      d.onmousedown = (e) => { e.preventDefault(); runSlash(it); };
      el.appendChild(d);
    });
  }
  function onSlash(info) {
    if (!info || S.mode !== 'fmt') { hideSlash(); slash.dismissed = ''; return; }
    const key = info.from + ':' + info.query;
    if (slash.dismissed === key) { $('slash').hidden = true; return; }
    const q = info.query.trim().toLowerCase();
    const items = SLASH_ITEMS.filter((it) => !q || it.label.toLowerCase().includes(q));
    if (!items.length) { hideSlash(); return; }
    slash.info = info;
    if (key !== slash.shownKey) { slash.items = items; slash.idx = 0; slash.shownKey = key; renderSlash(); }
    const el = $('slash');
    el.hidden = false;
    const top = info.rect.bottom + 6;
    el.style.top = Math.min(top, innerHeight - el.offsetHeight * zoom - 8) / zoom + 'px';
    el.style.left = Math.max(8, Math.min(info.rect.left, innerWidth - el.offsetWidth * zoom - 8)) / zoom + 'px';
  }
  function runSlash(item) {
    const info = slash.info;
    hideSlash();
    if (info) ed.slashRun(info, item.id);
  }
  function onSlashKey(e) {
    if ($('slash').hidden || !slash.items.length) return false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      slash.idx = (slash.idx + (e.key === 'ArrowDown' ? 1 : slash.items.length - 1)) % slash.items.length;
      renderSlash();
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') { runSlash(slash.items[slash.idx]); return true; }
    if (e.key === 'Escape') {
      slash.dismissed = slash.info.from + ':' + slash.info.query;
      $('slash').hidden = true;
      return true;
    }
    return false;
  }

  // ---- AI threads (right panel). Live only while the file is open.
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  // The assistant's replies: plain text with **bold** and `code` shown, everything else literal (no HTML).
  function richText(text) {
    const box = el('div', 'msg-text');
    for (const part of text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)) {
      if (!part) continue;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) box.appendChild(el('strong', '', part.slice(2, -2)));
      else if (part.startsWith('`') && part.endsWith('`') && part.length > 2) box.appendChild(el('code', '', part.slice(1, -1)));
      else box.appendChild(document.createTextNode(part));
    }
    return box;
  }
  function diffNode(before, after) {
    const box = el('div', 'diff');
    for (const p of wordDiff(before, after)) box.appendChild(el(p.t === 'ins' ? 'ins' : p.t === 'del' ? 'del' : 'span', '', p.s));
    return box;
  }
  function thread(id) { return S.threads.find((t) => t.id === id); }
  // The passage as markdown right now, or null if it was deleted.
  function passageNow(t) {
    if (t.whole) return fullText();
    if (t.mode === 'fmt') { const a = ed.getAnchor(t.id); return a ? a.markdown : null; }
    const v = $('source').value;
    return t.end > t.start ? v.slice(t.start, t.end) : null;
  }
  function putPassage(t, text) {
    if (t.whole) {
      if (t.mode === 'fmt') { const [fm, body] = splitFrontMatter(text); S.frontMatter = fm || S.frontMatter; ed.setMarkdown(body); }
      else $('source').value = text;
    } else if (t.mode === 'fmt') {
      if (!ed.replaceAnchor(t.id, text, passageNow(t))) return false;
    } else {
      const ta = $('source');
      ta.value = ta.value.slice(0, t.start) + text + ta.value.slice(t.end);
      t.end = t.start + text.length;
      ta.dataset.prev = ta.value;
    }
    checkDirty();
    return true;
  }
  // Markdown mode: keep each thread's offsets in step with typing (common prefix/suffix of old and new text).
  function shiftMdAnchors() {
    const ta = $('source'), now = ta.value, prev = ta.dataset.prev === undefined ? now : ta.dataset.prev;
    ta.dataset.prev = now;
    if (prev === now) return;
    let p = 0;
    while (p < prev.length && p < now.length && prev[p] === now[p]) p++;
    let e = 0;
    while (e < prev.length - p && e < now.length - p && prev[prev.length - 1 - e] === now[now.length - 1 - e]) e++;
    const oldEnd = prev.length - e, delta = now.length - prev.length;
    for (const t of S.threads) {
      if (t.mode !== 'md' || t.whole) continue;
      if (oldEnd <= t.start) { t.start += delta; t.end += delta; }
      else if (p < t.end) { t.end = Math.max(t.start, t.end + delta); if (p < t.start) t.start = p; }
    }
  }
  function startThread() {
    if (!S.path) return;
    const t = { id: 't' + nextThread++, mode: S.mode, whole: true, quote: 'Whole file', messages: [], draft: '', busy: false, error: '' };
    if (S.mode === 'fmt') {
      const sel = ed.getSelection();
      if (sel) { t.whole = false; t.quote = sel.text; ed.addAnchor(t.id, sel.from, sel.to); }
    } else {
      const ta = $('source');
      if (ta.selectionEnd > ta.selectionStart) {
        t.whole = false; t.start = ta.selectionStart; t.end = ta.selectionEnd; t.quote = ta.value.slice(t.start, t.end);
        ta.dataset.prev = ta.value;
      }
    }
    hideBubble();
    S.threads.unshift(t);
    activate(t.id, false);
    const box = document.querySelector('#threads .thread.on textarea');
    if (box) box.focus();
  }
  function activate(id, scroll) {
    S.active = id;
    if (S.mode === 'fmt') ed.setActiveAnchor(id);
    const t = thread(id);
    if (scroll && t && !t.whole) {
      if (t.mode === 'fmt') ed.scrollToAnchor(id);
      else if (passageNow(t) !== null) { const ta = $('source'); ta.focus(); ta.setSelectionRange(t.start, t.end); }
    }
    renderThreads();
  }
  function closeThread(id) {
    const t = thread(id);
    if (t && t.mode === 'fmt' && !t.whole && ed) ed.removeAnchor(id);
    S.threads = S.threads.filter((x) => x.id !== id);
    if (S.active === id) S.active = S.threads.length ? S.threads[0].id : null;
    if (S.mode === 'fmt' && ed) ed.setActiveAnchor(S.active);
    renderThreads();
  }
  function clearThreads() {
    if (ed) ed.clearAnchors();
    S.threads = []; S.active = null;
    delete $('source').dataset.prev;
    renderThreads();
  }
  async function send(t, text) {
    text = (text || '').trim();
    if (!text || t.busy) return;
    const before = passageNow(t);
    t.messages.push({ role: 'user', text });
    t.draft = ''; t.error = ''; t.busy = true;
    renderThreads();
    try {
      const r = await api('/api/ask', {
        repo: S.repo, path: S.path, document: fullText(),
        selection: t.whole ? '' : (before === null ? t.quote : before),
        messages: t.messages.map((m) => ({ role: m.role, text: m.text })),
        personal: settings.personal,
      });
      if (!thread(t.id)) return; // closed meanwhile
      const msg = { role: 'claude', text: r.text };
      t.messages.push(msg);
      if (r.replacement) {
        if (before === null) {
          msg.orphan = r.replacement;
          t.error = 'The passage was deleted, so the assistant could not change it. Its suggestion is shown above.';
        } else if (passageNow(t) !== before || !putPassage(t, r.replacement)) {
          msg.orphan = r.replacement;
          t.error = 'The passage changed while the assistant was answering, so nothing was changed. Ask again to apply it.';
        } else {
          msg.change = { before, after: r.replacement };
          setStatus('The assistant changed the document. Save when you are ready.');
        }
      }
    } catch (e) {
      t.error = e.message;
    } finally {
      t.busy = false;
      renderThreads();
    }
  }
  function undoChange(t, msg) {
    if (passageNow(t) !== msg.change.after) { t.error = 'The passage changed after the assistant edited it, so Undo is not possible. Use Ctrl+Z in the editor.'; renderThreads(); return; }
    putPassage(t, msg.change.before);
    msg.change.undone = true;
    t.messages.push({ role: 'user', text: '(I undid your change.)' });
    renderThreads();
  }
  const QUICK = [
    ['Shorter', 'Make it shorter without losing the meaning, and apply it.'],
    ['Clearer', 'Rewrite it to be clearer and simpler, and apply it.'],
    ['Fix grammar', 'Fix spelling and grammar only, and apply it.'],
  ];
  function renderThreads() {
    const list = $('threads');
    const keep = document.activeElement && document.activeElement.closest && document.activeElement.closest('#threads textarea');
    list.textContent = '';
    $('claude-empty').hidden = S.threads.length > 0;
    $('thread-count').textContent = S.threads.length ? S.threads.length + (S.threads.length > 1 ? ' threads' : ' thread') : '';
    for (const t of S.threads) {
      const on = t.id === S.active;
      const card = el('article', 'thread' + (on ? ' on' : ''));
      card.dataset.id = t.id;
      const head = el('div', 't-head');
      const lost = !t.whole && passageNow(t) === null;
      const q = el('button', 't-quote' + (t.whole ? ' whole' : '') + (lost ? ' lost' : ''), lost ? 'Passage deleted: ' + t.quote : t.quote);
      q.type = 'button'; q.title = 'Show this passage';
      q.onclick = () => activate(t.id, true);
      const x = el('button', 't-close'); x.type = 'button'; x.title = 'Close thread'; x.setAttribute('aria-label', 'Close thread');
      x.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      x.onclick = () => closeThread(t.id);
      head.append(q, x);
      card.appendChild(head);
      const msgs = on ? t.messages : t.messages.slice(-1);
      if (msgs.length) {
        const box = el('div', 't-msgs');
        for (const m of msgs) {
          const row = el('div', 'msg from-' + m.role);
          if (m.role === 'claude') row.appendChild(richText(m.text)); else row.appendChild(el('div', 'msg-text', m.text));
          if (on && m.change) {
            const c = el('div', 'change' + (m.change.undone ? ' undone' : ''));
            c.appendChild(el('div', 'change-head', m.change.undone ? 'Change undone' : 'Changed in the document'));
            c.appendChild(diffNode(m.change.before, m.change.after));
            if (!m.change.undone) { const u = el('button', 'undo', 'Undo'); u.type = 'button'; u.onclick = () => undoChange(t, m); c.appendChild(u); }
            row.appendChild(c);
          }
          if (on && m.orphan) { const c = el('div', 'change orphan'); c.appendChild(el('div', 'change-head', 'Not applied')); c.appendChild(el('div', 'diff', m.orphan)); row.appendChild(c); }
          box.appendChild(row);
        }
        card.appendChild(box);
      }
      if (t.busy) card.appendChild(el('div', 'msg from-claude thinking', 'Thinking…'));
      if (on && t.error) card.appendChild(el('p', 'error', t.error));
      if (on) {
        if (!t.messages.length) {
          const chips = el('div', 'chips');
          for (const [label, ins] of QUICK) { const b = el('button', '', label); b.type = 'button'; b.disabled = t.busy; b.onclick = () => send(t, ins); chips.appendChild(b); }
          card.appendChild(chips);
        }
        const form = el('div', 'composer');
        const ta = el('textarea'); ta.rows = 2; ta.value = t.draft; ta.setAttribute('aria-label', 'Message to the assistant');
        ta.placeholder = t.messages.length ? 'Reply, or say which option to use' : 'Ask about this passage or say what to change';
        ta.oninput = () => { t.draft = ta.value; };
        ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(t, ta.value); } };
        const go = el('button', 'accent send', 'Send'); go.type = 'button'; go.disabled = t.busy; go.onclick = () => send(t, ta.value);
        form.append(ta, go);
        card.appendChild(form);
      } else {
        card.onclick = (e) => { if (!e.target.closest('button')) activate(t.id, true); };
      }
      list.appendChild(card);
    }
    if (keep) { const ta = list.querySelector('.thread.on textarea'); if (ta) { ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; } }
    const onCard = list.querySelector('.thread.on .t-msgs');
    if (onCard) onCard.scrollTop = onCard.scrollHeight;
  }

  // ---- AI backend settings (Claude CLI, Anthropic API, OpenRouter)
  const BACKEND_NAMES = { auto: 'Automatic', cli: 'Claude CLI', anthropic: 'Anthropic API', openrouter: 'OpenRouter' };
  let aiView = null;
  async function loadAi() {
    const box = $('ai');
    try { aiView = await api('/api/settings'); } catch (e) { box.textContent = ''; box.append(el('p', 'error', e.message)); return; }
    renderAi();
  }
  function aiResult(row, ok, text) {
    const r = row.querySelector('.ai-result');
    r.className = 'ai-result ' + (ok ? 'ok' : 'bad');
    r.textContent = text;
  }
  function aiButton(label, fn) {
    const b = el('button', '', label); b.type = 'button';
    b.onclick = async () => { b.disabled = true; try { await fn(); } finally { b.disabled = false; } };
    return b;
  }
  async function testBackend(name, row) {
    aiResult(row, true, 'Testing…');
    try {
      const r = await api('/api/settings/test', { backend: name });
      aiResult(row, r.ok, r.ok ? 'Works. Answer in ' + r.seconds + ' s: "' + r.reply + '"' : r.error);
    } catch (e) { aiResult(row, false, e.message); }
  }
  async function saveAi(body, row) {
    try { aiView = await api('/api/settings', body); renderAi(); return true; } catch (e) { if (row) aiResult(row, false, e.message); return false; }
  }
  function renderAi() {
    const box = $('ai');
    box.textContent = '';
    if (aiView.preview) {
      box.append(el('p', 'hint', 'In this preview Claude runs inside the page. Backend settings work in the local app and in VS Code.'));
      return;
    }
    const sel = el('select'); sel.id = 'backend'; sel.setAttribute('aria-label', 'AI backend');
    for (const [k, v] of Object.entries(BACKEND_NAMES)) { const o = el('option', '', k === 'auto' ? v + ': CLI, then API keys' : v); o.value = k; sel.append(o); }
    sel.value = aiView.backend;
    sel.onchange = () => saveAi({ backend: sel.value });
    box.append(sel);
    const show = aiView.backend === 'auto' ? ['cli', 'anthropic', 'openrouter'] : [aiView.backend];
    for (const name of show) {
      const row = el('div', 'prov'); row.dataset.p = name;
      row.append(el('strong', '', BACKEND_NAMES[name]));
      if (name === 'cli') {
        row.append(el('p', 'hint', aiView.cli.found ? 'Found the claude command on this computer.' : 'The claude command was not found. Install Claude Code and log in once.'));
      } else {
        const v = aiView[name];
        row.append(el('p', 'hint', v.key === 'settings' ? 'API key saved.' : v.key === 'environment' ? 'Using the key from ' + v.env + '.' : 'No API key yet.'));
        const key = el('input'); key.type = 'password'; key.autocomplete = 'off'; key.spellcheck = false;
        key.placeholder = v.key ? 'Paste a new key to replace it' : 'Paste your API key'; key.setAttribute('aria-label', BACKEND_NAMES[name] + ' API key');
        const model = el('input'); model.type = 'text'; model.value = v.model; model.spellcheck = false;
        model.placeholder = v.default_model; model.setAttribute('aria-label', BACKEND_NAMES[name] + ' model');
        const lk = el('label', 'lbl', 'API key'), lm = el('label', 'lbl', 'Model');
        key.id = 'key-' + name; model.id = 'model-' + name; lk.htmlFor = key.id; lm.htmlFor = model.id;
        row.append(lk, key, lm, model);
        const acts = el('div', 'inline');
        acts.append(aiButton('Save', async () => {
          if (await saveAi({ [name]: { key: key.value, model: model.value } }, row)) aiResult($('ai').querySelector('[data-p="' + name + '"]'), true, 'Saved.');
        }));
        if (v.key === 'settings') acts.append(aiButton('Remove key', () => saveAi({ [name]: { clear_key: true } }, row)));
        row.append(acts);
      }
      const t = aiButton('Test connection', () => testBackend(name, row));
      t.classList.add('test');
      row.append(t, el('p', 'ai-result'));
      box.append(row);
    }
    if (aiView.key_store_error) box.append(el('p', 'error', aiView.key_store_error));
    if (aiView.key_store) box.append(el('p', 'hint', 'Keys are stored encrypted in ' + aiView.key_store + ', never in plain text, and are never shown again.'));
    if (aiView.version) $('version').textContent = 'Modern MD Editor ' + aiView.version;
  }

  function buildSettings() {
    const box = $('skins');
    $('skin-set').hidden = SKINS.length < 2; // VS Code plugin: no choice, it follows the VS Code theme
    SKINS.forEach(([id, name]) => {
      const lab = el('label', 'skin-opt');
      const r = el('input'); r.type = 'radio'; r.name = 'skin'; r.value = id; r.checked = settings.skin === id;
      r.onchange = () => { applySkin(id); pref.set('skin', id); colorTitleBar(); };
      const sw = el('span', 'sw'); sw.dataset.s = id; sw.setAttribute('aria-hidden', 'true');
      sw.append(el('i'), el('i'), el('i'));
      lab.append(r, sw, el('span', 'name', name));
      box.append(lab);
    });
    $('personal').checked = settings.personal;
    $('personal').onchange = (e) => { settings.personal = e.target.checked; pref.set('personal', e.target.checked ? 'on' : 'off'); };
    const btn = $('settings-btn'), panel = $('settings');
    const show = (on) => {
      panel.hidden = !on; btn.setAttribute('aria-expanded', String(on));
      if (on) (panel.querySelector('#skin-set:not([hidden]) input:checked') || panel.querySelector('input:not([name=skin])')).focus();
    };
    btn.onclick = () => { if (panel.hidden) loadAi(); show(panel.hidden); };
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { show(false); btn.focus(); } });
    document.addEventListener('mousedown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) show(false); });
  }

  // ---- start screen: pick a project of the folder given, open a folder, clone, recent folders. In browser mode only
  // the projects of the folder given at start, and a clone into that folder.
  const DESKTOP = !!(HOST && HOST.desktop);
  const W = { busy: false };
  function wStatus(msg, kind) {
    const p = $('w-status');
    p.textContent = msg || '';
    p.className = 'status' + (kind ? ' ' + kind : '');
  }
  async function showWelcome(msg) {
    const ws = await api('/api/workspace');
    const row = (ul, name, note, title, body) => {
      const b = el('button');
      b.type = 'button'; b.title = title;
      b.append(el('span', '', name), el('span', 'w-path', note));
      b.onclick = () => openFolder(body);
      ul.appendChild(el('li')).appendChild(b);
    };
    const last = (f) => f.split(/[\\/]/).filter(Boolean).pop() || f;
    $('w-recent').textContent = ''; $('w-projects').textContent = '';
    for (const f of ws.recent) row($('w-recent'), last(f), f, f, { recent: f });
    for (const p of ws.projects) row($('w-projects'), p.name, p.id === '.' ? 'files directly in this folder' : p.local ? 'folder' : 'Git repo', p.name, { project: p.id });
    $('w-projects-sec').hidden = !ws.projects.length;
    if (ws.base) $('w-projects-head').textContent = 'Pick one to open from ' + last(ws.base);
    $('w-open').hidden = !DESKTOP;
    if (!DESKTOP) $('w-clone-hint').textContent = 'From GitHub into ' + last(ws.base);
    $('w-recent-sec').hidden = !ws.recent.length;
    $('w-back').hidden = !ws.root;
    $('w-back').textContent = ws.root ? 'Back to ' + ws.name : '';
    $('w-clone-row').hidden = true;
    wStatus(msg || '', msg ? 'bad' : '');
    $('welcome').hidden = false;
    ($('w-projects').querySelector('button') || $('w-open')).focus();
  }
  function hideWelcome() { $('welcome').hidden = true; }
  // One call to Python at a time; the start screen is locked only while it waits (the folder loads afterwards).
  async function wBusy(label, fn) {
    if (W.busy) return null;
    W.busy = true; wStatus(label);
    const all = document.querySelectorAll('#welcome button, #welcome input');
    all.forEach((x) => { x.disabled = true; });
    try {
      const r = await fn();
      if (r && r.cancelled) { wStatus(''); return null; }
      return r;
    } catch (e) { wStatus(e.message, 'bad'); return null; } finally {
      W.busy = false;
      all.forEach((x) => { x.disabled = false; });
    }
  }
  async function openFolder(body) {
    const r = await wBusy(body.recent || body.project ? 'Opening…' : 'Choose a folder in the dialog…', () => api('/api/open', body));
    if (r && r.choose) await showWelcome(); else if (r) await enterFolder();
  }
  async function cloneToFolder() {
    const url = $('w-clone-url').value.trim();
    if (!url) { $('w-clone-url').focus(); return; }
    const r = await wBusy(DESKTOP ? 'Choose where the clone goes, then wait for git…' : 'Cloning…', () => api('/api/clone', DESKTOP ? { url, pick: true } : { url }));
    if (!r) return;
    $('w-clone-url').value = '';
    await enterFolder();
    setStatus('Cloned ' + r.name + '.', 'ok');
  }
  async function enterFolder() {
    hideWelcome();
    try { await loadFolder(); } catch (e) { setStatus(e.message, 'bad'); }
  }

  // ---- wire up
  function init() {
    buildSettings();
    ed = MdEditor.create($('editor'), {
      onChange: () => { menuAt = null; scheduleDirty(); updateBubble(); },
      onSelection: updateBubble,
      onBlur: () => setTimeout(() => { if (!insideFloating(document.activeElement)) hideBubble(); }, 0),
      onSlash, onSlashKey,
      onAnchorClick: (id) => { if (thread(id) && S.active !== id) activate(id, false); },
      imageUrl: HOST && HOST.imageUrl ? HOST.imageUrl : serverImageUrl, // the plugin loads images itself
    });
    $('source').addEventListener('input', () => { shiftMdAnchors(); scheduleDirty(); });
    $('filter').oninput = () => renderFiles();
    $('files').onclick = (e) => { const li = e.target.closest('#files li'); if (li) onFileRow(li); };
    $('files').onkeydown = onFilesKey;
    $('files').addEventListener('focusin', (e) => { for (const li of $('files').children) li.tabIndex = li === e.target ? 0 : -1; });
    $('quick-btn').onclick = openQuick;
    $('quick-input').oninput = () => { quick.idx = 0; renderQuick(); };
    $('quick-input').onkeydown = onQuickKey;
    document.addEventListener('mousedown', (e) => { if (!$('quick').hidden && !$('quick').contains(e.target)) closeQuick(false); });
    $('branch').onchange = (e) => switchBranch(e.target.value);
    $('fetch').onclick = fetchRemote;
    $('newbranch-go').onclick = newBranch;
    $('newbranch-x').onclick = () => askNewBranch(false);
    $('newbranch').onkeydown = (e) => { if (e.key === 'Enter') newBranch(); if (e.key === 'Escape') { askNewBranch(false); $('branch').focus(); } };
    $('sc-commit').onclick = commit;
    $('sc-sync').onclick = sync;
    $('message').addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') commit(); });
    $('git-status-x').onclick = () => gitStatus('');
    addEventListener('focus', () => { if (!SC.busy && SC.status) loadStatus(); }); // files may have changed in another program
    $('mode-fmt').onclick = toFormattedMode;
    $('mode-md').onclick = toMarkdownMode;
    $('save').onclick = save;
    $('ask-btn').onclick = startThread;
    $('editor').addEventListener('contextmenu', onContextMenu);
    document.addEventListener('mousedown', (e) => { if (menuAt && !insideFloating(e.target)) hideBubble(); });
    $('canvas').addEventListener('scroll', () => { if (menuAt && $('bubble-image').hidden && $('bubble-link').hidden) hideBubble(); updateBubble(); if (!$('slash').hidden) hideSlash(); });

    // bubble buttons keep editor focus
    $('bubble').addEventListener('mousedown', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
    $('bubble').querySelectorAll('[data-cmd]').forEach((btn) => { btn.onclick = () => { const menu = menuAt; ed.cmd(btn.dataset.cmd); if (menu) hideBubble(); updateBubble(); }; });
    $('b-link').onclick = () => showLinkRow(true);
    $('link-apply').onclick = () => { ed.setLink($('link-url').value.trim()); showLinkRow(false); ed.focus(); updateBubble(); };
    $('link-cancel').onclick = () => { showLinkRow(false); ed.focus(); };
    $('link-url').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('link-apply').click(); } if (e.key === 'Escape') $('link-cancel').click(); });
    $('b-ask').onclick = startThread;
    $('b-table').onclick = () => { hideBubble(); ed.insertTable(); };
    $('b-image').onclick = openImages;
    $('img-path').oninput = () => { pick.idx = -1; renderImages(); };
    $('img-path').addEventListener('keydown', onImageKey);
    $('img-alt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); insertImage(); } });
    $('img-apply').onclick = insertImage;
    $('img-cancel').onclick = () => { hideBubble(); ed.focus(); };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (menuAt || !$('bubble-image').hidden) && !$('bubble').hidden) { e.preventDefault(); hideBubble(); ed.focus(); } });

    addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (EMBEDDED) { clearTimeout(dirtyTimer); checkDirty(); HOST.save(); } else save();
      }
      // Go to file. Not in VS Code: there Ctrl+P is VS Code's own.
      if (!EMBEDDED && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyP') { e.preventDefault(); openQuick(); }
    });
    if (DESKTOP) {
      setZoom(+pref.get('zoom', '1'));
      colorTitleBar();
      addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const step = e.key === '+' || e.key === '=' ? 1 : e.key === '-' || e.key === '_' ? -1 : e.key === '0' ? 0 : null;
        if (step === null) return;
        e.preventDefault();
        setZoom(step ? ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + step))] : 1);
        pref.set('zoom', String(zoom));
        setStatus('Zoom ' + Math.round(zoom * 100) + ' %');
        updateBubble();
      });
    }
    addEventListener('resize', updateBubble);
    addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    renderState();
    if (EMBEDDED) HOST.reload = reloadFromHost;
    if (EMBEDDED) {
      loadFolder().then(() => { if (HOST.file) return openFile(HOST.file); }).catch((e) => setStatus(e.message, 'bad'));
      return;
    }
    $('open-folder').onclick = () => {
      if (!DESKTOP && !WS.base) { setStatus('This tab shows ' + WS.root + '. To open another folder, stop the app and start it again with that folder as its first argument.'); return; }
      if (confirmDiscard()) showWelcome().catch((e) => setStatus(e.message, 'bad'));
    };
    $('w-open').onclick = () => openFolder({});
    $('w-clone').onclick = () => { const r = $('w-clone-row'); r.hidden = !r.hidden; if (!r.hidden) $('w-clone-url').focus(); };
    $('w-clone-go').onclick = cloneToFolder;
    $('w-clone-url').addEventListener('keydown', (e) => { if (e.key === 'Enter') cloneToFolder(); });
    $('w-back').onclick = hideWelcome;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('welcome').hidden && !$('w-back').hidden && !W.busy) hideWelcome(); });
    start().catch((e) => setStatus(e.message, 'bad'));
  }
  // Something is open already, or the project opened last in this folder opens (browser mode); else the start screen.
  async function start() {
    let ws = null;
    try { ws = await api('/api/workspace'); } catch (e) { /* the hosted preview has no folder */ }
    if (!ws || ws.root) return loadFolder();
    const last = !DESKTOP && pref.get('project:' + ws.base, '');
    if (last && ws.projects.some((p) => p.id === last)) {
      await api('/api/open', { project: last });
      return loadFolder();
    }
    return showWelcome(new URLSearchParams(location.search).get('msg') || '');
  }
  init();
})();
