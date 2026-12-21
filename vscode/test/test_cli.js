// Checks that the plugin starts the claude CLI correctly on this system (Windows needs claude.cmd through a shell).
// A fake claude prints its arguments and the prompt it got. Run: node vscode/test/test_cli.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mde fake cli '));
const rules = path.join(dir, 'my rules', 'CLAUDE.md');
fs.mkdirSync(path.dirname(rules)); fs.writeFileSync(rules, 'Be brief.\n');
const js = path.join(dir, 'fake-claude.js');
fs.writeFileSync(js, "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write('ARGS '+JSON.stringify(process.argv.slice(2))+'\\nPROMPT '+s));\n");
if (process.platform === 'win32') {
  fs.writeFileSync(path.join(dir, 'claude.cmd'), '@echo off\r\nnode "%~dp0fake-claude.js" %*\r\n');
} else {
  fs.writeFileSync(path.join(dir, 'claude'), '#!/bin/sh\nexec node "$(dirname "$0")/fake-claude.js" "$@"\n', { mode: 0o755 });
}
process.env.PATH = dir + path.delimiter + process.env.PATH;
const B = require('../backends.js');
(async () => {
  const r = await B.callCli('Hello "quoted" prompt\nsecond line', rules);
  const ok = r.text && r.text.includes('PROMPT Hello "quoted" prompt\nsecond line')
    && r.text.includes(JSON.stringify(['-p', '--setting-sources', 'project,local', '--append-system-prompt-file', rules]));
  console.log(ok ? 'PASS claude CLI started with the right arguments and prompt on ' + process.platform : 'FAIL ' + JSON.stringify(r));
  // Installed after VS Code started: not on VS Code's PATH, but in ~/.local/bin. Still found.
  const home = path.join(dir, 'home');
  const bin = path.join(home, '.local', 'bin');
  fs.mkdirSync(bin, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^claude/.test(f) || f === 'fake-claude.js') fs.copyFileSync(path.join(dir, f), path.join(bin, f));
  if (process.platform !== 'win32') fs.chmodSync(path.join(bin, 'claude'), 0o755);
  const saved = { PATH: process.env.PATH, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.PATH = process.env.PATH.split(path.delimiter).filter((d) => d !== dir && !fs.existsSync(path.join(d, 'claude')) && !fs.existsSync(path.join(d, 'claude.cmd')) && !fs.existsSync(path.join(d, 'claude.exe'))).join(path.delimiter);
  process.env.HOME = home; process.env.USERPROFILE = home;
  const found = B.findCli();
  const ok2 = found && path.dirname(found) === bin;
  const missing = (fs.rmSync(bin, { recursive: true, force: true }), await B.callCli('x', null));
  const ok3 = /not found on PATH or in .*\.local/.test(missing.error || '');
  Object.assign(process.env, saved);
  console.log(ok2 ? 'PASS claude CLI found in ~/.local/bin without PATH' : 'FAIL not found in ~/.local/bin: ' + found);
  console.log(ok3 ? 'PASS missing CLI says where it looked' : 'FAIL ' + JSON.stringify(missing));
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ok && ok2 && ok3 ? 0 : 1);
})();
