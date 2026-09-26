// Kit de arquitectura para los edificios emblemáticos: fachadas pintadas por código con relieve
// (mapa de alturas → normal map), y piezas clásicas 3D (columnas, cúpulas, balaustradas, frontones, pináculos).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ringArea } from '../core/util.js';

// ------------------------------------------------------------------ pintor de fachadas
// Coordenadas en metros: x hacia la derecha, y desde el suelo hacia arriba. Cada primitiva pinta color y altura.
export class Painter {
  constructor(wM, hM, ppm = 22) {
    this.wM = wM; this.hM = hM; this.ppm = Math.min(ppm, 4096 / wM, 2048 / hM);
    const W = Math.max(8, Math.round(wM * this.ppm)), H = Math.max(8, Math.round(hM * this.ppm));
    this.W = W; this.H = H;
    this.ca = document.createElement('canvas'); this.ca.width = W; this.ca.height = H; this.a = this.ca.getContext('2d');
    this.ch = document.createElement('canvas'); this.ch.width = W; this.ch.height = H; this.h = this.ch.getContext('2d');
    this.h.fillStyle = 'rgb(128,128,128)'; this.h.fillRect(0, 0, W, H);
  }
  px(x) { return x * this.ppm; } py(y) { return this.H - y * this.ppm; }
  hv(v) { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${k},${k},${k})`; }
  rect(x, y, w, h, color, height = null) {
    const X = this.px(x), Y = this.py(y + h), Wp = w * this.ppm, Hp = h * this.ppm;
    if (color) { this.a.fillStyle = color; this.a.fillRect(X, Y, Wp, Hp); }
    if (height != null) { this.h.fillStyle = this.hv(height); this.h.fillRect(X, Y, Wp, Hp); }
  }
  grad(x, y, w, h, stops, height = null) {
    const X = this.px(x), Y = this.py(y + h), Wp = w * this.ppm, Hp = h * this.ppm;
    const g = this.a.createLinearGradient(0, Y, 0, Y + Hp); for (const [t, c] of stops) g.addColorStop(t, c);
    this.a.fillStyle = g; this.a.fillRect(X, Y, Wp, Hp);
    if (height != null) { this.h.fillStyle = this.hv(height); this.h.fillRect(X, Y, Wp, Hp); }
  }
  path(fn, color, height = null) {
    this.a.beginPath(); fn(this.a, this); if (color) { this.a.fillStyle = color; this.a.fill(); }
    if (height != null) { this.h.beginPath(); fn(this.h, this); this.h.fillStyle = this.hv(height); this.h.fill(); }
  }
  arch(x, y, w, h, color, height = null) { // rectángulo con medio punto arriba
    const r = w / 2; this.path((c, P) => { c.moveTo(P.px(x), P.py(y)); c.lineTo(P.px(x), P.py(y + h - r)); c.arc(P.px(x + r), P.py(y + h - r), r * P.ppm, Math.PI, 0); c.lineTo(P.px(x + w), P.py(y)); c.closePath(); }, color, height);
  }
  circle(x, y, r, color, height = null) { this.path((c, P) => c.arc(P.px(x), P.py(y), r * P.ppm, 0, Math.PI * 2), color, height); }
  noise(amount = 10, seed = 1) {
    const img = this.a.getImageData(0, 0, this.W, this.H), d = img.data; let s = seed;
    for (let i = 0; i < d.length; i += 4) { s = (s * 16807) % 2147483647; const n = ((s / 2147483647) - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    this.a.putImageData(img, 0, 0);
  }
  // suciedad y chorreaduras suaves
  weather(strength = 0.18) {
    const g = this.a.createLinearGradient(0, this.H * 0.75, 0, this.H); g.addColorStop(0, 'rgba(60,50,40,0)'); g.addColorStop(1, `rgba(60,50,40,${strength})`);
    this.a.fillStyle = g; this.a.fillRect(0, 0, this.W, this.H);
  }
  // ------ elementos compuestos
  rustic(x, y, w, h, color, course = 0.5, depth = 0.55) {
    this.rect(x, y, w, h, color, depth);
    for (let yy = y + course; yy < y + h - 0.01; yy += course) this.rect(x, yy - 0.03, w, 0.06, 'rgba(0,0,0,0.22)', depth - 0.12);
  }
  cornice(x, y, w, h, color = '#f2eadb', out = 0.85) {
    this.rect(x, y, w, h, color, out);
    this.rect(x, y + h * 0.65, w, h * 0.35, 'rgba(255,255,255,0.25)', out + 0.08);
    this.grad(x, y - 0.35, w, 0.35, [[0, 'rgba(0,0,0,0.22)'], [1, 'rgba(0,0,0,0)']]);
  }
  pilaster(x, y, w, h, color, out = 0.68) {
    this.rect(x, y, w, h, color, out); this.rect(x - 0.08, y, w + 0.16, 0.3, color, out + 0.05); this.rect(x - 0.1, y + h - 0.35, w + 0.2, 0.35, color, out + 0.08);
    this.rect(x + w - 0.08, y, 0.08, h, 'rgba(0,0,0,0.12)');
  }
  glass(x, y, w, h, arched = false, tone = '#2c3b46') {
    const draw = arched ? (c, cc) => this.arch(x, y, w, h, c, cc) : (c, cc) => this.rect(x, y, w, h, c, cc);
    draw(tone, 0.1);
    // reflejo y carpintería
    this.grad(x, y + h * 0.5, w, h * 0.5, [[0, 'rgba(160,190,210,0.0)'], [1, 'rgba(160,190,210,0.28)']]);
    this.rect(x + w / 2 - 0.04, y, 0.08, h - (arched ? w / 2 : 0), 'rgba(230,230,225,0.8)', 0.2);
    if (h > 1.5) this.rect(x, y + h * (arched ? 0.55 : 0.6), w, 0.07, 'rgba(230,230,225,0.8)', 0.2);
  }
  window(x, y, w, h, o = {}) {
    const fr = o.frame || '#f4efe4', fw = o.fw ?? 0.18;
    if (o.arched) this.arch(x - fw, y - fw, w + fw * 2, h + fw * 2, fr, 0.72); else this.rect(x - fw, y - fw, w + fw * 2, h + fw * 2, fr, 0.72);
    this.glass(x, y, w, h, o.arched, o.tone);
    if (o.shutters) { this.rect(x - w * 0.45, y, w * 0.42, h * 0.95, o.shutters, 0.6); this.rect(x + w * 1.03, y, w * 0.42, h * 0.95, o.shutters, 0.6); }
    if (o.bars) for (let k = 1; k < 6; k++) this.rect(x + w * k / 6 - 0.025, y, 0.05, h, '#1d1d1d', 0.5);
    if (o.keystone) this.rect(x + w / 2 - 0.22, y + h + fw - 0.1, 0.44, 0.5, fr, 0.85);
    if (o.sill !== false) this.rect(x - fw - 0.12, y - fw - 0.16, w + fw * 2 + 0.24, 0.16, fr, 0.8);
    if (o.pediment === 'tri') this.path((c, P) => { c.moveTo(P.px(x - fw - 0.25), P.py(y + h + fw + 0.1)); c.lineTo(P.px(x + w / 2), P.py(y + h + fw + 0.95)); c.lineTo(P.px(x + w + fw + 0.25), P.py(y + h + fw + 0.1)); c.closePath(); }, fr, 0.85);
    if (o.pediment === 'seg') this.path((c, P) => { const cx = P.px(x + w / 2), cy = P.py(y + h + fw + 0.1); c.moveTo(P.px(x - fw - 0.25), cy); c.quadraticCurveTo(cx, P.py(y + h + fw + 1.2), P.px(x + w + fw + 0.25), cy); c.closePath(); }, fr, 0.85);
    if (o.cornice) this.rect(x - fw - 0.3, y + h + fw + 0.05, w + fw * 2 + 0.6, 0.22, fr, 0.85);
    if (o.balcony) this.balustrade(x - fw - 0.35, y - fw - 0.1, w + fw * 2 + 0.7, 0.95, o.balcony);
    // sombra interior (profundidad)
    this.rect(x, y + h - (o.arched ? w / 2 : 0) - 0.12, w, 0.12, 'rgba(0,0,0,0.25)');
  }
  balustrade(x, y, w, h, color = '#efe7d6') {
    this.rect(x, y + h - 0.16, w, 0.16, color, 0.82); this.rect(x, y, w, 0.14, color, 0.8);
    for (let xx = x + 0.12; xx < x + w - 0.1; xx += 0.28) { this.rect(xx, y + 0.14, 0.14, h - 0.3, color, 0.75); this.rect(xx + 0.1, y + 0.14, 0.04, h - 0.3, 'rgba(0,0,0,0.15)'); }
  }
  door(x, y, w, h, color = '#4a3524', arched = true) {
    const f = arched ? (c, hh) => this.arch(x, y, w, h, c, hh) : (c, hh) => this.rect(x, y, w, h, c, hh);
    f('#2a2622', 0.08); const iw = w - 0.3; if (arched) this.arch(x + 0.15, y, iw, h - 0.15, color, 0.3); else this.rect(x + 0.15, y, iw, h - 0.15, color, 0.3);
    this.rect(x + w / 2 - 0.03, y, 0.06, h * 0.8, 'rgba(0,0,0,0.4)', 0.2);
    for (let k = 0; k < 3; k++) { const py = y + 0.4 + k * (h * 0.26); this.rect(x + 0.35, py, iw / 2 - 0.4, h * 0.2, 'rgba(0,0,0,0.12)', 0.4); this.rect(x + w / 2 + 0.2, py, iw / 2 - 0.4, h * 0.2, 'rgba(0,0,0,0.12)', 0.4); }
  }
  text(str, x, y, size, color, font = 'bold') { this.a.fillStyle = color; this.a.font = `${font} ${Math.round(size * this.ppm)}px Arial, sans-serif`; this.a.textAlign = 'center'; this.a.textBaseline = 'middle'; this.a.fillText(str, this.px(x), this.py(y)); }
  clock(x, y, r) { this.circle(x, y, r + 0.15, '#e8e2d2', 0.85); this.circle(x, y, r, '#fbfaf5', 0.8); const c = this.a; c.strokeStyle = '#222'; c.lineWidth = Math.max(1, r * this.ppm * 0.08); c.beginPath(); c.moveTo(this.px(x), this.py(y)); c.lineTo(this.px(x), this.py(y + r * 0.7)); c.moveTo(this.px(x), this.py(y)); c.lineTo(this.px(x + r * 0.5), this.py(y - r * 0.2)); c.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; this.rect(x + Math.cos(a) * r * 0.82 - 0.03, y + Math.sin(a) * r * 0.82 - 0.03, 0.06, 0.06, '#333'); } }
  // textura + normal map
  build({ normal = 2.2, repeatX = 1 } = {}) {
    const map = new THREE.CanvasTexture(this.ca); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const W = this.W, H = this.H; const hd = this.h.getImageData(0, 0, W, H).data;
    const out = this.a.createImageData(W, H); const o = out.data; const g = (x, y) => hd[((Math.min(H - 1, Math.max(0, y))) * W + Math.min(W - 1, Math.max(0, x))) * 4] / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = (g(x + 1, y) - g(x - 1, y)) * normal, dy = (g(x, y + 1) - g(x, y - 1)) * normal;
      let nx = -dx, ny = dy, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
      const k = (y * W + x) * 4; o[k] = (nx * 0.5 + 0.5) * 255; o[k + 1] = (ny * 0.5 + 0.5) * 255; o[k + 2] = (nz * 0.5 + 0.5) * 255; o[k + 3] = 255;
    }
    const nc = document.createElement('canvas'); nc.width = W; nc.height = H; nc.getContext('2d').putImageData(out, 0, 0);
    const nmap = new THREE.CanvasTexture(nc); nmap.colorSpace = THREE.NoColorSpace; nmap.anisotropy = 8;
    if (repeatX !== 1) { map.wrapS = nmap.wrapS = THREE.RepeatWrapping; }
    return { map, normalMap: nmap };
  }
}

// ------------------------------------------------------------------ texturas de material
export function tileTex(fn, size = 256, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; fn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
export const tex = {
  slate: () => tileTex((x, s) => { x.fillStyle = '#56626e'; x.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 16) { x.fillStyle = i % 32 ? '#606c78' : '#4c5763'; x.fillRect(i, 0, 6, s); } for (let j = 0; j < s; j += 12) { x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, j, s, 2); } }),
  tiles: (a = '#5aa6db', b = '#f1f3f5') => tileTex((x, s) => { x.fillStyle = b; x.fillRect(0, 0, s, s); x.fillStyle = a; const n = 8, q = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const cx = (i + 0.5) * q, cy = (j + 0.5) * q; if ((i + j) % 2) { x.beginPath(); x.moveTo(cx, cy - q / 2); x.lineTo(cx + q / 2, cy); x.lineTo(cx, cy + q / 2); x.lineTo(cx - q / 2, cy); x.fill(); } } x.strokeStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * q, 0); x.lineTo(i * q, s); x.stroke(); } }),
  copper: () => tileTex((x, s) => { const g = x.createLinearGradient(0, 0, s, 0); g.addColorStop(0, '#a4552f'); g.addColorStop(0.5, '#c3703f'); g.addColorStop(1, '#a4552f'); x.fillStyle = g; x.fillRect(0, 0, s, s); for (let i = 0; i < s; i += 22) { x.fillStyle = 'rgba(60,20,5,0.25)'; x.fillRect(i, 0, 3, s); } }),
  stone: (hex = '#e4d9c3', joints = true) => tileTex((x, s) => { x.fillStyle = hex; x.fillRect(0, 0, s, s); const img = x.getImageData(0, 0, s, s); for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 14; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } x.putImageData(img, 0, 0); if (joints) { x.fillStyle = 'rgba(0,0,0,0.08)'; for (let j = 0; j < s; j += 32) x.fillRect(0, j, s, 2); } }),
  roofTiles: () => tileTex((x, s) => { x.fillStyle = '#8f4a31'; x.fillRect(0, 0, s, s); for (let j = 0; j < s; j += 16) for (let i = (j / 16 % 2) * 8; i < s; i += 16) { x.fillStyle = `rgb(${150 + Math.random() * 30},${76 + Math.random() * 15},${50})`; x.beginPath(); x.ellipse(i + 8, j + 10, 7, 9, 0, 0, Math.PI * 2); x.fill(); } }),
};

// ------------------------------------------------------------------ geometrías clásicas (unidad: metros, eje Y)
const V2 = (x, y) => new THREE.Vector2(x, y);
export function column(h, r, order = 'doric', seg = 14) {
  const pts = [V2(0, 0), V2(r * 1.35, 0), V2(r * 1.35, h * 0.03), V2(r * 1.2, h * 0.045), V2(r * 1.05, h * 0.06)];
  // fuste con éntasis
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V2(r * (1.02 - 0.14 * t * t), h * (0.06 + 0.8 * t))); }
  if (order === 'corinthian') { pts.push(V2(r * 0.95, h * 0.87), V2(r * 1.25, h * 0.93), V2(r * 1.3, h * 0.955), V2(r * 1.45, h * 0.96), V2(r * 1.45, h), V2(0, h)); }
  else { pts.push(V2(r * 0.92, h * 0.88), V2(r * 1.2, h * 0.925), V2(r * 1.4, h * 0.94), V2(r * 1.4, h), V2(0, h)); }
  const g = new THREE.LatheGeometry(pts, seg); return g;
}
export function solomonic(h, r) { // columna salomónica (fuste helicoidal)
  const curve = new THREE.Curve(); curve.getPoint = (t) => new THREE.Vector3(Math.cos(t * Math.PI * 2 * 3) * r * 0.35, t * h, Math.sin(t * Math.PI * 2 * 3) * r * 0.35);
  const tube = new THREE.TubeGeometry(curve, 72, r * 0.75, 8, false);
  const base = new THREE.CylinderGeometry(r * 1.3, r * 1.4, 0.3, 12); base.translate(0, 0.15, 0);
  const cap = new THREE.CylinderGeometry(r * 1.45, r * 1.1, 0.35, 12); cap.translate(0, h + 0.1, 0);
  return mergeGeometries([tube.toNonIndexed(), base.toNonIndexed(), cap.toNonIndexed()].map(stripUV));
}
function stripUV(g) { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }
export function dome(r, h, type = 'hemi', seg = 28) {
  const pts = [];
  if (type === 'onion') { const prof = [[1, 0], [1.08, 0.12], [1.18, 0.28], [1.15, 0.42], [1.0, 0.56], [0.74, 0.7], [0.45, 0.82], [0.22, 0.92], [0.08, 0.98], [0.02, 1]]; for (const [a, b] of prof) pts.push(V2(r * a, h * b)); }
  else if (type === 'bell') { const prof = [[1, 0], [1, 0.12], [0.97, 0.3], [0.88, 0.5], [0.72, 0.68], [0.5, 0.82], [0.3, 0.92], [0.14, 0.98], [0.02, 1]]; for (const [a, b] of prof) pts.push(V2(r * a, h * b)); }
  else { for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push(V2(Math.cos(a) * r + (i === 10 ? 0.01 : 0), Math.sin(a) * h)); } }
  pts.unshift(V2(0, 0.001));
  return new THREE.LatheGeometry(pts, seg);
}
export function finial(h = 1.4, r = 0.28) { // pináculo / urna
  const pts = [V2(0, 0), V2(r, 0), V2(r, h * 0.12), V2(r * 0.55, h * 0.2), V2(r * 0.9, h * 0.45), V2(r * 0.95, h * 0.55), V2(r * 0.4, h * 0.72), V2(r * 0.25, h * 0.85), V2(r * 0.35, h * 0.9), V2(0.02, h)];
  return new THREE.LatheGeometry(pts, 10);
}
export function cross(h = 2, t = 0.14) { return mergeGeometries([new THREE.BoxGeometry(t, h, t).translate(0, h / 2, 0).toNonIndexed(), new THREE.BoxGeometry(h * 0.55, t, t).translate(0, h * 0.68, 0).toNonIndexed()]); }
export function balusters(len, h = 1.0, spacing = 0.3) {
  const parts = []; const b = new THREE.LatheGeometry([V2(0, 0), V2(0.08, 0), V2(0.08, 0.08), V2(0.05, 0.14), V2(0.1, 0.42), V2(0.05, 0.62), V2(0.06, 0.72), V2(0.0, 0.74)].map(p => V2(p.x, p.y * h / 0.74)), 6);
  for (let x = -len / 2 + spacing / 2; x < len / 2; x += spacing) parts.push(b.clone().translate(x, 0.12, 0).toNonIndexed());
  parts.push(new THREE.BoxGeometry(len, 0.14, 0.32).translate(0, 0.07, 0).toNonIndexed(), new THREE.BoxGeometry(len + 0.1, 0.16, 0.36).translate(0, h + 0.12, 0).toNonIndexed());
  return mergeGeometries(parts.map(stripUV));
}
export function pediment(w, h, d, segmental = false) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); if (segmental) s.quadraticCurveTo(0, h * 2, w / 2, 0); else { s.lineTo(0, h); s.lineTo(w / 2, 0); } s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -d / 2); return g;
}
export function boxUV(w, h, d, s = 2) { // caja con UV en metros (s = metros por repetición)
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); const fw = ax > 0.5 ? d : w, fh = ay > 0.5 ? d : h; uv.setXY(i, uv.getX(i) * fw / s, uv.getY(i) * fh / s); }
  return g;
}

// ------------------------------------------------------------------ ensamblado
export class Kit {
  constructor() { this.parts = new Map(); }
  add(geo, mat, m) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m); stripUV(g);
    let a = this.parts.get(mat); if (!a) { a = []; this.parts.set(mat, a); } a.push(g);
  }
  build(group) {
    for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = true; m.receiveShadow = true; group.add(m); }
    this.parts.clear();
  }
}
// Marco local de fachada: origen en p0, u a lo largo de p0→p1, v hacia el interior, y arriba
export function frame(ring, i) {
  const n = ring.length; const p0 = ring[i], p1 = ring[(i + 1) % n];
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L;
  const sgn = ringArea(ring) >= 0 ? 1 : -1; const vx = -uz * sgn, vz = ux * sgn;
  const yaw = Math.atan2(-vx, -vz);
  const _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const M = (u, y, v, rotY = 0, sx = 1, sy = 1, sz = 1) => { _p.set(p0[0] + ux * u + vx * v, y, p0[1] + uz * u + vz * v); _q.setFromAxisAngle(_y, yaw + rotY); _s.set(sx, sy, sz); return new THREE.Matrix4().compose(_p, _q, _s); };
  const W = (u, v) => [p0[0] + ux * u + vx * v, p0[1] + uz * u + vz * v];
  return { L, M, W, yaw, p0, p1, ux, uz, vx, vz, i };
}
// índice del lado más cercano a un punto (de longitud mínima)
export function nearestEdge(ring, tx, tz, minLen = 6) {
  let best = 0, bd = 1e18;
  for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < minLen) continue; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; const d = Math.hypot(mx - tx, mz - tz); if (d < bd) { bd = d; best = i; } }
  return best;
}
// Paredes de la huella con una textura por lado (fn(i, L) → material o null para el genérico)
export function walls(kit, ring, y0, y1, matFor) {
  const A = ringArea(ring); const sgn = A >= 0 ? 1 : -1; const n = ring.length;
  for (let i = 0; i < n; i++) {
    const p0 = ring[i], p1 = ring[(i + 1) % n]; const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (L < 0.05) continue;
    const nx = (p1[1] - p0[1]) / L * sgn, nz = -(p1[0] - p0[0]) / L * sgn;
    const mat = matFor(i, L); if (!mat) continue;
    const g = new THREE.BufferGeometry(); const rep = mat.userData.repeatM ? L / mat.userData.repeatM : 1;
    // desde afuera p1 queda a la izquierda (u = 0) y p0 a la derecha (u = 1)
    g.setAttribute('position', new THREE.Float32BufferAttribute([p1[0], y0, p1[1], p0[0], y0, p0[1], p0[0], y1, p0[1], p1[0], y0, p1[1], p0[0], y1, p0[1], p1[0], y1, p1[1]], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, rep, 0, rep, 1, 0, 0, rep, 1, 0, 1], 2));
    kit.add(g, mat);
  }
}
export function flatRoof(kit, rings, y, mat) {
  const contour = rings[0].map(p => new THREE.Vector2(p[0], p[1])); const holes = rings.slice(1).map(r => r.map(p => new THREE.Vector2(p[0], p[1])));
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const all = contour.concat(...holes); const P = [], U = [];
  for (const t of tris) { let [a, b, c] = t.map(i => all[i]); const cr = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); if (cr > 0) [b, c] = [c, b]; for (const q of [a, b, c]) { P.push(q.x, y, q.y); U.push(q.x / 4, q.y / 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); kit.add(g, mat);
}
export function matStd(opts) { const m = new THREE.MeshStandardMaterial({ roughness: 0.82, ...opts }); return m; }
export function facadeMat(painter, extra = {}, repeatM = 0) { const t = painter.build({ repeatX: repeatM ? 2 : 1 }); const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(1, 1), roughness: 0.85, ...extra }); m.userData.repeatM = repeatM; return m; }
