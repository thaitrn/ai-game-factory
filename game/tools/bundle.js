'use strict';
// bundle.js — single-file release build: inline all scripts into dist/index.html (runs from file://).
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ORDER = ['01_util.js', '02_config.js', '03_economy.js', '04_waves.js', '05_entities.js',
  '06_game.js', '07_invariants.js', '10_input.js', '11_audio.js', '12_save.js',
  '13_renderer.js', '14_hud.js', '15_main.js'];

function build() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  let out = html;
  for (const f of ORDER) {
    const code = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const tag = '<script src="src/' + f + '"></script>';
    if (out.indexOf(tag) < 0) throw new Error('index.html missing script tag for ' + f);
    out = out.replace(tag, '<script>\n' + code + '\n</script>');
  }
  if (/<script src=/.test(out)) throw new Error('unresolved script tags remain');
  const distDir = path.join(ROOT, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const dest = path.join(distDir, 'index.html');
  fs.writeFileSync(dest, out);
  console.log('bundled ' + ORDER.length + ' modules -> ' + dest + ' (' + Math.round(out.length / 1024) + ' KB)');
}

build();
