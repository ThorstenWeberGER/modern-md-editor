// Preview only: replaces the local server with sample files and the platform's Claude.
(() => {
  const FILES = {
    'README.md': `---
title: Team handbook
owner: data team
---
# Team handbook

Welcome to the **data team** handbook. This page is *sample content* for the preview, so feel free to select a sentence and ask AI to make it shorter.

## How we work

- Every change goes through a pull request
- Dashboards are reviewed once a month
- Questions go to the team channel first

| Area | Owner | Review |
| --- | --- | --- |
| Ingestion | Alex | Weekly |
| Models | Sam | Monthly |

## Checklist

- [x] Read the handbook
- [ ] Join the team channel
`,
    'docs/style-guide.md': `# Style guide

Write short sentences. Use plain words. Explain a technical term the first time it appears, and leave it out if the reader does not need it to follow the point.

> A good document answers the question in the first line.

1. State the answer
2. Give the reason
3. Add detail only if the reader needs it

\`\`\`sql
select order_id, amount from orders where amount > 0;
\`\`\`
`,
    'docs/notes.md': `# Meeting notes

<!-- internal: do not publish -->

<div align="center">Sample file with HTML</div>

This file has HTML and a comment. Both are saved exactly as written.
`,
  };
  const BR = { current: 'main', local: ['main', 'docs/handbook-cleanup'], remote_only: ['feature/new-faq'] };
  // Source Control without git: saved files count as changed, commits and pushes only move counters.
  const VER = {}; // a version per sample file, raised on every save (the server uses a SHA-256 of the bytes)
  const ver = (p) => 'v' + (VER[p] || 0);
  const SC = { changed: new Set(), ahead: 0, published: new Set(['main', 'docs/handbook-cleanup', 'feature/new-faq']) };
  const status = () => ({ branch: BR.current, upstream: SC.published.has(BR.current) ? 'origin/' + BR.current : null,
    ahead: SC.ahead, behind: 0, problem: null, changes: [...SC.changed].sort().map((path) => ({ path, state: 'M' })) });
  window.confirm = () => true; // dialogs are blocked in this frame

  const { buildPrompt, splitReply } = window.MDEPrompt;

  window.MDE_HOST = { api: async (url, body) => {
    const u = new URL(url, 'http://x');
    const name = u.pathname.split('/').pop();
    if (name === 'repos') return [{ name: 'demo-docs (sample)', branch: BR.current }];
    if (name === 'workspace') return { root: 'demo-docs', name: 'demo-docs (sample)', base: null, projects: [], recent: [], canOpen: false };
    if (name === 'branches') return { current: BR.current, local: BR.local, remote_only: BR.remote_only };
    if (name === 'checkout') {
      const b = body.branch;
      if (!BR.local.includes(b) && !BR.remote_only.includes(b)) throw new Error('Unknown branch');
      if (SC.changed.size) throw new Error('This repo has uncommitted changes. Commit them in Source Control first; switching branches would carry or overwrite them.');
      if (BR.remote_only.includes(b)) { BR.remote_only = BR.remote_only.filter((x) => x !== b); BR.local.push(b); }
      BR.current = b; SC.ahead = 0;
      return { branch: b };
    }
    if (name === 'clone') throw new Error('Preview only: cloning works in the local version.');
    if (name === 'files') return { files: Object.keys(FILES).sort(), branch: BR.current };
    if (name === 'file') {
      const c = FILES[u.searchParams.get('path')];
      if (c === undefined) throw new Error('Unknown sample file');
      return { content: c, branch: BR.current, version: ver(u.searchParams.get('path')) };
    }
    if (name === 'images') return { files: [] };
    if (name === 'settings') return { preview: true };
    if (name === 'save') {
      const path = body.path;
      if (FILES[path] === undefined) throw new Error('Unknown sample file');
      if (body.version !== ver(path)) throw new Error('The file was changed since you opened it. Reopen it.');
      const text = body.content.endsWith('\n') ? body.content : body.content + '\n';
      if (text === FILES[path]) return { saved: false, message: 'No changes to save', local: false, version: ver(path) };
      FILES[path] = text; SC.changed.add(path); VER[path] = (VER[path] || 0) + 1; // kept in this tab only
      return { saved: true, local: false, version: ver(path) };
    }
    if (name === 'status') return status();
    if (name === 'new-branch') {
      const nb = body.name;
      if (/\s/.test(nb)) throw new Error('Not a valid branch name. Use letters, digits, - and /, no spaces.');
      if (BR.local.includes(nb) || BR.remote_only.includes(nb)) throw new Error(`Branch '${nb}' already exists (here or on GitHub). Pick it in the list, or use a new name.`);
      BR.local.push(nb); BR.current = nb; SC.ahead = 0;
      return { branch: nb };
    }
    if (name === 'commit') {
      const paths = (body.paths || []).filter((p) => SC.changed.has(p));
      if (!paths.length) throw new Error('Pick at least one file to commit');
      paths.forEach((p) => SC.changed.delete(p)); SC.ahead++;
      return { committed: true, sha: 'preview', branch: BR.current, count: paths.length, status: status() };
    }
    if (name === 'sync') { // preview: nothing leaves this tab
      SC.published.add(BR.current); SC.ahead = 0;
      return { branch: BR.current, pulled: 0, pushed: true, status: status() };
    }
    if (name === 'ask') {
      const msgs = Array.isArray(body.messages) ? body.messages : [];
      if (!msgs.length || msgs[msgs.length - 1].role !== 'user' || !msgs[msgs.length - 1].text.trim()) throw new Error('Write a message first');
      const sample = window.claude && await window.claude.use('sample');
      if (!sample) throw new Error('Ask AI is not available in this view.');
      const r = await sample(buildPrompt(body.path, msgs, body.selection || '', body.document || ''), { cache: false });
      const out = splitReply(r.text || '');
      if (!out.text) throw new Error('The assistant returned an empty answer');
      return out;
    }
    throw new Error('Not available in the preview');
  } };
})();
