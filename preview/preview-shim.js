// Preview only: replaces the local server with sample files and the platform's Ask Claude.
(() => {
  const FILES = {
    'README.md': `---
title: Team handbook
owner: data team
---
# Team handbook

Welcome to the **data team** handbook. This page is *sample content* for the preview, so feel free to select a sentence and ask Claude to make it shorter.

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

This file has HTML and a comment, so it opens in Markdown mode.
`,
  };
  const BR = { current: 'main', local: ['main', 'docs/handbook-cleanup'], remote_only: ['feature/new-faq'] };
  window.confirm = () => true; // dialogs are blocked in this frame

  const { buildPrompt, splitReply } = window.MDEPrompt;

  window.MDE_HOST = { api: async (url, body) => {
    const u = new URL(url, 'http://x');
    const name = u.pathname.split('/').pop();
    if (name === 'repos') return [{ name: 'demo-docs (sample)', branch: BR.current }];
    if (name === 'branches') return { current: BR.current, local: BR.local, remote_only: BR.remote_only };
    if (name === 'checkout') {
      const b = body.branch;
      if (!BR.local.includes(b) && !BR.remote_only.includes(b)) throw new Error('Unknown branch');
      if (BR.remote_only.includes(b)) { BR.remote_only = BR.remote_only.filter((x) => x !== b); BR.local.push(b); }
      BR.current = b;
      return { branch: b };
    }
    if (name === 'clone') throw new Error('Preview only: cloning works in the local version.');
    if (name === 'files') return { files: Object.keys(FILES).sort(), branch: BR.current };
    if (name === 'file') {
      const c = FILES[u.searchParams.get('path')];
      if (c === undefined) throw new Error('Unknown sample file');
      return { content: c, branch: BR.current };
    }
    if (name === 'settings') return { preview: true };
    if (name === 'save') throw new Error('Preview only: saving to GitHub works in the local version.');
    if (name === 'ask') {
      const msgs = Array.isArray(body.messages) ? body.messages : [];
      if (!msgs.length || msgs[msgs.length - 1].role !== 'user' || !msgs[msgs.length - 1].text.trim()) throw new Error('Write a message first');
      const sample = window.claude && await window.claude.use('sample');
      if (!sample) throw new Error('Ask Claude is not available in this view.');
      const r = await sample(buildPrompt(body.path, msgs, body.selection || '', body.document || ''), { cache: false });
      const out = splitReply(r.text || '');
      if (!out.text) throw new Error('Claude returned an empty answer');
      return out;
    }
    throw new Error('Not available in the preview');
  } };
})();
