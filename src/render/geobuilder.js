// Acumulador de geometría indexada con atributos opcionales.
import * as THREE from 'three';

function disposeArray() { this.array = null; }

export class GeoBuilder {
  constructor(opts = {}) {
    this.pos = []; this.nor = []; this.uv = []; this.idx = [];
    this.col = opts.color ? [] : null;
    this.extra = {}; // nombre -> {size, data}
    for (const [name, size] of Object.entries(opts.extra || {})) this.extra[name] = { size, data: [] };
    this.n = 0;
  }
  vert(x, y, z, nx, ny, nz, u = 0, v = 0, color = null, ex = null) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    if (this.col) { if (color) this.col.push(color[0], color[1], color[2]); else this.col.push(1, 1, 1); }
    for (const name in this.extra) { const e = this.extra[name]; const vals = ex && ex[name]; for (let k = 0; k < e.size; k++) e.data.push(vals ? vals[k] : 0); }
    return this.n++;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  get empty() { return this.n === 0; }
  build(release = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    for (const name in this.extra) { const e = this.extra[name]; g.setAttribute(name, new THREE.Float32BufferAttribute(e.data, e.size)); }
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    // geometría estática: liberar la copia en RAM una vez subida a la GPU
    if (release) { for (const k in g.attributes) g.attributes[k].onUpload(disposeArray); g.index.onUpload(disposeArray); }
    this.pos = this.nor = this.uv = this.idx = this.col = null; this.extra = {};
    return g;
  }
}

// Triangula un polígono con huecos (anillos [[x,z],...]) como superficie horizontal mirando hacia arriba.
export function addHorizontalPolygon(gb, rings, y, uvScale = 1, color = null, ex = null, uvOffset = [0, 0]) {
  const contour = rings[0].map(p => new THREE.Vector2(p[0], p[1]));
  const holes = rings.slice(1).map(r => r.map(p => new THREE.Vector2(p[0], p[1])));
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { return; }
  const all = contour.concat(...holes);
  const base = gb.n;
  for (const p of all) gb.vert(p.x, y, p.y, 0, 1, 0, (p.x + uvOffset[0]) * uvScale, (p.y + uvOffset[1]) * uvScale, color, ex);
  for (const t of tris) {
    const a = all[t[0]], b = all[t[1]], c = all[t[2]];
    // orientación hacia +y: área firmada (x,z) negativa
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (cross < 0) gb.tri(base + t[0], base + t[1], base + t[2]); else gb.tri(base + t[0], base + t[2], base + t[1]);
  }
}
