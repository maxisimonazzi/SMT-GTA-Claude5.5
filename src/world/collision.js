// Mundo de colisión estático 2D (plano XZ): paredes de edificios (segmentos), bordes de agua,
// límites del mapa, postes/troncos (círculos) y altura del suelo (vereda 0.15 m / calzada 0 m).
import { pointInRing, ringArea } from '../core/util.js';
import { SIDEWALK_Y } from './ground.js';

const CELL = 16;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);

export class CollisionWorld {
  constructor(map) {
    this.map = map;
    const segs = []; // ax, az, bx, bz, h, kind
    const addRing = (ring, h, kind) => { for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02) continue; segs.push(a[0], a[1], b[0], b[1], h, kind); } };
    for (const b of map.buildings) { if (b.minH > 2.5) continue; for (const r of b.rings) addRing(r, b.h, 0); }
    for (const a of map.areas) if (a.kind === 'water') for (const r of a.rings) addRing(r, 0.6, 1);
    const P = map.play; addRing([[P.minX, P.minZ], [P.maxX, P.minZ], [P.maxX, P.maxZ], [P.minX, P.maxZ]], 50, 2);
    this.seg = new Float32Array(segs); this.nseg = segs.length / 6;
    const cells = new Map();
    for (let s = 0; s < this.nseg; s++) {
      const o = s * 6; const x0 = Math.min(this.seg[o], this.seg[o + 2]), x1 = Math.max(this.seg[o], this.seg[o + 2]), z0 = Math.min(this.seg[o + 1], this.seg[o + 3]), z1 = Math.max(this.seg[o + 1], this.seg[o + 3]);
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = key(i, j); let a = cells.get(k); if (!a) { a = []; cells.set(k, a); } a.push(s); }
    }
    this.cells = new Map(); for (const [k, a] of cells) this.cells.set(k, Int32Array.from(a));
    // manzanas (altura de vereda)
    this.blocks = map.blocks.concat(map.ped); this.bcell = 60; this.bgrid = new Map();
    this.blocks.forEach((rings, i) => {
      const r = rings[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      rings.bb = [x0, z0, x1, z1];
      for (let a = Math.floor(x0 / this.bcell); a <= Math.floor(x1 / this.bcell); a++) for (let b = Math.floor(z0 / this.bcell); b <= Math.floor(z1 / this.bcell); b++) { const k = key(a, b); let l = this.bgrid.get(k); if (!l) { l = []; this.bgrid.set(k, l); } l.push(i); }
    });
    // círculos estáticos (troncos, columnas); se agregan desde afuera
    this.circles = []; this.ccell = new Map();
    this.q = [];
  }
  addCircle(x, z, r, kind = 0, ref = null) {
    const c = { x, z, r, kind, ref, alive: true }; this.circles.push(c);
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); let a = this.ccell.get(k); if (!a) { a = []; this.ccell.set(k, a); } a.push(c); return c;
  }
  // ¿El punto está sobre una manzana (vereda/plaza) y no sobre calzada?
  blockAt(x, z) {
    const l = this.bgrid.get(key(Math.floor(x / this.bcell), Math.floor(z / this.bcell))); if (!l) return -1;
    for (const i of l) { const rings = this.blocks[i]; const bb = rings.bb; if (x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (pointInRing(x, z, rings[0])) { let hole = false; for (let k = 1; k < rings.length; k++) if (pointInRing(x, z, rings[k])) { hole = true; break; } if (!hole) return i; } }
    return -1;
  }
  groundHeight(x, z) { return this.blockAt(x, z) >= 0 ? SIDEWALK_Y : 0; }
  // Contactos de un círculo contra paredes y círculos estáticos. Devuelve cantidad; datos en this.q (nx,nz,depth,px,pz,kind,ref)
  circleContacts(x, z, r, height = 1.0) {
    const out = this.q; out.length = 0;
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    const S = this.seg; const r2 = r * r; const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const a = this.cells.get(key(i, j));
      if (a) for (let n = 0; n < a.length; n++) {
        const s = a[n]; if (seen.has(s)) continue; seen.add(s);
        const o = s * 6; if (S[o + 4] < height * 0.3 && S[o + 5] !== 1) continue;
        const ax = S[o], az = S[o + 1], bx = S[o + 2], bz = S[o + 3];
        const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz;
        let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = ax + t * dx, pz = az + t * dz; const ex = x - px, ez = z - pz; const d2 = ex * ex + ez * ez;
        if (d2 < r2) {
          const d = Math.sqrt(d2) || 1e-6; let nx = ex / d, nz = ez / d;
          if (d2 < 1e-10) { nx = -dz; nz = dx; const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L; }
          out.push({ nx, nz, depth: r - d, px, pz, kind: S[o + 5], ref: null });
        }
      }
      const c = this.ccell.get(key(i, j));
      if (c) for (const k of c) {
        if (!k.alive) continue;
        const ex = x - k.x, ez = z - k.z; const rr = r + k.r; const d2 = ex * ex + ez * ez;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-6; out.push({ nx: ex / d, nz: ez / d, depth: rr - d, px: k.x + ex / d * k.r, pz: k.z + ez / d * k.r, kind: 10 + k.kind, ref: k }); }
      }
    }
    return out.length;
  }
  // Rayo 2D contra paredes de altura >= minH. Devuelve fracción t del primer impacto (1 si nada)
  raycast(x0, z0, x1, z1, minH = 0) {
    const S = this.seg; let best = 1; const seen = this._seen2 || (this._seen2 = new Set()); seen.clear();
    const dx = x1 - x0, dz = z1 - z0; const L = Math.hypot(dx, dz); const steps = Math.ceil(L / CELL) + 1;
    for (let k = 0; k <= steps; k++) {
      const cx = x0 + dx * k / steps, cz = z0 + dz * k / steps;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const a = this.cells.get(key(Math.floor(cx / CELL) + di, Math.floor(cz / CELL) + dj)); if (!a) continue;
        for (let n = 0; n < a.length; n++) {
          const s = a[n]; if (seen.has(s)) continue; seen.add(s);
          const o = s * 6; if (S[o + 4] < minH || S[o + 5] === 2) continue;
          const ax = S[o], az = S[o + 1], bx = S[o + 2], bz = S[o + 3];
          const sx = bx - ax, sz = bz - az; const den = dx * sz - dz * sx; if (Math.abs(den) < 1e-9) continue;
          const t = ((ax - x0) * sz - (az - z0) * sx) / den, u = ((ax - x0) * dz - (az - z0) * dx) / den;
          if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
        }
      }
    }
    return best;
  }
  // Punto dentro de un edificio (útil para spawns)
  insideBuilding(x, z, margin = 0.5) { return this.circleContacts(x, z, margin, 2) > 0; }
}

export function ringIsCCW(r) { return ringArea(r) > 0; }
