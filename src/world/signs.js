// Carteles con nombres reales sobre las fachadas (puntos de referencia): hospitales, sanatorios y clínicas (POIs de OSM)
// y comercios/instituciones puntuales (NAMED_PLACES). El cartel va sobre el lado del edificio más cercano al punto,
// mirando a la calle; de noche se ilumina.
import * as THREE from 'three';
import { SIDEWALK_Y } from './ground.js';

const pip = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, zi] = r[i], [xj, zj] = r[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const segD = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1]; const L2 = dx * dx + dz * dz || 1e-9; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return [Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz), t]; };
const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// textura del cartel ('|' separa renglones). Estilos: 'salud' (blanco con cruz roja), 'fascia' (banda gris carbón con letras
// blancas), 'verde' (blanco con letras verdes), 'piedra' (piedra oscura con letras de acero), 'azul' (azul con letras plateadas),
// 'relieve' (letras en relieve sobre revoque claro), 'pizza', 'hotel', 'turismo', 'banco', 'generico'
function signTexture(text, style) {
  const lines = text.split('|'); const LH = 96, H = LH * lines.length; const c = document.createElement('canvas'); const x0 = c.getContext('2d'); x0.font = 'bold 60px Arial, sans-serif';
  const tw = Math.ceil(Math.max(...lines.map(l => x0.measureText(l).width))); const icon = style === 'salud' ? 96 : 0; c.width = Math.min(2048, tw + icon + 60); c.height = H;
  const x = c.getContext('2d');
  const S = { salud: ['#f7f7f5', '#20262c'], fascia: ['#2a2d31', '#f4f4f2'], verde: ['#f6f7f5', '#1f8a3c'], piedra: ['#55524d', '#e3e5e6'], azul: ['#123f8c', '#dfe3e8'], relieve: ['#eeebe3', '#6f6a61'],
    cafe: ['#1f3f6e', '#f6f1e3'], pizza: ['#b3261e', '#fff4d6'], hotel: ['#1d1d1f', '#e8c46a'], turismo: ['#0f6ea8', '#ffffff'], banco: ['#26324a', '#f2f2ee'], generico: ['#2b2b2e', '#ffffff'] }[style] || ['#2b2b2e', '#fff'];
  x.fillStyle = S[0]; x.fillRect(0, 0, c.width, H);
  if (style === 'piedra') { for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.06)`; x.fillRect(Math.random() * c.width, Math.random() * H, 6 + Math.random() * 30, 4 + Math.random() * 12); } }
  if (style !== 'relieve') { x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 4; x.strokeRect(2, 2, c.width - 4, H - 4); }
  if (style === 'salud') { x.fillStyle = '#d0202a'; x.fillRect(30, 18, 36, 60); x.fillRect(18, 30, 60, 36); }
  x.font = 'bold 60px Arial, sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
  lines.forEach((l, i) => {
    const cx = icon + (c.width - icon) / 2, cy = LH * i + LH / 2 + 3;
    if (style === 'relieve') { x.fillStyle = 'rgba(0,0,0,0.28)'; x.fillText(l, cx + 3, cy + 3); x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillText(l, cx - 1, cy - 1); }
    if (style === 'piedra') { x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillText(l, cx + 2, cy + 2); }
    x.fillStyle = S[1]; x.fillText(l, cx, cy);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, aspect: c.width / H };
}

export function buildNamedSigns(map, places = [], health = []) {
  const group = new THREE.Group(); group.name = 'carteles';
  const mats = [];
  // grilla de edificios por todas las celdas que cubre su caja (los predios grandes, como un hospital de manzana entera, también)
  const grid = new Map(), G = 40;
  map.buildings.forEach((b, i) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of b.rings[0]) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    for (let gx = Math.floor(x0 / G); gx <= Math.floor(x1 / G); gx++) for (let gz = Math.floor(z0 / G); gz <= Math.floor(z1 / G); gz++) { const k = gx + ',' + gz; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } });
  const near = (x, z) => { const out = new Set(); const gx = Math.floor(x / G), gz = Math.floor(z / G); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const k of grid.get((gx + i) + ',' + (gz + j)) || []) out.add(k); return [...out]; };
  // calles: grilla de segmentos para saber qué lados del edificio dan a una calle (el cartel va sobre la calle, no al patio)
  const RG = 50, rgrid = new Map();
  for (const e of map.edges || []) for (let k = 0; k + 1 < e.pts.length; k++) {
    const a = e.pts[k], c = e.pts[k + 1]; const x0 = Math.floor(Math.min(a[0], c[0]) / RG), x1 = Math.floor(Math.max(a[0], c[0]) / RG), z0 = Math.floor(Math.min(a[1], c[1]) / RG), z1 = Math.floor(Math.max(a[1], c[1]) / RG);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const key = gx + ',' + gz; let l = rgrid.get(key); if (!l) rgrid.set(key, l = []); l.push([a, c, e.width || 7]); }
  }
  const roadGap = (x, z) => { let best = 1e9; const gx = Math.floor(x / RG), gz = Math.floor(z / RG); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, c, w] of rgrid.get((gx + i) + ',' + (gz + j)) || []) { const d = segD(x, z, a, c)[0] - w / 2; if (d < best) best = d; } return best; };
  const list = [];
  for (const p of map.pois) {
    if (p.kind !== 'salud' || !/Hospital|Sanatorio|Cl.nica|Instituto|Centro de Salud|Asistencia P|Emergencia|Centro Privado/i.test(p.name)) continue;
    if (health.some(h => h.match.test(p.name))) continue; // reemplazado por la ficha verificada (dirección oficial y cartel real)
    list.push({ name: p.name.replace(/^Hospital Centro De Salud/i, 'Hospital Centro de Salud').toUpperCase(), x: p.x, z: p.z, style: 'salud', big: /^Hospital/i.test(p.name) });
  }
  for (const h of health) list.push(h);
  for (const p of places) list.push(p);
  for (const s of list) {
    // edificio que contiene el punto o el más cercano (hasta 30 m) y su lado más cercano al punto
    let best = null, bd = s.big ? 70 : 30;
    const cands = near(s.x, s.z);
    const blocked = (x, z, self) => cands.some(j => j !== self && pip(x, z, map.buildings[j].rings[0]));
    for (const i of cands) { const b = map.buildings[i]; if (b.lm && !s.onLandmark) continue; const r = b.rings[0]; const inside = pip(s.x, s.z, r); const sg0 = area(r) >= 0 ? 1 : -1;
      for (let k = 0; k < r.length; k++) {
        if (b.party && b.party[k] === '1') continue; // medianera: no
        const a = r[k], c = r[(k + 1) % r.length]; const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 3) continue;
        const nx = (c[1] - a[1]) / L * sg0, nz = -(c[0] - a[0]) / L * sg0; const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
        if (blocked(mx + nx * 4, mz + nz * 4, i) || pip(mx + nx * 4, mz + nz * 4, r)) continue; // tiene que dar al espacio abierto (calle/vereda)
        const [d, t] = segD(s.x, s.z, a, c); let dd = inside ? d * 0.5 : d;
        if (roadGap(mx + nx * 1.5, mz + nz * 1.5) > 9) dd += 28; // lado que no da a la calle (patio, pasillo, playón): sólo si no hay otro
        if (s.face && nx * s.face[0] + nz * s.face[1] < 0.6) dd += 20; // frente indicado (p.ej. el que mira a la plaza)
        if (dd < bd) { bd = dd; best = { b, a, c, L, t, area: area(r) }; }
      } }
    if (!best) continue;
    const { b, a, c, L } = best; const sgn = best.area >= 0 ? 1 : -1; const nx = (c[1] - a[1]) / L * sgn, nz = -(c[0] - a[0]) / L * sgn; // normal exterior
    const { tex, aspect } = signTexture(s.name, s.style);
    const nl = s.name.split('|').length; const h = s.h || (s.big || s.top ? 1.6 : 1.0) * (nl > 1 ? 1.5 : 1); let w = h * aspect; const maxW = L * 0.92; let hh = h; if (w > maxW) { hh = h * maxW / w; w = maxW; }
    const tt = Math.max(w / 2 / L, Math.min(1 - w / 2 / L, best.t)); const mx = a[0] + (c[0] - a[0]) * tt + nx * 0.14, mz = a[1] + (c[1] - a[1]) * tt + nz * 0.14;
    const y = SIDEWALK_Y + (s.top && b.h > 7 ? b.h - hh - 0.5 : b.h > 7 ? (s.big ? Math.min(b.h - hh - 0.6, 7.5) : 3.6) : Math.max(2.6, b.h - hh - 0.3));
    const m = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05, roughness: 0.5 }); mats.push(m);
    const g = new THREE.PlaneGeometry(w, hh); const mesh = new THREE.Mesh(g, m); mesh.position.set(mx, y + hh / 2, mz); mesh.rotation.y = Math.atan2(nx, nz); group.add(mesh);
    // caja del cartel
    const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, hh + 0.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.6 })); box.position.set(mx - nx * 0.07, y + hh / 2, mz - nz * 0.07); box.rotation.y = mesh.rotation.y; group.add(box);
  }
  return { group, setNight(n) { for (const m of mats) m.emissiveIntensity = n > 0.3 ? 0.9 : 0.05; } };
}
