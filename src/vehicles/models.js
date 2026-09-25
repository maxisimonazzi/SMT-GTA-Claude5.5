// Modelos procedurales de vehículos (v2): carrocerías por secciones (carbody.js) con pasarruedas,
// vidrios, burletes, parantes, ópticas que siguen la chapa, parrillas, espejos y patentes; llantas de
// 5 rayos. Atributos por vértice: color, aPaint (1 = toma el color de la instancia) y aMat
// (0 pintura, 1 vidrio/negro brillante, 2 plástico/goma, 3 cromo, 5 luminoso).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CarShape, Tri, bodyMesh, surfPatch, sidePatch, capQuad, capEdgeBand } from './carbody.js';

const lin = (hex) => { const c = new THREE.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
const A = (hex, p, m) => ({ c: hex === 1 ? [1, 1, 1] : lin(hex), p, m });
const PAINT = A(1, 1, 0), DARKU = A('#141517', 0, 2), PLASTIC = A('#1d1f21', 0, 2), TRIM = A('#101112', 0, 2);
const GLASS = A('#0c1115', 0, 1), PILLAR = A('#0b0c0d', 0, 2), CHROME = A('#cfd4d8', 0, 3), GRILLE = A('#0e0f10', 0, 2);
const SEAM = A('#2a2c2e', 0, 2), WHITE_FIX = A('#f4f4f2', 0, 0), AMBER = A('#ffae1a', 0, 5), RUBBER = A('#151618', 0, 2);
const SILVER = A('#b9bec3', 0, 3), HUB = A('#3a3d40', 0, 3);

function paintAttrs(geo, at) {
  const g = geo.index ? geo.toNonIndexed() : geo; const n = g.attributes.position.count;
  const col = new Float32Array(n * 3), k = new Float32Array(n), m = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = at.c[0]; col[i * 3 + 1] = at.c[1]; col[i * 3 + 2] = at.c[2]; k[i] = at.p; m[i] = at.m; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPaint', new THREE.BufferAttribute(k, 1)); g.setAttribute('aMat', new THREE.BufferAttribute(m, 1));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
const rbox = (w, h, d, r, x, y, z, at, rx = 0, ry = 0) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return paintAttrs(g, at); };
const bx = (w, h, d, x, y, z, at) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return paintAttrs(g, at); };
const cylX = (r, len, x, y, z, at, seg = 10) => { const g = new THREE.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return paintAttrs(g, at); };
const cylBetween = (a, b, r, at, seg = 8) => {
  const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = v.length();
  const g = new THREE.CylinderGeometry(r, r, L, seg); g.translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); g.translate(a[0], a[1], a[2]);
  return paintAttrs(g, at);
};
const onlyPos = (g) => { const o = new THREE.BufferGeometry(); o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); return o; };

// ------------------------------------------------------------------------------- atlas de calcos
// fila 0 damero amarillo/negro (taxi) · fila 1 banda lima POLICIA · fila 2 capó azul POLICIA · fila 3 disco TAXI + cartel TAXI
export function makeDecalAtlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f2c21b'; x.fillRect(i * 16, j * 16 + 16, 16, 16); }
  x.fillStyle = '#c8e61e'; x.fillRect(0, 76, 512, 40);
  for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#111' : '#fff'; x.fillRect(i * 8, 68, 8, 8); x.fillStyle = i % 2 ? '#fff' : '#111'; x.fillRect(i * 8, 116, 8, 8); }
  x.fillStyle = '#0f2f6e'; x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.fillText('POLICIA', 256, 107);
  x.fillStyle = '#1f4fa3'; x.fillRect(0, 132, 512, 60); x.fillStyle = '#fff'; x.font = 'bold 40px Arial'; x.fillText('POLICIA', 256, 176);
  x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 224, 26, 0, 7); x.fill(); x.strokeStyle = '#1b3f8a'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#1b3f8a'; x.font = 'bold 16px Arial'; x.fillText('TAXI', 32, 230);
  x.fillStyle = '#f2c21b'; x.fillRect(128, 196, 256, 56); x.fillStyle = '#111'; x.font = 'bold 44px Arial'; x.fillText('TAXI', 256, 240);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const ROW = (r) => [1 - (r + 1) / 4, 1 - r / 4];

