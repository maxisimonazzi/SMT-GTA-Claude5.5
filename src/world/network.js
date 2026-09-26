// Red vial dirigida (a partir del grafo OSM): carriles, sentidos únicos, semáforos y ruteo A*.
import { Polyline, closestOnSeg, wrapAngle } from '../core/util.js';

export class RoadNetwork {
  constructor(map) {
    this.map = map;
    this.nodes = map.nodes.map((n, i) => ({ ...n, i, out: [], inc: [], deg: 0 }));
    this.edges = map.edges.map((e, i) => {
      const poly = new Polyline(e.pts);
      return { ...e, i, poly, len: poly.length, pts: e.pts };
    });
    // arreglar referencias en map.edges para que buildMarkings pueda usar los mismos objetos
    map.edges.forEach((e, i) => { e.len = this.edges[i].len; e.i = i; });
    for (const e of this.edges) {
      const A = this.nodes[e.a], B = this.nodes[e.b];
      A.deg++; B.deg++;
      A.out.push({ e, dir: 1 }); B.inc.push({ e, dir: 1 });
      if (!e.oneway) { B.out.push({ e, dir: -1 }); A.inc.push({ e, dir: -1 }); }
    }
    this.jr = new Float32Array(this.nodes.length);
    for (const n of this.nodes) {
      let w = 0; const seen = new Set();
      for (const l of n.out.concat(n.inc)) { if (seen.has(l.e)) continue; seen.add(l.e); w = Math.max(w, l.e.width); }
      this.jr[n.i] = n.deg >= 3 ? Math.min(15, Math.max(4.5, w / 2 + 1.6)) : (n.deg === 2 ? 0 : 2);
    }
    // grilla espacial de segmentos de aristas
    this.cell = 40; this.grid = new Map();
    for (const e of this.edges) {
      const p = e.pts;
      for (let k = 1; k < p.length; k++) {
        const x0 = Math.min(p[k - 1][0], p[k][0]), x1 = Math.max(p[k - 1][0], p[k][0]), z0 = Math.min(p[k - 1][1], p[k][1]), z1 = Math.max(p[k - 1][1], p[k][1]);
        for (let i = Math.floor(x0 / this.cell); i <= Math.floor(x1 / this.cell); i++) for (let j = Math.floor(z0 / this.cell); j <= Math.floor(z1 / this.cell); j++) {
          const key = i + ',' + j; let a = this.grid.get(key); if (!a) { a = []; this.grid.set(key, a); } a.push(e.i * 1000 + k);
        }
      }
    }
  }
  edgeLen(e) { return e.len; }
  degree(n) { return this.nodes[n].deg; }
  junctionRadius(n) { return this.jr[n]; }
  laneCount(e, dir) { return dir > 0 ? e.lanesF : e.lanesB; }
  // Desplazamiento lateral (positivo = derecha según el sentido de marcha) del centro del carril
  laneOffset(e, dir, lane) {
    const W = e.width;
    if (e.oneway) { const n = Math.max(1, e.lanesF); const lw = (W - e.parkL) / n; return -W / 2 + e.parkL + lw * (lane + 0.5); }
    const n = Math.max(1, dir > 0 ? e.lanesF : e.lanesB); const lw = (W / 2) / n; return lw * (lane + 0.5);
  }
  // Muestra posición en arista según sentido de marcha; out = [x, z, dx, dz]
  sample(e, dir, s, lateral, out) {
    if (dir > 0) e.poly.sample(s, out); else { e.poly.sample(e.len - s, out); out[2] = -out[2]; out[3] = -out[3]; }
    if (lateral) { out[0] += -out[3] * lateral; out[1] += out[2] * lateral; }
    return out;
  }
  endNode(e, dir) { return dir > 0 ? e.b : e.a; }
  startNode(e, dir) { return dir > 0 ? e.a : e.b; }
  // Dirección de llegada al nodo final (vector unitario)
  arriveDir(e, dir) { const p = e.pts, n = p.length; if (dir > 0) return norm(p[n - 1][0] - p[n - 2][0], p[n - 1][1] - p[n - 2][1]); return norm(p[0][0] - p[1][0], p[0][1] - p[1][1]); }
  departDir(e, dir) { const p = e.pts, n = p.length; if (dir > 0) return norm(p[1][0] - p[0][0], p[1][1] - p[0][1]); return norm(p[n - 2][0] - p[n - 1][0], p[n - 2][1] - p[n - 1][1]); }
  nextOptions(e, dir) {
    const node = this.nodes[this.endNode(e, dir)];
    const opts = node.out.filter(o => !(o.e === e && o.dir === -dir));
    if (!opts.length) return node.out.slice(); // callejón sin salida: permitir vuelta en U
    return opts;
  }
  // Giro relativo: <0 izquierda, >0 derecha (radianes)
  turnAngle(e1, d1, e2, d2) {
    const a = this.arriveDir(e1, d1), b = this.departDir(e2, d2);
    const ha = Math.atan2(a[0], a[1]), hb = Math.atan2(b[0], b[1]);
    return -wrapAngle(hb - ha); // girar a la derecha = rumbo disminuye
  }
  nearestEdge(x, z, maxDist = 60, filter = null) {
    const c = this.cell; const r = Math.ceil(maxDist / c); const ci = Math.floor(x / c), cj = Math.floor(z / c);
    let best = null, bd = maxDist * maxDist; const tmp = [0, 0, 0]; const seen = new Set();
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      const a = this.grid.get(i + ',' + j); if (!a) continue;
      for (const code of a) {
        if (seen.has(code)) continue; seen.add(code);
        const e = this.edges[Math.floor(code / 1000)], k = code % 1000; if (filter && !filter(e)) continue;
        const p0 = e.pts[k - 1], p1 = e.pts[k];
        closestOnSeg(x, z, p0[0], p0[1], p1[0], p1[1], tmp);
        const d = (tmp[0] - x) ** 2 + (tmp[1] - z) ** 2;
        if (d < bd) { bd = d; const s = e.poly.cum[k - 1] + tmp[2] * (e.poly.cum[k] - e.poly.cum[k - 1]); const dx = p1[0] - p0[0], dz = p1[1] - p0[1]; const side = (x - tmp[0]) * (-dz) + (z - tmp[1]) * dx; best = { e, s, d2: d, x: tmp[0], z: tmp[1], side: Math.sign(side) }; }
      }
    }
    return best;
  }
  // A* entre posiciones. Devuelve {steps:[{e,dir}], points:[[x,z]...], length} o null
  route(x0, z0, x1, z1, opts = {}) {
    const A = this.nearestEdge(x0, z0, 120), B = this.nearestEdge(x1, z1, 200);
    if (!A || !B) return null;
    const N = this.nodes.length;
    const g = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), cameDir = new Int8Array(N), cameEdge = new Int32Array(N).fill(-1);
    const heap = new MinHeap();
    const speedCost = (e) => e.len / (e.speed >= 50 ? 1.15 : e.speed <= 20 ? 0.6 : 1.0);
    const h = (n) => Math.hypot(this.nodes[n].x - B.x, this.nodes[n].z - B.z) / 1.15;
    // arranque: desde el punto sobre la arista A hacia sus extremos permitidos
    const startCost = (dir) => (dir > 0 ? (A.e.len - A.s) : A.s);
    for (const dir of [1, -1]) {
      if (dir < 0 && A.e.oneway && !opts.ignoreOneway) continue;
      const n = this.endNode(A.e, dir); const c = startCost(dir);
      if (c < g[n]) { g[n] = c; came[n] = -2; cameDir[n] = dir; cameEdge[n] = A.e.i; heap.push(n, c + h(n)); }
    }
    // metas: extremos de B desde los que se puede entrar hacia el punto
    const goal = new Map();
    for (const dir of [1, -1]) {
      if (dir < 0 && B.e.oneway && !opts.ignoreOneway) continue;
      const n = this.startNode(B.e, dir); goal.set(n, { dir, extra: dir > 0 ? B.s : B.e.len - B.s });
    }
    let bestGoal = -1, bestCost = Infinity;
    // caso misma arista
    if (A.e === B.e) {
      const dir = B.s >= A.s ? 1 : -1;
      if (!(dir < 0 && A.e.oneway) || opts.ignoreOneway) { return this._build([{ e: A.e, dir, from: A.s, to: B.s }], A, B); }
    }
    let iter = 0;
    while (heap.size && iter++ < 20000) {
      const [n, f] = heap.pop(); void f;
      if (goal.has(n)) { const c = g[n] + goal.get(n).extra; if (c < bestCost) { bestCost = c; bestGoal = n; } }
      if (g[n] + 0 > bestCost) break;
      for (const o of this.nodes[n].out) {
        if (o.dir < 0 && o.e.oneway && !opts.ignoreOneway) continue;
        const m = this.endNode(o.e, o.dir); const c = g[n] + speedCost(o.e);
        if (c < g[m]) { g[m] = c; came[m] = n; cameDir[m] = o.dir; cameEdge[m] = o.e.i; heap.push(m, c + h(m)); }
      }
    }
    if (bestGoal < 0) return null;
    const steps = []; let n = bestGoal;
    const gl = goal.get(bestGoal);
    steps.push({ e: B.e, dir: gl.dir, from: gl.dir > 0 ? 0 : B.e.len, to: B.s, last: true });
    while (came[n] !== -2 && came[n] >= 0) { const e = this.edges[cameEdge[n]]; steps.push({ e, dir: cameDir[n] }); n = came[n]; }
    if (came[n] === -2) { const e = this.edges[cameEdge[n]]; const dir = cameDir[n]; steps.push({ e, dir, from: A.s, to: dir > 0 ? e.len : 0, first: true }); }
    steps.reverse();
    return this._build(steps, A, B);
  }
  _build(steps, A, B) {
    const pts = []; let length = 0;
    for (const st of steps) {
      const e = st.e; const from = st.from ?? (st.dir > 0 ? 0 : e.len), to = st.to ?? (st.dir > 0 ? e.len : 0);
      const a = Math.min(from, to), b = Math.max(from, to);
      const seg = []; const tmp = [0, 0, 0, 0];
      seg.push(e.poly.sample(a, tmp).slice(0, 2));
      for (let k = 1; k < e.pts.length - 1; k++) if (e.poly.cum[k] > a && e.poly.cum[k] < b) seg.push(e.pts[k]);
      seg.push(e.poly.sample(b, tmp).slice(0, 2));
      if (from > to) seg.reverse();
      for (const p of seg) { if (pts.length) { const q = pts[pts.length - 1]; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < 0.2) continue; length += d; } pts.push([p[0], p[1]]); }
    }
    return { steps, points: pts, length, start: A, end: B };
  }
}
function norm(x, z) { const L = Math.hypot(x, z) || 1; return [x / L, z / L]; }

