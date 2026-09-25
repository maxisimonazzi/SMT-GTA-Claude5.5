// Generador de carrocerías por secciones (loft): la forma sale de curvas de perfil (techo, línea de cintura,
// piso, semiancho) evaluadas a lo largo del auto; cada sección es un medio anillo de 12 puntos
// (piso → zócalo → costado → hombro → ventanilla → techo) que se espeja en X. Los arcos de rueda se
// recortan levantando los puntos bajos. Todo el auto es una superficie analítica S(z, s), así que luces,
// calcos, burletes y patentes se generan como parches que siguen la chapa.
import * as THREE from 'three';

export const NR = 12; // puntos por medio anillo (s = 0 piso centro … s = 11 techo centro)
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Interpolación cúbica monótona (Fritsch–Carlson): pasa por los puntos sin sobrepasarse
export function smoothCurve(pts) {
  const n = pts.length; const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  if (n === 1) return () => ys[0];
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

export class CarShape {
  constructor(d) {
    this.d = d;
    this.top = smoothCurve(d.top); this.belt = smoothCurve(d.belt); this.bot = smoothCurve(d.bottom); this.hw = smoothCurve(d.halfW);
    this.rw = typeof d.roofW === 'number' ? () => d.roofW : smoothCurve(d.roofW);
    this.roofDrop = d.roofDrop ?? 0.075; this.edgeDrop = d.edgeDrop ?? 0.02; this.edgeX = d.edgeX ?? 0.84;
    this.winInset = d.winInset ?? 0.9; this.archInner = d.archInner ?? 0.7;
    this.arches = d.wheels.z.map(z => ({ z, R: d.wheels.r + (d.archGap ?? 0.055), yc: d.wheels.r }));
    this.cache = new Map();
  }
  ring(z) {
    const key = Math.round(z * 20000); const hit = this.cache.get(key); if (hit) return hit;
    const yb = this.bot(z), hw = this.hw(z);
    const ys = Math.min(this.belt(z), this.top(z) - 0.004), yt = Math.max(this.top(z), ys + 0.004);
    const g = yt - ys, k = smoothstep(0.03, 0.3, g), rw = Math.min(this.rw(z), hw * 0.93), L = ys - yb;
    const r = new Float64Array(NR * 2); const set = (i, x, y) => { r[i * 2] = x; r[i * 2 + 1] = y; };
    set(0, 0, yb); set(1, hw * 0.6, yb); set(2, hw * 0.9, yb);
    set(3, hw * 0.985, yb + Math.min(0.1, L * 0.2)); set(4, hw, yb + L * 0.45); set(5, hw * 0.99, yb + L * 0.8); set(6, hw * 0.955, ys);
    // invernadero (k = 1) o capó / baúl abombado (k = 0)
    set(7, lerp(hw * 0.93, hw * this.winInset, k), ys + lerp(0.012, 0.02, k));
    set(8, lerp(hw * 0.76, rw, k), lerp(ys + 0.55 * g, yt - this.roofDrop, k));
    set(9, lerp(hw * 0.52, rw * this.edgeX, k), lerp(ys + 0.84 * g, yt - this.edgeDrop, k));
    set(10, lerp(hw * 0.27, rw * 0.46, k), lerp(ys + 0.97 * g, yt - 0.004, k));
    set(11, 0, yt);
    for (const a of this.arches) { // pasarrueda
      const dz = z - a.z; if (Math.abs(dz) >= a.R) continue;
      const ya = a.yc + Math.sqrt(a.R * a.R - dz * dz);
      r[4] = hw * this.archInner; r[5] = Math.max(r[5], ya);
      r[7] = Math.max(r[7], ya + 0.006); r[9] = Math.max(r[9], ya + 0.035);
      r[11] = Math.max(r[11], r[9] + 0.02); r[13] = Math.max(r[13], r[11] + 0.01);
    }
    this.cache.set(key, r); return r;
  }
  // punto de la superficie; s fuera de [0, 11] se espeja al otro lado
  point(z, s) {
    let sg = 1; if (s < 0) { s = -s; sg = -1; } if (s > 11) { s = 22 - s; sg = -sg; }
    const r = this.ring(z); const j = Math.min(10, Math.floor(s)), f = s - j;
    return [sg * (r[j * 2] + (r[j * 2 + 2] - r[j * 2]) * f), r[j * 2 + 1] + (r[j * 2 + 3] - r[j * 2 + 1]) * f, z];
  }
  normal(z, s) {
    const e = 0.02, ez = 0.0012;
    const a = this.point(z, s - e), b = this.point(z, s + e), c = this.point(z - ez, s), d = this.point(z + ez, s);
    const T = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], U = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [T[1] * U[2] - T[2] * U[1], T[2] * U[0] - T[0] * U[2], T[0] * U[1] - T[1] * U[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1; return [n[0] / l, n[1] / l, n[2] / l];
  }
  // parámetro s donde el costado alcanza la altura y (entre zócalo y techo)
  sForY(z, y) {
    const r = this.ring(z);
    for (let j = 2; j < 11; j++) { const y0 = r[j * 2 + 1], y1 = r[j * 2 + 3]; if (y >= y0 && y <= y1 && y1 > y0 + 1e-6) return j + (y - y0) / (y1 - y0); }
    return y < r[5] ? 2 : 11;
  }
  stations() {
    const d = this.d, zs = [];
    for (let z = d.zMin; z < d.zMax; z += 0.12) zs.push(z);
    zs.push(d.zMax);
    for (const c of [d.top, d.belt, d.bottom, d.halfW]) for (const p of c) zs.push(p[0]);
    for (const e of [0.012, 0.03, 0.055, 0.085, 0.12, 0.17]) zs.push(d.zMin + e, d.zMax - e);
    for (const b of d.breaks || []) zs.push(b);
    for (const a of this.arches) {
      zs.push(a.z - a.R - 0.003, a.z + a.R + 0.003);
      for (let t = 0; t <= 14; t++) zs.push(a.z - (a.R - 0.003) * Math.cos(t / 14 * Math.PI));
    }
    zs.sort((a, b) => a - b); const out = [];
    for (const z of zs) { if (z < d.zMin - 1e-6 || z > d.zMax + 1e-6) continue; if (!out.length || z - out[out.length - 1] > 0.0025) out.push(z); }
    return out;
  }
}

// Acumulador de triángulos con atributos de color / pintura / material (+ uv opcional)
export class Tri {
  constructor(withColor = true, withUV = false) { this.P = []; this.N = []; this.C = []; this.K = []; this.M = []; this.U = []; this.withColor = withColor; this.withUV = withUV; }
  v(p, n, a, uv) {
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]);
    if (this.withColor) { this.C.push(a.c[0], a.c[1], a.c[2]); this.K.push(a.p); this.M.push(a.m); }
    if (this.withUV) this.U.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    if (this.withColor) { g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aPaint', new THREE.Float32BufferAttribute(this.K, 1)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 1)); }
    if (this.withUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    return g;
  }
}
const mir = (p) => [-p[0], p[1], p[2]];

// Carrocería completa: celdas clasificadas por (z centro, segmento) → {c, p, m} o null (hueco)
export function bodyMesh(shape, classify, capFront, capRear, out = new Tri()) {
  const zs = shape.stations(); const P = [], N = [];
  for (const z of zs) { const a = [], b = []; for (let j = 0; j < NR; j++) { a.push(shape.point(z, j)); b.push(shape.normal(z, j)); } P.push(a); N.push(b); }
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < NR - 1; j++) {
    const at = classify((zs[i] + zs[i + 1]) / 2, j); if (!at) continue;
    const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1];
    const na = N[i][j], nb = N[i + 1][j], nc = N[i + 1][j + 1], nd = N[i][j + 1];
    out.v(a, na, at); out.v(c, nc, at); out.v(b, nb, at); out.v(a, na, at); out.v(d, nd, at); out.v(c, nc, at);
    out.v(mir(a), mir(na), at); out.v(mir(b), mir(nb), at); out.v(mir(c), mir(nc), at); out.v(mir(a), mir(na), at); out.v(mir(c), mir(nc), at); out.v(mir(d), mir(nd), at);
  }
  const cap = (i, sg, cls) => {
    if (!cls) return; const row = P[i]; const n = [0, 0, sg];
    for (let j = 0; j < NR - 1; j++) {
      const at = cls(j, row[j][1], row[j + 1][1]); if (!at) continue;
      const R0 = row[j], R1 = row[j + 1], L0 = mir(R0), L1 = mir(R1);
      if (Math.abs(R1[1] - R0[1]) < 1e-5) continue;
      if (sg > 0) { out.v(L0, n, at); out.v(R0, n, at); out.v(R1, n, at); out.v(L0, n, at); out.v(R1, n, at); out.v(L1, n, at); }
      else { out.v(L0, n, at); out.v(R1, n, at); out.v(R0, n, at); out.v(L0, n, at); out.v(L1, n, at); out.v(R1, n, at); }
    }
  };
  cap(zs.length - 1, 1, capFront); cap(0, -1, capRear);
  return out;
}

