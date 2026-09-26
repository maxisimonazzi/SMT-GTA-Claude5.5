// Empaqueta los módulos fotográficos de fachada (tools/raw/facademods: s{estilo}_{fila}.png + mods.json) en
// dist/facade-data.js como data URLs WebP, para que el atlas de fachadas los use también al abrir el juego con doble clic (file://).
// Uso: node tools/build-facades.mjs   (requiere Python con Pillow)
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIR = path.join(HERE, 'raw', 'facademods');
const OUT = path.join(ROOT, 'dist', 'facade-data.js');
const CELL = 320; // = S en src/render/facades.js
const mods = fs.existsSync(path.join(DIR, 'mods.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'mods.json'), 'utf8')) : {};
const TMP = path.join(DIR, '_game'); fs.mkdirSync(TMP, { recursive: true });
const py = `
import sys
from PIL import Image
src, dst, n, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src).convert('RGB').resize((n, n), Image.LANCZOS)
im.save(dst, 'WEBP', quality=q, method=6)
`;
const pyFile = path.join(TMP, 'cell.py'); fs.writeFileSync(pyFile, py);
const out = {}, credits = [];
for (const [id, m] of Object.entries(mods)) {
  if (!/^s[0-7]_[0-3]$/.test(id) || !m || m.skip) continue;
  const src = path.join(DIR, id + '.png'); if (!fs.existsSync(src)) continue;
  const dst = path.join(TMP, id + '.webp');
  execFileSync('python', [pyFile, src, dst, String(CELL), '88']);
  const rec = { img: 'data:image/webp;base64,' + fs.readFileSync(dst).toString('base64'), glass: m.glass || [], frame: m.frame || [], wall: m.wall || 'plaster' };
  if (m.sign) rec.sign = m.sign;
  out[id] = rec;
  if (m.source) credits.push({ id, ...m.source });
  console.log(id, (rec.img.length / 1024).toFixed(0) + ' KB', m.wall || '');
}
const js = '/* Módulos de fachada fotográficos (autores y licencias en window.TUC_FACADE_CREDITS y en README.md) */\n' +
  'window.TUC_FACADE_MODS=' + JSON.stringify(out) + ';\nwindow.TUC_FACADE_CREDITS=' + JSON.stringify(credits) + ';\n';
fs.writeFileSync(OUT, js);
console.log('facade-data.js', (js.length / 1e6).toFixed(2), 'MB,', Object.keys(out).length, 'módulos');