export class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) { const k = this.k, v = this.v; k.push(key); v.push(val); let i = k.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= v[i]) break; [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]]; i = p; } }
  pop() {
    const k = this.k, v = this.v; const top = [k[0], v[0]]; const lk = k.pop(), lv = v.pop();
    if (k.length) { k[0] = lk; v[0] = lv; let i = 0; for (; ;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < k.length && v[l] < v[m]) m = l; if (r < k.length && v[r] < v[m]) m = r; if (m === i) break; [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]]; i = m; } }
    return top;
  }
}

// Semáforos: controladores por grupo de nodos (esquinas de avenidas con cantero comparten ciclo)
export class SignalSystem {
  constructor(net, sigGroups) {
    this.net = net; this.t = 0; this.ctrl = [];
    this.nodeCtrl = new Int32Array(net.nodes.length).fill(-1);
    this.approach = new Map(); // key nodeIdx*8192*2 + edgeIdx*2 + (dir>0) -> phase (0/1)
    const GREEN = 14, YELLOW = 3, ALLRED = 2;
    this.cycle = 2 * (GREEN + YELLOW + ALLRED); this.G = GREEN; this.Y = YELLOW; this.R = ALLRED;
    sigGroups.forEach((members, gi) => {
      let axis = null;
      const c = { members, offset: Math.random() * this.cycle, axis: 0 };
      for (const n of members) {
        this.nodeCtrl[n] = gi;
        for (const inc of net.nodes[n].inc) {
          const d = net.arriveDir(inc.e, inc.dir); const ang = Math.atan2(d[0], d[1]);
          if (axis === null) axis = ang;
          let diff = Math.abs(wrapAngle(ang - axis)); if (diff > Math.PI / 2) diff = Math.PI - diff;
          this.approach.set(this.key(n, inc.e.i, inc.dir), diff < Math.PI / 4 ? 0 : 1);
        }
      }
      c.axis = axis || 0; this.ctrl.push(c);
    });
  }
  key(n, e, dir) { return (n * 8192 + e) * 2 + (dir > 0 ? 1 : 0); }
  update(dt) { this.t += dt; }
  // estado para un grupo de fase: 0 verde, 1 amarillo, 2 rojo
  phaseState(ci, phase) {
    const c = this.ctrl[ci]; const T = (this.t + c.offset) % this.cycle; const half = this.cycle / 2;
    const local = phase === 0 ? T : (T + half) % this.cycle;
    if (local < this.G) return 0; if (local < this.G + this.Y) return 1; return 2;
  }
  // Estado para quien llega al nodo n por la arista e en sentido dir; -1 si no hay semáforo
  stateFor(n, e, dir) {
    const ci = this.nodeCtrl[n]; if (ci < 0) return -1;
    const ph = this.approach.get(this.key(n, e.i, dir)); if (ph === undefined) return -1;
    return this.phaseState(ci, ph);
  }
  // Para peatones: ¿pueden cruzar la arista e en el nodo n? (autos de esa arista en rojo)
  pedCanCross(n, e) {
    const ci = this.nodeCtrl[n]; if (ci < 0) return true;
    let ph = this.approach.get(this.key(n, e.i, 1)); if (ph === undefined) ph = this.approach.get(this.key(n, e.i, -1));
    if (ph === undefined) { // arista saliente: usar la fase según su eje
      const d = this.net.departDir(e, e.a === n ? 1 : -1); const ang = Math.atan2(d[0], d[1]);
      let diff = Math.abs(wrapAngle(ang - this.ctrl[ci].axis)); if (diff > Math.PI / 2) diff = Math.PI - diff; ph = diff < Math.PI / 4 ? 0 : 1;
    }
    return this.phaseState(ci, ph) === 2;
  }
}