// Atlas de patentes 4×4: mitad formato Mercosur (2016+, blanca con franja azul) y mitad formato 1995 (negra)
export function makePlateAtlas() {
  const W = 256, H = 96, c = document.createElement('canvas'); c.width = W * 4; c.height = H * 4; const x = c.getContext('2d');
  let sd = 11; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const L = 'ABCDEFGHIJKLMNOPRSTUVWXYZ', ch = () => L[Math.floor(r() * L.length)], dg = () => Math.floor(r() * 10);
  for (let i = 0; i < 16; i++) {
    const ox = (i % 4) * W, oy = Math.floor(i / 4) * H; x.save(); x.translate(ox, oy);
    if (i % 2 === 0) {
      x.fillStyle = '#f7f7f5'; x.fillRect(2, 2, W - 4, H - 4); x.fillStyle = '#1d3f9a'; x.fillRect(2, 2, W - 4, 22);
      x.fillStyle = '#fff'; x.font = 'bold 13px Arial'; x.textAlign = 'center'; x.fillText('REPUBLICA ARGENTINA', W / 2, 18);
      x.fillStyle = '#6fa8dc'; x.fillRect(W - 30, 7, 20, 12); x.fillStyle = '#fff'; x.fillRect(W - 30, 11, 20, 4);
      x.fillStyle = '#111'; x.font = 'bold 50px Arial Narrow, Arial'; x.fillText(`A${'ABCDEFG'[Math.floor(r() * 7)]} ${dg()}${dg()}${dg()} ${ch()}${ch()}`, W / 2, 80);
      x.strokeStyle = '#222'; x.lineWidth = 3; x.strokeRect(3, 3, W - 6, H - 6);
    } else {
      x.fillStyle = '#121314'; x.fillRect(2, 2, W - 4, H - 4); x.strokeStyle = '#d9d9d6'; x.lineWidth = 4; x.strokeRect(6, 6, W - 12, H - 12);
      x.fillStyle = '#e8e8e4'; x.font = 'bold 56px Arial Narrow, Arial'; x.textAlign = 'center'; x.fillText(`${ch()}${ch()}${ch()} ${dg()}${dg()}${dg()}`, W / 2, 70);
    }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ------------------------------------------------------------------------------- autos (loft)
const inR = (z, r) => !!r && z > r[0] && z < r[1];
function carModel(d, o = {}) {
  d.breaks = [...(d.windshield || []), ...(d.rearWindow || []), ...(d.sideGlass || []), ...(d.pillars || []).flat(), ...(d.bed || []), ...(o.breaks || [])];
  const S = new CarShape(d); const pillars = d.pillars || [];
  const paint = o.paint || PAINT;
  const baseCls = (z, j) => {
    if (d.bed && inR(z, d.bed) && j >= 7) return null;
    if (j <= 2) return DARKU;
    if (j === 3) return d.cladding ? PLASTIC : paint;
    if (j <= 5) return paint;
    const side = inR(z, d.sideGlass);
    if (j === 6) return side ? TRIM : paint;
    if (j === 7) return side ? (pillars.some(p => inR(z, p)) ? PILLAR : GLASS) : paint;
    const ws = inR(z, d.windshield);
    if (j === 8) return ws ? GLASS : paint;
    return ws || inR(z, d.rearWindow) ? GLASS : paint;
  };
  const cls = o.classify ? (z, j) => o.classify(z, j, baseCls) : baseCls;
  const zF = d.zMax, zR = d.zMin, yF = S.bot(zF), yR = S.bot(zR);
  const capF = o.capFront || ((j, y0) => (y0 < yF + 0.05 ? PLASTIC : paint));
  const capR = o.capRear || ((j, y0) => (y0 < yR + 0.06 ? PLASTIC : paint));
  const body = bodyMesh(S, cls, capF, capR);
  // parante A, burletes de puertas, manijas
  if (d.windshield) surfPatch(S, body, d.windshield[0] - 0.02, d.windshield[1] + 0.01, (z, t) => 7.74 + t * 0.56, { nz: 10, nt: 1, off: 0.003, attrs: d.blackA ? PILLAR : paint });
  for (const zs of d.seams || []) sidePatch(S, body, zs - 0.005, zs + 0.005, (z) => S.bot(z) + 0.13, (z) => S.belt(z) - 0.006, { nz: 1, nt: 6, off: 0.0025, attrs: SEAM });
  for (const zh of d.handles || []) sidePatch(S, body, zh, zh + 0.15, (z) => S.belt(z) - 0.15, (z) => S.belt(z) - 0.115, { nz: 2, nt: 1, off: 0.007, attrs: d.chromeTrim ? CHROME : PLASTIC });
  // parrilla, tomas y paragolpes (tapas)
  for (const g of d.grille || []) capQuad(body, zF + 0.004, 1, g[0], g[1], g[2], g[3], g[4] || GRILLE, g[5] || false);
  for (const g of d.rearTrim || []) capQuad(body, zR - 0.004, -1, g[0], g[1], g[2], g[3], g[4] || GRILLE, g[5] || false);
  const parts = [body.geometry()];
  // espejos
  if (d.mirror !== false && d.windshield) {
    const zm = d.windshield[1] - 0.14, ym = S.belt(zm) + 0.09, xm = S.hw(zm) + 0.06;
    for (const s of [1, -1]) {
      parts.push(rbox(0.17, 0.11, 0.09, 0.035, s * xm, ym, zm, d.blackMirror ? PLASTIC : paint));
      parts.push(bx(0.08, 0.035, 0.05, s * (xm - 0.09), ym - 0.02, zm + 0.01, PLASTIC));
    }
  }
  if (o.extra) parts.push(...o.extra(S));
  const geo = mergeGeometries(parts);
  // ópticas delanteras: franja que sigue el borde del capó y envuelve la esquina
  const hl = new Tri(false), tl = new Tri(false);
  const H = d.hl, T = d.tl;
  if (H) {
    const z0 = zF - H.len, yHi = (z) => Math.min(S.belt(z), S.top(z)) - H.drop, yLo = (z) => yHi(z) - H.h * (0.45 + 0.55 * (z - z0) / H.len);
    if (H.side !== false) sidePatch(S, hl, z0, zF, yLo, yHi, { nz: 6, nt: 3, off: 0.005 });
    capEdgeBand(S, hl, zF, 1, H.xIn, yLo(zF), yHi(zF), null, { off: 0.005 });
  }
  if (T) {
    const z1 = zR + T.len, yHi = (z) => Math.min(S.belt(z), S.top(z)) - T.drop, yLo = (z) => yHi(z) - T.h * (0.5 + 0.5 * (z1 - z) / T.len);
    if (T.side !== false) sidePatch(S, tl, zR, z1, yLo, yHi, { nz: 5, nt: 3, off: 0.005 });
    capEdgeBand(S, tl, zR, -1, T.xIn, yLo(zR), yHi(zR), null, { off: 0.005 });
  }
  if (o.lights) o.lights(S, hl, tl);
  // patentes (UV 0..1; el atlas se elige por instancia)
  const pl = new Tri(false, true); const PW = 0.2, PH = 0.065;
  if (d.plate) {
    if (d.plate.f != null) capQuad(pl, zF + 0.009, 1, -PW, PW, d.plate.f, d.plate.f + PH * 2, null, false, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    if (d.plate.r != null) capQuad(pl, zR - 0.009, -1, -PW, PW, d.plate.r, d.plate.r + PH * 2, null, false, [[1, 0], [0, 0], [0, 1], [1, 1]]);
  }
  return { S, body: geo, hl: hl.geometry(), tl: tl.geometry(), plate: pl.geometry(), wheels: { r: d.wheels.r, w: d.wheels.w, pos: [[d.wheels.x, d.wheels.z[0]], [-d.wheels.x, d.wheels.z[0]], [d.wheels.x, d.wheels.z[1]], [-d.wheels.x, d.wheels.z[1]]] } };
}

// Definiciones (medidas aproximadas de modelos comunes en Tucumán; sin marcas)
const SEDAN = { // sedán compacto de 3 volúmenes (tipo Cronos / Etios / Prisma)
  zMin: -2.225, zMax: 2.225,
  top: [[-2.225, 0.93], [-2.12, 0.99], [-1.9, 1.02], [-1.36, 1.045], [-1.02, 1.33], [-0.82, 1.42], [-0.2, 1.465], [0.3, 1.45], [0.5, 1.39], [1.2, 1.0], [1.7, 0.925], [2.05, 0.855], [2.225, 0.74]],
  belt: [[-2.225, 0.9], [-2.0, 0.965], [-1.4, 0.99], [-0.5, 0.98], [0.6, 0.955], [1.2, 0.93], [1.8, 0.865], [2.225, 0.72]],
  bottom: [[-2.225, 0.36], [-2.0, 0.245], [-1.7, 0.19], [1.65, 0.19], [2.0, 0.24], [2.225, 0.33]],
  halfW: [[-2.225, 0.74], [-2.1, 0.83], [-1.8, 0.87], [1.6, 0.875], [1.95, 0.845], [2.15, 0.78], [2.225, 0.7]],
  roofW: 0.64, roofDrop: 0.055, windshield: [0.47, 1.2], rearWindow: [-1.37, -0.86], sideGlass: [-1.12, 1.14], pillars: [[-0.06, 0.04]],
  seams: [0.9, -0.01, -1.07], handles: [0.08, -0.98],
  wheels: { r: 0.31, w: 0.21, x: 0.765, z: [1.31, -1.31] },
  hl: { len: 0.34, drop: 0.018, h: 0.1, xIn: 0.4 }, tl: { len: 0.22, drop: 0.035, h: 0.13, xIn: 0.42 },
  grille: [[-0.37, 0.37, 0.6, 0.69], [-0.55, 0.55, 0.35, 0.44], [-0.62, -0.5, 0.46, 0.54], [0.5, 0.62, 0.46, 0.54]],
  rearTrim: [], plate: { f: 0.455, r: 0.6 },
};
const HATCH = { // hatchback chico (tipo 208 / Gol Trend / Onix)
  zMin: -1.975, zMax: 1.975,
  top: [[-1.975, 0.98], [-1.945, 1.12], [-1.82, 1.33], [-1.58, 1.445], [-0.6, 1.475], [0.2, 1.465], [0.42, 1.415], [1.05, 0.975], [1.5, 0.895], [1.8, 0.83], [1.975, 0.72]],
  belt: [[-1.975, 0.97], [-1.6, 0.99], [0.0, 0.97], [1.0, 0.93], [1.5, 0.86], [1.975, 0.7]],
  bottom: [[-1.975, 0.37], [-1.75, 0.23], [-1.5, 0.18], [1.45, 0.18], [1.75, 0.235], [1.975, 0.32]],
  halfW: [[-1.975, 0.76], [-1.86, 0.835], [-1.5, 0.86], [1.4, 0.86], [1.75, 0.83], [1.92, 0.765], [1.975, 0.68]],
  roofW: 0.635, roofDrop: 0.055, windshield: [0.42, 1.05], rearWindow: [-1.93, -1.6], sideGlass: [-1.42, 1.0], pillars: [[-0.3, -0.2]], blackA: true,
  seams: [0.84, -0.25, -1.28], handles: [-0.14, -1.2],
  wheels: { r: 0.3, w: 0.2, x: 0.745, z: [1.24, -1.24] },
  hl: { len: 0.3, drop: 0.016, h: 0.1, xIn: 0.38 }, tl: { len: 0.14, drop: -0.08, h: 0.2, xIn: 0.52 },
  grille: [[-0.33, 0.33, 0.58, 0.66], [-0.5, 0.5, 0.34, 0.44]], rearTrim: [[-0.65, 0.65, 0.37, 0.45, PLASTIC]], plate: { f: 0.45, r: 0.66 },
};
const SUV = { // SUV compacto (tipo Renegade / Tracker / EcoSport)
  zMin: -2.25, zMax: 2.25,
  top: [[-2.25, 1.12], [-2.225, 1.36], [-2.13, 1.6], [-1.95, 1.685], [0.2, 1.7], [0.46, 1.655], [1.15, 1.15], [1.6, 1.08], [2.0, 1.0], [2.25, 0.88]],
  belt: [[-2.25, 1.08], [-1.8, 1.1], [0.0, 1.085], [1.15, 1.06], [1.7, 1.0], [2.25, 0.86]],
  bottom: [[-2.25, 0.46], [-2.0, 0.31], [-1.7, 0.245], [1.65, 0.245], [2.0, 0.32], [2.25, 0.43]],
  halfW: [[-2.25, 0.8], [-2.13, 0.88], [-1.8, 0.905], [1.6, 0.905], [2.0, 0.875], [2.2, 0.8], [2.25, 0.74]],
  roofW: 0.7, roofDrop: 0.085, windshield: [0.47, 1.15], rearWindow: [-2.22, -1.96], sideGlass: [-1.92, 1.1], pillars: [[-0.12, -0.02], [-1.3, -1.18]], blackA: true, cladding: true,
  seams: [0.88, -0.07, -1.24], handles: [0.02, -1.14],
  wheels: { r: 0.35, w: 0.225, x: 0.78, z: [1.34, -1.34] },
  hl: { len: 0.3, drop: 0.02, h: 0.11, xIn: 0.42 }, tl: { len: 0.16, drop: -0.1, h: 0.24, xIn: 0.55 },
  grille: [[-0.42, 0.42, 0.72, 0.84], [-0.58, 0.58, 0.46, 0.58], [-0.7, 0.7, 0.44, 0.47, SILVER]], rearTrim: [[-0.7, 0.7, 0.47, 0.56, PLASTIC]], plate: { f: 0.595, r: 0.72 },
};
const PICKUP = { // camioneta doble cabina (tipo Hilux / Ranger / Amarok)
  zMin: -2.65, zMax: 2.65,
  top: [[-2.65, 1.2], [-0.74, 1.22], [-0.68, 1.6], [-0.6, 1.775], [0.45, 1.8], [0.62, 1.745], [1.25, 1.245], [2.0, 1.17], [2.45, 1.1], [2.65, 0.98]],
  belt: [[-2.65, 1.17], [-0.74, 1.19], [0.0, 1.18], [1.25, 1.18], [2.0, 1.12], [2.65, 0.95]],
  bottom: [[-2.65, 0.52], [-2.4, 0.37], [-2.1, 0.3], [1.9, 0.3], [2.3, 0.39], [2.65, 0.5]],
  halfW: [[-2.65, 0.87], [-2.56, 0.92], [2.3, 0.925], [2.55, 0.885], [2.65, 0.8]],
  roofW: 0.72, roofDrop: 0.085, windshield: [0.62, 1.25], rearWindow: [-0.69, -0.6], sideGlass: [-0.58, 1.2], pillars: [[0.1, 0.21]], blackA: true, cladding: true,
  bed: [-2.6, -0.72], seams: [1.05, 0.155, -0.56], handles: [0.24, -0.5],
  wheels: { r: 0.39, w: 0.255, x: 0.79, z: [1.55, -1.55] },
  hl: { len: 0.3, drop: 0.03, h: 0.13, xIn: 0.44 }, tl: { len: 0.1, drop: 0.02, h: 0.34, xIn: 0.72 },
  grille: [[-0.44, 0.44, 0.7, 0.93], [-0.62, 0.62, 0.52, 0.6, PLASTIC]], rearTrim: [[-0.85, 0.85, 0.52, 0.62, SILVER]], plate: { f: 0.61, r: 0.8 },
};
const VAN = { // utilitario de caja cerrada (tipo Kangoo / Partner / Berlingo)
  zMin: -2.15, zMax: 2.15,
  top: [[-2.15, 1.76], [-2.06, 1.81], [0.4, 1.83], [0.62, 1.76], [1.3, 1.1], [1.75, 1.0], [2.15, 0.82]],
  belt: [[-2.15, 1.06], [0.0, 1.06], [1.3, 1.02], [1.75, 0.95], [2.15, 0.8]],
  bottom: [[-2.15, 0.42], [-1.9, 0.28], [1.7, 0.26], [2.0, 0.3], [2.15, 0.4]],
  halfW: [[-2.15, 0.88], [-2.05, 0.915], [1.8, 0.915], [2.05, 0.87], [2.15, 0.8]],
  roofW: 0.82, roofDrop: 0.06, edgeX: 0.92, windshield: [0.62, 1.3], sideGlass: [0.1, 1.25], blackA: true, cladding: true,
  seams: [1.28, 0.1, -0.95, -1.95], handles: [0.2, -0.85],
  wheels: { r: 0.31, w: 0.21, x: 0.78, z: [1.4, -1.35] },
  hl: { len: 0.3, drop: 0.02, h: 0.12, xIn: 0.42 }, tl: { len: 0.05, drop: -0.38, h: 0.46, xIn: 0.74, side: false },
  grille: [[-0.4, 0.4, 0.6, 0.72], [-0.6, 0.6, 0.38, 0.5]], rearTrim: [[-0.02, 0.02, 0.5, 1.7, SEAM]], plate: { f: 0.52, r: 0.6 },
};
const CLASSIC = { // sedán clásico de los 70/80 (tipo 12 / 504 / 1500), todavía común en el NOA
  zMin: -2.2, zMax: 2.2,
  top: [[-2.2, 0.9], [-2.1, 0.95], [-1.32, 0.975], [-0.97, 1.35], [-0.86, 1.4], [0.36, 1.415], [0.46, 1.385], [0.97, 0.96], [2.05, 0.905], [2.2, 0.85]],
  belt: [[-2.2, 0.875], [-1.32, 0.93], [0.97, 0.92], [2.0, 0.875], [2.2, 0.83]],
  bottom: [[-2.2, 0.37], [-1.95, 0.23], [1.9, 0.23], [2.2, 0.35]],
  halfW: [[-2.2, 0.78], [-2.12, 0.815], [2.12, 0.825], [2.2, 0.79]],
  roofW: 0.66, roofDrop: 0.06, edgeX: 0.9, edgeDrop: 0.012, windshield: [0.46, 0.97], rearWindow: [-1.32, -0.9], sideGlass: [-1.06, 0.95], pillars: [[-0.06, 0.02]], chromeTrim: true,
  seams: [0.82, -0.02, -1.03], handles: [0.06, -0.97],
  wheels: { r: 0.3, w: 0.18, x: 0.7, z: [1.22, -1.22] },
  hl: null, tl: null,
  grille: [[-0.42, 0.42, 0.62, 0.77, CHROME], [-0.39, 0.39, 0.64, 0.75]],
  rearTrim: [], plate: { f: 0.52, r: 0.58 },
};

function wheelGeo() {
  const T = new Tri(); const seg = 18;
  const prof = [[0.64, -0.5], [0.86, -0.5], [0.95, -0.46], [1.0, -0.34], [1.0, 0.34], [0.95, 0.46], [0.86, 0.5], [0.64, 0.5]];
  const V = (r, x, a) => [x, r * Math.cos(a), r * Math.sin(a)];
  const lathe = (pr, at) => {
    for (let k = 0; k < pr.length - 1; k++) {
      const [r0, x0] = pr[k], [r1, x1] = pr[k + 1]; const tr = r1 - r0, tx = x1 - x0, l = Math.hypot(tr, tx) || 1; const nr = tx / l, nx = -tr / l;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        const n0 = [nx, nr * Math.cos(a0), nr * Math.sin(a0)], n1 = [nx, nr * Math.cos(a1), nr * Math.sin(a1)];
        const p00 = V(r0, x0, a0), p10 = V(r1, x1, a0), p11 = V(r1, x1, a1), p01 = V(r0, x0, a1);
        T.v(p00, n0, at); T.v(p11, n1, at); T.v(p10, n0, at); T.v(p00, n0, at); T.v(p01, n1, at); T.v(p11, n1, at);
      }
    }
  };
  lathe(prof, RUBBER);
  for (const s of [1, -1]) { // aro, cara de llanta con 5 rayos y maza (ambos lados)
    const f = (pts) => pts.map(([r, x]) => [r, x * s]);
    const rim = s > 0 ? [[0.64, 0.49], [0.6, 0.44]] : [[0.6, -0.44], [0.64, -0.49]]; lathe(f(s > 0 ? rim : rim.map(p => [p[0], -p[1]])), SILVER);
    const face = s > 0 ? [[0.6, 0.44], [0.2, 0.4], [0.0, 0.41]] : [[0.0, -0.41], [0.2, -0.4], [0.6, -0.44]]; lathe(face, SILVER);
    const n = [s, 0, 0], x = s * 0.445;
    for (let k = 0; k < 5; k++) { // huecos oscuros entre rayos
      const a0 = (k / 5) * Math.PI * 2 + 0.2, a1 = ((k + 1) / 5) * Math.PI * 2 - 0.2, am = (a0 + a1) / 2;
      const p = [V(0.27, x, am), V(0.55, x, a0 + 0.05), V(0.57, x, am), V(0.55, x, a1 - 0.05)];
      const ord = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const i of ord) T.v(p[i], n, GRILLE);
    }
    const hub = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; hub.push(V(0.13, s * 0.43, a)); }
    for (let i = 0; i < 8; i++) { const c = [s * 0.44, 0, 0]; if (s > 0) { T.v(c, n, HUB); T.v(hub[i], n, HUB); T.v(hub[(i + 1) % 8], n, HUB); } else { T.v(c, n, HUB); T.v(hub[(i + 1) % 8], n, HUB); T.v(hub[i], n, HUB); } }
  }
  return T.geometry();
}