// Parche que sigue la chapa. sAt(z, t) → s para t ∈ [0,1] a lo ancho; se genera en uno o ambos lados.
// uvFn(z, t, side) → [u, v]; off = separación sobre la superficie (m)
export function surfPatch(shape, out, z0, z1, sAt, { nz = 8, nt = 4, off = 0.004, attrs = null, sides = [1, -1], uvFn = null } = {}) {
  for (const sd of sides) {
    const G = [];
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + (z1 - z0) * iz / nz; const row = [];
      for (let it = 0; it <= nt; it++) {
        const t = it / nt, s = sAt(z, t); const p = shape.point(z, s), n = shape.normal(z, s);
        let q = [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off], nn = n;
        if (sd < 0) { q = mir(q); nn = mir(n); }
        row.push({ q, nn, uv: uvFn ? uvFn(z, t, sd) : null });
      }
      G.push(row);
    }
    for (let iz = 0; iz < nz; iz++) for (let it = 0; it < nt; it++) {
      const a = G[iz][it], b = G[iz + 1][it], c = G[iz + 1][it + 1], d = G[iz][it + 1];
      const tri = sd > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
      for (const v of tri) out.v(v.q, v.nn, attrs, v.uv);
    }
  }
  return out;
}
// Parche lateral entre dos alturas (funciones de z)
export function sidePatch(shape, out, z0, z1, yLo, yHi, opts = {}) {
  const lo = typeof yLo === 'function' ? yLo : () => yLo, hi = typeof yHi === 'function' ? yHi : () => yHi;
  return surfPatch(shape, out, z0, z1, (z, t) => shape.sForY(z, lo(z) + (hi(z) - lo(z)) * t), opts);
}
// Cuadrilátero plano sobre una tapa (frente sg=+1 / cola sg=-1): x0..x1, y0..y1; mirror = también en -x
export function capQuad(out, z, sg, x0, x1, y0, y1, attrs, mirror = false, uv = null) {
  const n = [0, 0, sg]; const quads = [[x0, x1]]; if (mirror) quads.push([-x1, -x0]);
  for (const [a, b] of quads) {
    const p = [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]];
    const u = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
    const idx = sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of idx) out.v(p[i], n, attrs, u[i]);
  }
  return out;
}
// Franja de tapa que sigue el borde del auto: de x = xIn hasta el borde (menos margen) entre y0 e y1
export function capEdgeBand(shape, out, zEnd, sg, xIn, y0, y1, attrs, { margin = 0.012, steps = 4, off = 0.006 } = {}) {
  const n = [0, 0, sg]; const z = zEnd + sg * off;
  const edgeX = (y) => shape.point(zEnd, shape.sForY(zEnd, y))[0] - margin;
  for (const side of [1, -1]) {
    for (let i = 0; i < steps; i++) {
      const ya = y0 + (y1 - y0) * i / steps, yb = y0 + (y1 - y0) * (i + 1) / steps;
      const xa = Math.max(xIn, edgeX(ya)), xb = Math.max(xIn, edgeX(yb));
      let p = [[xIn, ya, z], [xa, ya, z], [xb, yb, z], [xIn, yb, z]];
      if (side < 0) p = p.map(mir);
      const ccw = (sg > 0) === (side > 0);
      const idx = ccw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const k of idx) out.v(p[k], n, attrs);
    }
  }
  return out;
}
