// Copies the shared app files into media/ for the plugin and writes the colour themes to themes/. Run: node build.js (npm run build does it too).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const MEDIA = path.join(__dirname, 'media');
fs.rmSync(MEDIA, { recursive: true, force: true });
fs.mkdirSync(path.join(MEDIA, 'fonts'), { recursive: true });
for (const f of ['editor.js', 'mermaid.js', 'mermaid-LICENSE.txt', 'app.js', 'index.html']) fs.copyFileSync(path.join(ROOT, 'static', f), path.join(MEDIA, f));
fs.copyFileSync(path.join(ROOT, 'static', 'app.css'), path.join(MEDIA, 'app.css'));
for (const f of fs.readdirSync(path.join(ROOT, 'static', 'fonts'))) fs.copyFileSync(path.join(ROOT, 'static', 'fonts', f), path.join(MEDIA, 'fonts', f));
fs.copyFileSync(path.join(ROOT, 'shared', 'prompt.js'), path.join(MEDIA, 'prompt.js'));
fs.copyFileSync(path.join(__dirname, 'webview-shim.js'), path.join(MEDIA, 'webview-shim.js'));
fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(__dirname, 'LICENSE'));
require('./themes').writeThemes(ROOT, __dirname);
console.log('Built', MEDIA, 'and themes/');
