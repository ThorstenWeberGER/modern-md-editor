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
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
})();
