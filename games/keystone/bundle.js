'use strict';
// Keystone release bundler: inline core.js + render.js + the game bootstrap into a single
// dist/index.html (runs from file://, zero dependencies). Byte-reproducible.
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const index = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const core = fs.readFileSync(path.join(dir, 'core.js'), 'utf8');
const render = fs.readFileSync(path.join(dir, 'render.js'), 'utf8');
let out = index
  .replace('<script src="core.js"></script>', '<script>\n' + core + '\n</script>')
  .replace('<script src="render.js"></script>', '<script>\n' + render + '\n</script>');
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist', 'index.html'), out);
console.log('bundled -> dist/index.html (' + out.length + ' bytes)');
