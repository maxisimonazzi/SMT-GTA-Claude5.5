// Utilidades matemáticas y de geometría 2D (plano XZ). Convenciones:
//  x = este, z = sur, y = arriba. Rumbo h: adelante = (sin h, cos h); rotation.y = h.
//  Derecha = (−cos h, sin h). Girar a la derecha = h disminuye.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export function wrapAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
export function angleLerp(a, b, t) { return a + wrapAngle(b - a) * t; }
export function damp(current, target, lambda, dt) { return lerp(current, target, 1 - Math.exp(-lambda * dt)); }
export function dampAngle(current, target, lambda, dt) { return current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt)); }

export function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function hash2(x, z) {
  let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0;
}
export const rand = Math.random;
export const randRange = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function ringArea(r) { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function ringCentroid(r) { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; }
export function pointInRing(x, z, r) {
  let ins = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if (((a[1] > z) !== (b[1] > z)) && (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])) ins = !ins;
  }
  return ins;
}
export function pointInPoly(x, z, rings) { if (!pointInRing(x, z, rings[0])) return false; for (let i = 1; i < rings.length; i++) if (pointInRing(x, z, rings[i])) return false; return true; }
export function segDist2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz || 1e-12;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - ax - t * dx, ez = pz - az - t * dz; return ex * ex + ez * ez;
}
export function closestOnSeg(px, pz, ax, az, bx, bz, out) {
  const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz || 1e-12;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  out[0] = ax + t * dx; out[1] = az + t * dz; out[2] = t; return out;
}
// Intersección de segmento p->q con segmento a->b; devuelve t en [0,1] sobre p->q o -1
export function segSegT(px, pz, qx, qz, ax, az, bx, bz) {
  const rx = qx - px, rz = qz - pz, sx = bx - ax, sz = bz - az;
  const den = rx * sz - rz * sx; if (Math.abs(den) < 1e-12) return -1;
  const t = ((ax - px) * sz - (az - pz) * sx) / den, u = ((ax - px) * rz - (az - pz) * rx) / den;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? t : -1;
}

// Polilínea con longitudes acumuladas: muestreo por distancia
export class Polyline {
  constructor(pts) {
    this.pts = pts; const n = pts.length; this.cum = new Float32Array(n);
    for (let i = 1; i < n; i++) this.cum[i] = this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    this.length = this.cum[n - 1];
  }
  // escribe en out: [x, z, dirx, dirz]
  sample(s, out) {
    const pts = this.pts, cum = this.cum, n = pts.length;
    if (s <= 0) { const dx = pts[1][0] - pts[0][0], dz = pts[1][1] - pts[0][1], L = Math.hypot(dx, dz) || 1; out[0] = pts[0][0] + dx / L * s; out[1] = pts[0][1] + dz / L * s; out[2] = dx / L; out[3] = dz / L; return out; }
    if (s >= this.length) { const a = pts[n - 2], b = pts[n - 1]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; const e = s - this.length; out[0] = b[0] + dx / L * e; out[1] = b[1] + dz / L * e; out[2] = dx / L; out[3] = dz / L; return out; }
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi]; const L = cum[hi] - cum[lo] || 1e-9; const t = (s - cum[lo]) / L;
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = (b[0] - a[0]) / L; out[3] = (b[1] - a[1]) / L; return out;
  }
  // proyección de un punto: devuelve s y distancia al cuadrado
  project(x, z) {
    const pts = this.pts; let best = 1e18, bs = 0; const tmp = [0, 0, 0];
    for (let i = 1; i < pts.length; i++) {
      closestOnSeg(x, z, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], tmp);
      const d = (tmp[0] - x) ** 2 + (tmp[1] - z) ** 2;
      if (d < best) { best = d; bs = this.cum[i - 1] + tmp[2] * (this.cum[i] - this.cum[i - 1]); }
    }
    return { s: bs, d2: best };
  }
}

// Grilla espacial genérica para objetos dinámicos (se reconstruye por frame)
export class SpatialHash {
  constructor(cell = 12) { this.cell = cell; this.map = new Map(); }
  clear() { this.map.clear(); }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  insert(obj, x, z) { const k = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)); let a = this.map.get(k); if (!a) { a = []; this.map.set(k, a); } a.push(obj); }
  query(x, z, r, out) {
    out.length = 0; const c = this.cell;
    const i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.map.get(this.key(i, j)); if (a) for (let k = 0; k < a.length; k++) out.push(a[k]); }
    return out;
  }
}

export function formatMoney(v) { return '$' + Math.round(v).toLocaleString('es-AR'); }
export function formatTime(s) { s = Math.max(0, s); const m = Math.floor(s / 60), r = Math.floor(s % 60); return m + ':' + String(r).padStart(2, '0'); }
