// AI backends for the VS Code plugin: Claude CLI, Anthropic API, OpenRouter.
// Mirrors run_backend() and its helpers in md_editor.py. No VS Code imports, so tests can run it in plain Node.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BACKENDS = ['auto', 'cli', 'anthropic', 'openrouter'];
const PROVIDERS = {
  anthropic: { label: 'Anthropic API', env: 'ANTHROPIC_API_KEY', model: process.env.MDE_MODEL || 'claude-sonnet-5-5' },
  openrouter: { label: 'OpenRouter', env: 'OPENROUTER_API_KEY', model: 'anthropic/claude-sonnet-5.5' },
};
const MODEL_RE = /^[A-Za-z0-9._:/@-]{1,100}$/;
const KEY_RE = /^[A-Za-z0-9._~+\/=:-]{8,400}$/; // the characters API keys use
const CLI_ARGS = ['-p', '--setting-sources', 'project,local']; // never the user's hooks, MCP servers or permissions
const MAX_RULES = 20000;
const TIMEOUT_MS = 240000;

class BackendError extends Error {}

function personalRulesFile() {
  const base = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const f = path.join(base, 'CLAUDE.md');
  try { return fs.statSync(f).isFile() ? f : null; } catch (e) { return null; }
}

// Folders the claude installers use. VS Code keeps the PATH it started with, so a CLI installed later is only found here.
function cliDirs() {
  const home = os.homedir();
  const dirs = [path.join(home, '.local', 'bin'), path.join(home, '.claude', 'local')];
  if (process.platform === 'win32') { if (process.env.APPDATA) dirs.push(path.join(process.env.APPDATA, 'npm')); }
  else dirs.push(path.join(home, '.npm-global', 'bin'), '/opt/homebrew/bin', '/usr/local/bin');
  return dirs;
}

function findCli() {
  const names = process.platform === 'win32' ? ['claude.cmd', 'claude.exe', 'claude'] : ['claude'];
  const onPath = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of [...onPath, ...cliDirs()]) {
    for (const n of names) {
      const f = path.join(dir, n);
      try { if (fs.statSync(f).isFile()) return f; } catch (e) { /* not here */ }
    }
  }
  return null;
}

// Runs `claude -p` in an empty temp folder, prompt on stdin. Resolves {text} or {error}.
function callCli(prompt, rulesFile) {
  const exe = findCli();
  if (!exe) return Promise.resolve({ error: 'claude CLI not found on PATH or in ' + cliDirs().join(', ') });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mde-ask-')); // Claude cannot see the repo
  const args = [...CLI_ARGS, ...(rulesFile ? ['--append-system-prompt-file', rulesFile] : [])];
  // Windows cannot start a .cmd file without a shell; the arguments are fixed, the path is quoted.
  const shell = process.platform === 'win32' && /\.cmd$/i.test(exe);
  const argv = shell ? args.map((a) => (/[\s"]/.test(a) ? '"' + a.replace(/"/g, '') + '"' : a)) : args;
  return new Promise((resolve) => {
    let out = '', err = '', done = false;
    const finish = (r) => {
      if (done) return; done = true;
      try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* Windows lock: keep the answer */ }
      resolve(r);
    };
    let child;
    try {
      child = spawn(shell ? '"' + exe + '"' : exe, argv, { cwd: tmp, shell, windowsHide: true });
    } catch (e) { finish({ error: 'claude CLI could not start: ' + e.message }); return; }
    const timer = setTimeout(() => { child.kill(); finish({ error: 'claude CLI timed out' }); }, TIMEOUT_MS);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); finish({ error: 'claude CLI could not start: ' + e.message }); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && out.trim()) finish({ text: out });
      else finish({ error: (err || out).trim().slice(0, 400) || 'claude CLI returned nothing' });
    });
    child.stdin.on('error', () => { /* the process ended early: reported by close */ });
    child.stdin.end(prompt, 'utf8');
  });
}

async function postJson(url, body, headers, label) {
  let r;
  try {
    r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new BackendError(label + ' not reachable: ' + e.message);
  }
  const text = await r.text();
  if (!r.ok) throw new BackendError(label + ' error ' + r.status + ': ' + text.slice(0, 300));
  try { return JSON.parse(text); } catch (e) { throw new BackendError(label + ' returned no JSON'); }
}

async function callAnthropic(prompt, key, rules, model) {
  const base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const j = await postJson(base + '/v1/messages', {
    model: model || PROVIDERS.anthropic.model, max_tokens: 8192,
    messages: [{ role: 'user', content: prompt }], ...(rules ? { system: rules } : {}),
  }, { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, 'Anthropic API');
  return (j.content || []).filter((b) => b.type === 'text').map((b) => b.text || '').join('');
}

async function callOpenRouter(prompt, key, rules, model) {
  const base = (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const messages = [...(rules ? [{ role: 'system', content: rules }] : []), { role: 'user', content: prompt }];
  const j = await postJson(base + '/chat/completions', { model: model || PROVIDERS.openrouter.model, max_tokens: 8192, messages },
    { authorization: 'Bearer ' + key, 'x-title': 'Modern MD Editor' }, 'OpenRouter');
  const c = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (typeof c !== 'string') throw new BackendError('OpenRouter returned no answer: ' + JSON.stringify(j).slice(0, 300));
  return c;
}

// cfg: { backend, anthropic: {key, model}, openrouter: {key, model} } with keys already resolved.
async function runBackend(cfg, prompt, rulesFile, only) {
  const chosen = only || cfg.backend;
  const order = chosen === 'auto' ? ['cli', 'anthropic', 'openrouter'] : [chosen];
  let rules = null;
  if (rulesFile) { try { rules = fs.readFileSync(rulesFile, 'utf8').slice(0, MAX_RULES); } catch (e) { rules = null; } }
  const missing = [];
  for (const name of order) {
    if (name === 'cli') {
      const r = await callCli(prompt, rulesFile);
      if (r.text !== undefined) return r.text;
      if (chosen === 'cli') throw new BackendError('Claude CLI: ' + r.error);
      missing.push('Claude CLI: ' + r.error);
      continue;
    }
    const key = cfg[name].key;
    if (!key) {
      if (chosen === name) throw new BackendError(PROVIDERS[name].label + ': no API key. Add one in Settings.');
      missing.push(PROVIDERS[name].label + ': no API key');
      continue;
    }
    const call = name === 'anthropic' ? callAnthropic : callOpenRouter;
    return call(prompt, key, rules, cfg[name].model || PROVIDERS[name].model);
  }
  throw new BackendError('No AI backend is set up. Open Settings to check the Claude CLI or add an API key. (' + missing.join('; ') + ')');
}

module.exports = { BACKENDS, PROVIDERS, MODEL_RE, KEY_RE, BackendError, personalRulesFile, cliDirs, findCli, callCli, runBackend };
