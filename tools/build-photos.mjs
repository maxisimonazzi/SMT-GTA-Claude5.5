// Empaqueta las fachadas fotográficas rectificadas (tools/raw/photofacades) en dist/photo-data.js como data URLs,
// para que el juego las pueda usar como texturas WebGL también al abrirlo con doble clic (file://).
// Uso: node tools/build-photos.mjs   (requiere Python con Pillow para redimensionar)
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DIR = path.join(HERE, 'raw', 'photofacades');
const TMP = path.join(DIR, '_game'); fs.mkdirSync(TMP, { recursive: true });
const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
// redimensiona con Pillow (ancho máximo) y devuelve el archivo resultante
const py = `
import sys
from PIL import Image
src, dst, maxw, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src)
if im.width > maxw: im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
if im.mode in ('RGBA', 'LA', 'P'): im.convert('RGBA').save(dst, 'WEBP', quality=q, method=6)
else: im.convert('RGB').save(dst, 'WEBP', quality=q, method=6)
print(im.width, im.height)
`;
const pyFile = path.join(TMP, 'resize.py'); fs.writeFileSync(pyFile, py);
const resize = (file, maxw, q = 84) => {
  const src = path.join(DIR, file), dst = path.join(TMP, file.replace(/\.(jpg|jpeg|png)$/i, '.webp'));
  const out = execFileSync('python', [pyFile, src, dst, String(maxw), String(q)]).toString().trim().split(/\s+/).map(Number);
  const mime = 'image/webp';
  return { url: `data:${mime};base64,` + fs.readFileSync(dst).toString('base64'), w: out[0], h: out[1] };
};
const out = {}, credits = [];
for (const [id, e] of Object.entries(man)) {
  if (!e || !e.front || !fs.existsSync(path.join(DIR, e.front))) continue;
  if (e.quality === 'poor' && !e.forceUse) continue;
  const f = resize(e.front, 1536, 84);
  const rec = { front: f.url, aspect: f.w / f.h };
  if (e.top && fs.existsSync(path.join(DIR, e.top))) { const t = resize(e.top, 1024); rec.top = t.url; rec.topAspect = t.w / t.h; }
  if (e.bay && fs.existsSync(path.join(DIR, e.bay))) { const b = resize(e.bay, 256, 82); rec.bay = b.url; rec.bayAspect = b.w / b.h; }
  // pabellón de esquina (ochava) con su propia foto y remate, p.ej. Hacienda (ex Banco Provincia)
  if (e.cornerFront && fs.existsSync(path.join(DIR, e.cornerFront))) { const c = resize(e.cornerFront, 1024, 84); rec.corner = c.url; rec.cornerAspect = c.w / c.h; if (e.cornerWidthM) rec.cornerWidthM = e.cornerWidthM; }
  if (e.cornerTop && fs.existsSync(path.join(DIR, e.cornerTop))) { const c = resize(e.cornerTop, 1024, 84); rec.cornerTop = c.url; rec.cornerTopAspect = c.w / c.h; }
  if (e.frontWidthM) rec.frontWidthM = e.frontWidthM;
  if (e.source) { rec.credit = e.source; credits.push({ id, ...e.source }); }
  out[id] = rec;
  console.log(id, f.w + '×' + f.h, rec.top ? 'top' : '', rec.bay ? 'bay' : '');
}
const js = '/* Fachadas fotográficas (Wikimedia Commons; autores y licencias en window.TUC_PHOTO_CREDITS y en README.md) */\n' +
  'window.TUC_PHOTOS=' + JSON.stringify(out) + ';\nwindow.TUC_PHOTO_CREDITS=' + JSON.stringify(credits) + ';\n';
fs.writeFileSync(path.join(ROOT, 'dist', 'photo-data.js'), js);
console.log('photo-data.js', (js.length / 1e6).toFixed(2), 'MB,', Object.keys(out).length, 'fachadas');
// créditos en Markdown (para el README)
const NAMES = { casa_gobierno: 'Casa de Gobierno', catedral: 'Catedral', san_francisco: 'Basílica de San Francisco', casa_historica: 'Casa Histórica', teatro_sm: 'Teatro San Martín', la_merced: 'Basílica de La Merced', santo_domingo: 'Santo Domingo', mercedes_sosa: 'Teatro Mercedes Sosa', estacion_mitre: 'Estación Mitre', ex_legislatura: 'ex Legislatura', mercado_norte: 'Mercado del Norte', correo: 'Palacio de Correos', tribunales: 'Palacio de Tribunales', colegio_nacional: 'Colegio Nacional', casa_padilla: 'Casa Padilla', timoteo_navarro: 'Museo Timoteo Navarro', jockey_club: 'Jockey Club', federacion_economica: 'Federación Económica', hotel_plaza: 'ex Hotel Plaza', caja_popular: 'Caja Popular de Ahorros', ex_banco_provincia: 'ex Banco Provincia', hacienda: 'Secretaría de Hacienda (ex Banco Provincia)', ente_turismo: 'Casa Nougués (Ente Tucumán Turismo)' };
const md = credits.map(c => `- ${NAMES[c.id] || c.id}: [${(c.title || '').replace(/^File:/, '')}](${c.url}) — ${c.author || 'autor sin dato'} — ${c.licenseUrl ? `[${c.license}](${c.licenseUrl})` : c.license}`).join(String.fromCharCode(10));
fs.writeFileSync(path.join(DIR, 'CREDITS.md'), md + String.fromCharCode(10));
