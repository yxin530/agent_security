const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else if (entry.isFile()) fs.copyFileSync(srcPath, destPath);
  }
}

fs.rmSync(path.join(DIST, 'rules'), { recursive: true, force: true });
fs.rmSync(path.join(DIST, 'schemas'), { recursive: true, force: true });
copyDir(path.join(ROOT, 'rules'), path.join(DIST, 'rules'));
copyDir(path.join(ROOT, 'schemas'), path.join(DIST, 'schemas'));
copyDir(path.join(ROOT, 'docs', 'owasp'), path.join(DIST, 'docs', 'owasp'));
copyDir(path.join(ROOT, 'docs', 'frameworks'), path.join(DIST, 'docs', 'frameworks'));
copyDir(path.join(ROOT, 'docs', 'agent-threats'), path.join(DIST, 'docs', 'agent-threats'));