// aNrm = (z normalizado: +1 frente, x normalizado: +1 lado +x) para ubicar abolladuras en el shader
function addNrm(g) {
  if (!g) return g; g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position;
  const hz = Math.max(Math.abs(b.min.z), Math.abs(b.max.z)) || 1, hx = Math.max(Math.abs(b.min.x), Math.abs(b.max.x)) || 1; const a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { a[i * 2] = p.getZ(i) / hz; a[i * 2 + 1] = p.getX(i) / hx; }
  g.setAttribute('aNrm', new THREE.BufferAttribute(a, 2)); return g;
}
const zeroNrm = (g) => { if (g) g.setAttribute('aNrm', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
export function buildModels() {
  const M = buildModelsRaw();
  for (const [k, m] of Object.entries(M)) { if (k === 'wheel') zeroNrm(m); else if (m && m.body) { addNrm(m.body); zeroNrm(m.deliveryBox); } }
  return M;
}
function buildModelsRaw() {
  const M = {};
  M.sedan = carModel({ ...SEDAN });
  M.hatch = carModel({ ...HATCH });
  M.suv = carModel({ ...SUV }, { extra: (S) => { const g = []; for (const s of [1, -1]) g.push(bx(0.045, 0.045, 2.0, s * 0.55, S.top(-0.7) + 0.02, -0.75, PLASTIC)); return g; } });
  M.classic = carModel({ ...CLASSIC }, {
    extra: () => [rbox(1.66, 0.11, 0.1, 0.03, 0, 0.445, 2.225, CHROME), rbox(1.66, 0.11, 0.1, 0.03, 0, 0.455, -2.225, CHROME)],
    lights: (S, hl, tl) => { for (const s of [1, -1]) { capQuad(hl, 2.2 + 0.006, 1, s > 0 ? 0.45 : -0.72, s > 0 ? 0.72 : -0.45, 0.63, 0.76, null); capQuad(tl, -2.2 - 0.006, -1, s > 0 ? 0.5 : -0.76, s > 0 ? 0.76 : -0.5, 0.62, 0.78, null); } },
  });
  // taxi: sedán blanco con franja a cuadros amarilla y negra, discos en puertas y cartel en el techo
  {
    const sign = (S) => { const y = S.top(-0.1); return [rbox(0.56, 0.2, 0.26, 0.05, 0, y + 0.1, -0.1, A('#f2c21b', 0, 0)), bx(0.4, 0.03, 0.16, 0, y + 0.012, -0.1, PLASTIC)]; };
    M.taxi = carModel({ ...SEDAN }, { extra: sign });
    const S = M.taxi.S, dec = new Tri(false, true); const [a] = ROW(0);
    sidePatch(S, dec, -1.95, 1.88, 0.63, 0.73, { nz: 40, nt: 1, off: 0.004, uvFn: (z, t, sd) => { const u = (z + 1.95) / 3.83; return [sd > 0 ? 1 - u : u, a + 0.06 + t * 0.13]; } });
    const [d0] = ROW(3); const y = S.top(-0.1) + 0.1;
    const q = (zz, sg) => capQuad(dec, zz, sg, -0.27, 0.27, y - 0.09, y + 0.09, null, false, sg > 0 ? [[0.25, d0 + 0.02], [0.75, d0 + 0.02], [0.75, d0 + 0.2], [0.25, d0 + 0.2]] : [[0.75, d0 + 0.02], [0.25, d0 + 0.02], [0.25, d0 + 0.2], [0.75, d0 + 0.2]]);
    q(-0.1 + 0.132, 1); q(-0.1 - 0.132, -1);
    M.taxi.decal = dec.geometry();
  }
  M.pickup = carModel({ ...PICKUP }, { extra: (S) => pickupBed(S, PICKUP, PAINT) });
  // Patrullero: Toyota Hilux con la librea 2024 de la Policía de Tucumán (blanca, banda lima, capó azul, balizas azules)
  {
    const BLUE = A('#1f4fa3', 0, 0);
    M.police = carModel({ ...PICKUP }, {
      paint: WHITE_FIX,
      classify: (z, j, base) => { const c = base(z, j); if (c === WHITE_FIX && z > 1.25 && j >= 7) return BLUE; return c; },
      extra: (S) => [...pickupBed(S, PICKUP, WHITE_FIX), rbox(1.3, 0.1, 0.34, 0.03, 0, S.top(0.05) + 0.05, 0.05, PLASTIC)],
    });
    const S = M.police.S; const y = S.top(0.05) + 0.1;
    M.police.siren = mergeGeometries([new RoundedBoxGeometry(0.58, 0.13, 0.28, 2, 0.04).translate(-0.32, y + 0.02, 0.05), new RoundedBoxGeometry(0.58, 0.13, 0.28, 2, 0.04).translate(0.32, y + 0.02, 0.05)].map(g => onlyPos(g.toNonIndexed())));
    const dec = new Tri(false, true); const [a, b] = ROW(1), [c0, c1] = ROW(2);
    sidePatch(S, dec, -2.5, 2.25, 0.72, 1.02, { nz: 40, nt: 3, off: 0.004, uvFn: (z, t, sd) => { const u = (z + 2.5) / 4.8; return [sd > 0 ? 1 - u : u, a + 0.02 + t * (b - a - 0.04)]; } });
    surfPatch(S, dec, 1.5, 2.35, (z, t) => 7.4 + t * 7.2, { nz: 6, nt: 8, off: 0.004, sides: [1], uvFn: (z, t) => [t, 0.27 + (z - 1.5) / 0.85 * 0.2] });
    void c0; void c1;
    M.police.decal = dec.geometry();
  }
  M.van = carModel({ ...VAN }, { capRear: (j, y0) => (y0 < 0.47 ? PLASTIC : j >= 7 ? GLASS : PAINT) });
  M.truck = truckModel();
  M.bus = busModel();
  M.moto = motoModel();
  M.wheel = wheelGeo();
  return M;
}

// Caja de la camioneta: barandas, paredes interiores, piso y compuerta
function pickupBed(S, d, paint) {
  const g = []; const [z0, z1] = d.bed; const L = z1 - z0, zc = (z0 + z1) / 2; const fy = 0.98, top = S.belt(zc);
  const hw = S.hw(zc) * 0.93, t = 0.055;
  g.push(bx(hw * 2 - 0.02, 0.03, L, 0, fy, zc, A('#26282a', 0, 2)));
  for (const s of [1, -1]) { g.push(bx(t, top - fy, L, s * (hw - t / 2), (top + fy) / 2, zc, A('#2c2e30', 0, 2))); g.push(bx(t + 0.02, 0.03, L, s * (hw - t / 2), top + 0.012, zc, paint)); }
  g.push(bx(hw * 2, top - fy + 0.04, 0.05, 0, (top + fy) / 2, z1 - 0.02, paint));
  g.push(bx(hw * 2, top - fy, 0.04, 0, (top + fy) / 2, z0 + 0.05, A('#2c2e30', 0, 2)));
  return g;
}

// Camión liviano de reparto (cabina corta + caja térmica/furgón)
function truckModel() {
  const d = {
    zMin: 1.0, zMax: 3.4,
    top: [[1.0, 2.55], [2.7, 2.6], [3.02, 2.5], [3.3, 1.58], [3.4, 1.48]], belt: [[1.0, 1.55], [3.4, 1.48]],
    bottom: [[1.0, 0.78], [3.4, 0.72]], halfW: [[1.0, 1.04], [3.25, 1.08], [3.4, 1.02]],
    roofW: 0.98, roofDrop: 0.1, edgeX: 0.94, windshield: [3.0, 3.36], sideGlass: [2.05, 3.28], winInset: 0.96, archInner: 0.62,
    seams: [2.02], handles: [2.2], wheels: { r: 0.46, w: 0.3, x: 0.88, z: [2.6, 2.6] },
    hl: { len: 0.02, drop: 0.52, h: 0.18, xIn: 0.7, side: false }, grille: [[-0.62, 0.62, 0.95, 1.35], [-1.02, 1.02, 0.72, 0.86, PLASTIC]], plate: { f: 0.74 },
  };
  const cab = carModel(d, { capRear: () => PAINT });
  const g = [cab.body];
  const BOX = A('#eceae4', 0, 0);
  g.push(rbox(2.3, 2.35, 4.3, 0.06, 0, 2.16, -1.25, BOX));                 // caja
  g.push(bx(2.32, 0.08, 4.34, 0, 0.98, -1.25, A('#8e9296', 0, 3)));         // piso de caja
  g.push(bx(1.7, 0.3, 6.2, 0, 0.7, -0.1, DARKU));                            // chasis
  for (const s of [1, -1]) g.push(bx(0.05, 0.25, 2.6, s * 1.02, 0.62, -0.6, PLASTIC)); // defensas laterales
  g.push(bx(2.2, 0.16, 0.14, 0, 0.6, -3.38, PLASTIC));                       // paragolpes trasero
  g.push(bx(0.03, 2.2, 0.02, 0, 2.16, -3.411, SEAM));                        // junta de puertas traseras
  const tl = new Tri(false); for (const s of [1, -1]) capQuad(tl, -3.46, -1, s > 0 ? 0.7 : -1.0, s > 0 ? 1.0 : -0.7, 0.55, 0.7, null);
  const pl = new Tri(false, true); capQuad(pl, 3.4 + 0.012, 1, -0.2, 0.2, 0.74, 0.87, null, false, [[0, 0], [1, 0], [1, 1], [0, 1]]); capQuad(pl, -3.47, -1, -0.2, 0.2, 0.72, 0.85, null, false, [[1, 0], [0, 0], [0, 1], [1, 1]]);
  return { S: cab.S, body: mergeGeometries(g), hl: cab.hl, tl: tl.geometry(), plate: pl.geometry(), wheels: { r: 0.46, w: 0.32, pos: [[0.9, 2.6], [-0.9, 2.6], [0.86, -2.25], [-0.86, -2.25]] } };
}

// Colectivo urbano de piso alto (carrocería nacional sobre chasis de motor delantero)
function busModel() {
  const d = {
    zMin: -5.8, zMax: 5.8,
    top: [[-5.8, 2.98], [-5.64, 3.08], [5.45, 3.1], [5.8, 3.0]], belt: [[-5.8, 1.62], [5.8, 1.55]],
    bottom: [[-5.8, 0.52], [-5.5, 0.38], [5.5, 0.38], [5.8, 0.45]],
    halfW: [[-5.8, 1.19], [-5.66, 1.265], [5.6, 1.275], [5.8, 1.2]],
    roofW: 1.22, roofDrop: 0.4, edgeDrop: 0.1, edgeX: 0.95, winInset: 0.975, archInner: 0.6,
    wheels: { r: 0.5, w: 0.3, x: 1.0, z: [3.3, -2.6] },
  };
  const pil = []; for (let z = -5.35; z < 3.9; z += 1.42) pil.push([z, z + 0.12]);
  pil.push([3.95, 4.05]);
  d.breaks = [...pil.flat(), -5.45, 5.55, 0.1, 1.2, 3.95, 4.95];
  const S = new CarShape(d);
  const cls = (z, j) => {
    if (j <= 2) return DARKU;
    if (j <= 5) return PAINT;
    if (j === 6) return TRIM;
    if (j === 7) return z < -5.45 || z > 5.55 ? PAINT : pil.some(p => inR(z, p)) ? PILLAR : GLASS;
    return WHITE_FIX;
  };
  const capF = (j, y0, y1) => (j <= 2 ? PLASTIC : j === 8 ? AMBER : j >= 9 ? WHITE_FIX : (y0 >= 1.3 && j >= 5 && j <= 7) ? GLASS : PAINT);
  const capR = (j) => (j <= 2 ? PLASTIC : j === 7 ? GLASS : j >= 8 ? WHITE_FIX : PAINT);
  const body = bodyMesh(S, cls, capF, capR);
  // puertas (lado derecho = -x): delantera y central, vidriadas con marco
  for (const [z0, z1] of [[3.95, 4.95], [0.1, 1.2]]) {
    sidePatch(S, body, z0, z1, (z) => S.bot(z) + 0.1, 2.62, { nz: 2, nt: 6, off: 0.012, sides: [-1], attrs: TRIM });
    for (const [a, b] of [[z0 + 0.05, (z0 + z1) / 2 - 0.02], [(z0 + z1) / 2 + 0.02, z1 - 0.05]]) sidePatch(S, body, a, b, (z) => S.bot(z) + 0.2, 2.55, { nz: 1, nt: 6, off: 0.016, sides: [-1], attrs: GLASS });
  }
  capQuad(body, 5.8 + 0.004, 1, -0.035, 0.035, 1.33, 2.6, TRIM);
  capQuad(body, 5.8 + 0.004, 1, -0.45, 0.45, 0.5, 0.72, GRILLE);
  const parts = [body.geometry()];
  for (const s of [1, -1]) { parts.push(cylBetween([s * 1.2, 2.55, 5.55], [s * 1.5, 2.6, 5.95], 0.025, PLASTIC)); parts.push(rbox(0.1, 0.42, 0.2, 0.04, s * 1.5, 2.3, 5.98, PLASTIC)); }
  const hl = new Tri(false), tl = new Tri(false);
  capEdgeBand(S, hl, 5.8, 1, 0.75, 0.62, 0.84, null, { off: 0.006 });
  capEdgeBand(S, tl, -5.8, -1, 0.95, 0.75, 1.45, null, { off: 0.006 });
  const pl = new Tri(false, true);
  capQuad(pl, 5.8 + 0.01, 1, -0.2, 0.2, 0.9, 1.03, null, false, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  capQuad(pl, -5.8 - 0.01, -1, -0.2, 0.2, 0.62, 0.75, null, false, [[1, 0], [0, 0], [0, 1], [1, 1]]);
  return { S, body: mergeGeometries(parts), hl: hl.geometry(), tl: tl.geometry(), plate: pl.geometry(), wheels: { r: 0.5, w: 0.32, pos: [[1.0, 3.3], [-1.0, 3.3], [1.0, -2.6], [-1.0, -2.6]] } };
}

// Moto de baja cilindrada tipo "cub" (la más vista en Tucumán): escudo, túnel, asiento, tanque bajo el asiento
function motoModel() {
  const P = PAINT, g = [];
  const fork0 = [0, 0.29, 0.64], head = [0, 0.93, 0.44];
  for (const s of [1, -1]) g.push(cylBetween([s * 0.07, fork0[1], fork0[2]], [s * 0.06, head[1], head[2]], 0.022, CHROME));
  g.push(cylX(0.016, 0.68, 0, 1.0, 0.38, CHROME)); for (const s of [1, -1]) g.push(cylX(0.022, 0.12, s * 0.32, 1.0, 0.38, RUBBER));
  g.push(rbox(0.24, 0.17, 0.2, 0.06, 0, 0.95, 0.47, P));                      // cubremanubrio / óptica
  g.push(rbox(0.12, 0.05, 0.44, 0.02, 0, 0.6, 0.64, P, -0.25));               // guardabarros delantero
  g.push(rbox(0.46, 0.5, 0.07, 0.03, 0, 0.62, 0.3, P, -0.28));                 // escudo
  g.push(rbox(0.2, 0.1, 0.52, 0.04, 0, 0.4, 0.04, DARKU));                    // piso / túnel
  g.push(rbox(0.3, 0.26, 0.64, 0.08, 0, 0.62, -0.33, P));                     // carenado trasero
  g.push(rbox(0.28, 0.09, 0.62, 0.04, 0, 0.8, -0.27, A('#1b1b1c', 0, 2)));   // asiento
  g.push(rbox(0.16, 0.08, 0.2, 0.03, 0, 0.72, -0.68, P));                     // colín
  g.push(rbox(0.24, 0.24, 0.3, 0.05, 0, 0.34, -0.12, A('#4a4d50', 0, 3)));   // motor
  g.push(cylBetween([0.13, 0.28, 0.02], [0.16, 0.4, -0.62], 0.035, A('#2a2b2d', 0, 3)));
  for (const s of [1, -1]) g.push(cylBetween([s * 0.12, 0.33, -0.62], [s * 0.13, 0.74, -0.45], 0.02, CHROME));
  g.push(bx(0.02, 0.07, 0.5, -0.11, 0.33, -0.36, PLASTIC));
  const hl = rbox(0.1, 0.07, 0.03, 0.02, 0, 0.95, 0.58, PAINT), tl = rbox(0.1, 0.05, 0.02, 0.015, 0, 0.72, -0.785, PAINT);
  const box1 = paintAttrs(new RoundedBoxGeometry(0.44, 0.38, 0.42, 2, 0.04).translate(0, 1.06, -0.62), A('#c62828', 0, 0));
  return { body: mergeGeometries(g), hl: onlyPos(hl), tl: onlyPos(tl), wheels: { r: 0.29, w: 0.09, pos: [[0, 0.64], [0, -0.64]] }, deliveryBox: box1 };
}
