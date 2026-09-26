// =============================================================================
//  build-map.mjs — Genera dist/map-data.js a partir de datos reales:
//   * OpenStreetMap (calles, sentidos de circulación, semáforos, plazas, edificios con nombre/altura)
//   * Microsoft Global ML Building Footprints (huellas de edificios, sin alturas)
//   * Terrarium DEM (AWS Open Data / Mapzen) para la Sierra de San Javier y el Aconquija
//  Uso:  node tools/build-map.mjs
// =============================================================================
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PNG } from 'pngjs';
import ClipperLib from 'clipper-lib';
import { PLAZA_DEFS, buildPlaza, genericPlazaDef, PAVE_MATS, FEAT_KINDS } from './plazas.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const RAW = path.join(HERE, 'raw');
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// ---------------------------------------------------------------------------
// Proyección local: origen en el centro de Plaza Independencia. x = este, z = sur (metros)
// ---------------------------------------------------------------------------
const ORIGIN = { lat: -26.83049, lon: -65.20386 };
const KX = 111320 * Math.cos(ORIGIN.lat * Math.PI / 180);
const KY = 110574;
const proj = (lon, lat) => [(lon - ORIGIN.lon) * KX, -(lat - ORIGIN.lat) * KY];

const PLAY = { minX: -1650, maxX: 2700, minZ: -1750, maxZ: 1700 };
const WORLD = { minX: -1950, maxX: 3000, minZ: -2050, maxZ: 2000 };
const inRect = (p, r, m = 0) => p[0] >= r.minX - m && p[0] <= r.maxX + m && p[1] >= r.minZ - m && p[1] <= r.maxZ + m;

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, z) { let h = Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663); h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); return (h ^ (h >>> 15)) >>> 0; }
const SC = 100; // Clipper trabaja en enteros (cm)
const toPath = pts => pts.map(p => ({ X: Math.round(p[0] * SC), Y: Math.round(p[1] * SC) }));
const fromPath = path => path.map(p => [p.X / SC, p.Y / SC]);
// Anillo cerrado con orientación positiva (necesario para ClipperOffset)
const toPathPos = ring => { const p = toPath(ring); if (!ClipperLib.Clipper.Orientation(p)) p.reverse(); return p; };
const C = ClipperLib;
function clip(subj, clipP, type, fill = C.PolyFillType.pftNonZero) {
  const c = new C.Clipper();
  c.AddPaths(subj, C.PolyType.ptSubject, true);
  if (clipP && clipP.length) c.AddPaths(clipP, C.PolyType.ptClip, true);
  const out = new C.Paths();
  c.Execute(type, out, fill, fill);
  return out;
}
function clipTree(subj, clipP, type) {
  const c = new C.Clipper();
  c.AddPaths(subj, C.PolyType.ptSubject, true);
  if (clipP && clipP.length) c.AddPaths(clipP, C.PolyType.ptClip, true);
  const tree = new C.PolyTree();
  c.Execute(type, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return C.JS.PolyTreeToExPolygons(tree);
}
const union = paths => clip(paths, null, C.ClipType.ctUnion);
function offset(paths, delta, join = C.JoinType.jtMiter, end = C.EndType.etClosedPolygon) {
  const co = new C.ClipperOffset(2.5, 0.2 * SC);
  co.AddPaths(paths, join, end);
  const out = new C.Paths();
  co.Execute(out, delta * SC);
  return out;
}
const rectPath = (x0, z0, x1, z1) => toPath([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
const pathArea = p => Math.abs(C.Clipper.Area(p)) / (SC * SC);
function ringArea(r) { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function ringCentroid(r) { let x = 0, z = 0; for (const p of r) { x += p[0]; z += p[1]; } return [x / r.length, z / r.length]; }
function simplifyRing(r, tol = 0.25) {
  // Douglas–Peucker en anillo cerrado + remoción de colineales
  if (r.length <= 4) return r;
  const dp = (pts) => {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1];
    let md = 0, mi = 0; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-9;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) return dp(pts.slice(0, mi + 1)).slice(0, -1).concat(dp(pts.slice(mi)));
    return [a, b];
  };
  // arrancar desde el punto más lejano al primero para estabilidad
  let far = 0, fd = 0; for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > fd) { fd = d; far = i; } }
  const A = dp(r.slice(0, far + 1)), B = dp(r.slice(far).concat([r[0]]));
  const out = A.slice(0, -1).concat(B.slice(0, -1));
  return out.length >= 3 ? out : r;
}
const q1 = v => Math.round(v * 10); // decímetros

// Troceo espacial para operaciones de recorte
const CH = 250;
const chunkKey = (x, z) => `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
function bucket(items, getC) { const m = new Map(); for (const it of items) { const c = getC(it); const k = chunkKey(c[0], c[1]); if (!m.has(k)) m.set(k, []); m.get(k).push(it); } return m; }
function pathsInRect(paths, x0, z0, x1, z1) { return clip(paths, [rectPath(x0, z0, x1, z1)], C.ClipType.ctIntersection); }
// Caché espacial de dos niveles (tiles de 1 km -> chunks de 250 m) para recortes rápidos
class RegionCache {
  constructor(paths, margin = 40) { this.paths = paths; this.m = margin; this.tiles = new Map(); this.chunks = new Map(); }
  tile(tx, tz) {
    const k = tx + ',' + tz; if (this.tiles.has(k)) return this.tiles.get(k);
    const T = CH * 4, m = this.m + 5;
    const v = pathsInRect(this.paths, tx * T - m, tz * T - m, (tx + 1) * T + m, (tz + 1) * T + m); this.tiles.set(k, v); return v;
  }
  chunk(cx, cz) {
    const k = cx + ',' + cz; if (this.chunks.has(k)) return this.chunks.get(k);
    const tp = this.tile(Math.floor(cx / 4), Math.floor(cz / 4));
    const v = tp.length ? pathsInRect(tp, cx * CH - this.m, cz * CH - this.m, (cx + 1) * CH + this.m, (cz + 1) * CH + this.m) : [];
    this.chunks.set(k, v); return v;
  }
  // polígonos que cubren el bbox (piezas por chunk, recortadas a su chunk exacto para evitar solapes)
  get(x0, z0, x1, z1) {
    const out = [];
    for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) for (let cz = Math.floor(z0 / CH); cz <= Math.floor(z1 / CH); cz++) {
      const k = 'x' + cx + ',' + cz;
      if (!this.chunks.has(k)) this.chunks.set(k, pathsInRect(this.chunk(cx, cz), cx * CH, cz * CH, (cx + 1) * CH, (cz + 1) * CH));
      out.push(...this.chunks.get(k));
    }
    return out;
  }
}
// Índice espacial simple de polígonos para consultas punto-en-polígono
class PathIndex {
  constructor(paths, cell = 50) {
    this.cell = cell; this.map = new Map(); this.paths = paths;
    paths.forEach((p, i) => {
      let x0 = 1e18, z0 = 1e18, x1 = -1e18, z1 = -1e18; for (const q of p) { x0 = Math.min(x0, q.X); x1 = Math.max(x1, q.X); z0 = Math.min(z0, q.Y); z1 = Math.max(z1, q.Y); }
      const c = cell * SC;
      for (let a = Math.floor(x0 / c); a <= Math.floor(x1 / c); a++) for (let b = Math.floor(z0 / c); b <= Math.floor(z1 / c); b++) { const k = a + ',' + b; if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(i); }
    });
  }
  contains(x, z) {
    const list = this.map.get(Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell)); if (!list) return false;
    const pt = { X: Math.round(x * SC), Y: Math.round(z * SC) }; let inside = 0;
    for (const i of list) { const p = this.paths[i]; if (C.Clipper.PointInPolygon(pt, p) !== 0) inside += (C.Clipper.Orientation(p) ? 1 : -1); }
    return inside > 0;
  }
}


// ---------------------------------------------------------------------------
// 1) Carga OSM
// ---------------------------------------------------------------------------
const osm = JSON.parse(fs.readFileSync(path.join(RAW, 'osm.json'), 'utf8'));
const nodes = new Map(), ways = new Map(), rels = [];
for (const e of osm.elements) {
  if (e.type === 'node') { const prev = nodes.get(e.id); if (!prev || !prev.tags) nodes.set(e.id, e); }
  else if (e.type === 'way') ways.set(e.id, e);
  else if (e.type === 'relation') rels.push(e);
}
const P = new Map(); // proyección cacheada de nodos
for (const [id, n] of nodes) P.set(id, proj(n.lon, n.lat));
log('OSM', nodes.size, 'nodos', ways.size, 'ways', rels.length, 'relations');

// ---------------------------------------------------------------------------
// 2) Calles
// ---------------------------------------------------------------------------
const ROAD = {
  motorway: { lanes1: 2, lanes2: 2, lw: 3.6, sp: 80, sw: 0, rank: 7 },
  trunk: { lanes1: 3, lanes2: 2, lw: 3.3, sp: 70, sw: 3.5, rank: 6 },
  primary: { lanes1: 3, lanes2: 2, lw: 3.2, sp: 60, sw: 3.5, rank: 5 },
  secondary: { lanes1: 3, lanes2: 2, lw: 3.1, sp: 50, sw: 3.2, rank: 4 },
  tertiary: { lanes1: 2, lanes2: 1, lw: 3.1, sp: 40, sw: 2.8, rank: 3, park: 2.6 },
  unclassified: { lanes1: 2, lanes2: 1, lw: 3.0, sp: 40, sw: 2.8, rank: 2 },
  residential: { lanes1: 2, lanes2: 1, lw: 3.0, sp: 40, sw: 2.8, rank: 2, park: 2.4 },
  road: { lanes1: 2, lanes2: 1, lw: 3.0, sp: 40, sw: 2.8, rank: 2 },
  living_street: { lanes1: 1, lanes2: 1, lw: 3.4, sp: 20, sw: 2.8, rank: 1, park: 0 },
  motorway_link: { lanes1: 1, lanes2: 1, lw: 4.5, sp: 50, sw: 0, rank: 4 },
  trunk_link: { lanes1: 1, lanes2: 1, lw: 4.5, sp: 40, sw: 0, rank: 4 },
  primary_link: { lanes1: 1, lanes2: 1, lw: 4.5, sp: 40, sw: 2, rank: 4 },
  secondary_link: { lanes1: 1, lanes2: 1, lw: 4.5, sp: 40, sw: 2, rank: 3 },
  tertiary_link: { lanes1: 1, lanes2: 1, lw: 4.2, sp: 30, sw: 2, rank: 3 },
};
const PED_TYPES = new Set(['pedestrian']);
const TYPE_LIST = Object.keys(ROAD).concat(['pedestrian']);

const roads = []; // {id, type, name, oneway, lanesF, lanesB, width, parkL, parkR, speed, nodeIds, pts}
for (const w of ways.values()) {
  const t = w.tags; if (!t || !t.highway) continue;
  const hw = t.highway;
  if (!(hw in ROAD) && !PED_TYPES.has(hw)) continue;
  if (t.area === 'yes') continue;
  if (t.access === 'no' && hw !== 'pedestrian') continue;
  const pts = w.nodes.map(id => P.get(id)).filter(Boolean);
  if (pts.length < 2) continue;
  if (!pts.some(p => inRect(p, WORLD, 150))) continue;
  const isPed = PED_TYPES.has(hw);
  let oneway = 0;
  if (!isPed) {
    if (['yes', 'true', '1'].includes(t.oneway) || t.junction === 'roundabout' || t.junction === 'circular' || (hw === 'motorway' && t.oneway !== 'no')) oneway = 1;
    else if (t.oneway === '-1' || t.oneway === 'reverse') oneway = -1;
  }
  const R = ROAD[hw] || { lanes1: 1, lanes2: 1, lw: 3.0, sp: 10, sw: 2.8, rank: 0 };
  let lanes = parseInt(t.lanes) || 0;
  let lanesF, lanesB;
  if (isPed) { lanesF = lanesB = 0; }
  else if (oneway) { lanesF = lanes || R.lanes1; if (lanesF > 5) lanesF = 5; lanesB = 0; }
  else {
    const lf = parseInt(t['lanes:forward']), lb = parseInt(t['lanes:backward']);
    if (lf && lb) { lanesF = lf; lanesB = lb; }
    else if (lanes >= 2) { lanesF = Math.ceil(lanes / 2); lanesB = Math.floor(lanes / 2); }
    else { lanesF = lanesB = R.lanes2; }
  }
  // Estacionamiento: en calles de una mano, sobre la izquierda (práctica habitual en Argentina)
  let parkL = 0, parkR = 0;
  if (!isPed && oneway && R.park && lanesF <= 3) parkL = R.park;
  let width;
  const tw = parseFloat(t.width);
  if (isPed) width = 7.0;
  else if (tw && tw > 3 && tw < 40) width = tw;
  else width = (lanesF + lanesB) * R.lw + parkL + parkR;
  if (!isPed && !oneway && width < 7.5) width = 7.5;
  let speed = parseInt(t.maxspeed) || R.sp;
  if (oneway === -1) { pts.reverse(); w.nodes = w.nodes.slice().reverse(); oneway = 1; }
  roads.push({
    id: w.id, type: hw, typeIdx: TYPE_LIST.indexOf(hw), name: t.name || '', ped: isPed, oneway, lanesF, lanesB,
    width, sw: R.sw, parkL, speed, rank: R.rank, nodeIds: w.nodes.filter(id => P.has(id)), pts,
    bridge: t.bridge && t.bridge !== 'no', layer: parseInt(t.layer) || 0,
  });
}
log('calles', roads.length, '(peatonales:', roads.filter(r => r.ped).length + ')');

// ---------------------------------------------------------------------------
// 3) Grafo vial (para IA de tránsito, GPS y misiones)
// ---------------------------------------------------------------------------
const drivable = roads.filter(r => !r.ped);
const useCount = new Map();
for (const r of drivable) {
  r.nodeIds.forEach((id, i) => {
    const inc = (i === 0 || i === r.nodeIds.length - 1) ? 2 : 1;
    useCount.set(id, (useCount.get(id) || 0) + inc);
  });
}
const gNodes = []; const gNodeIdx = new Map();
function gNode(id) {
  if (gNodeIdx.has(id)) return gNodeIdx.get(id);
  const p = P.get(id); const i = gNodes.length;
  gNodes.push({ id, x: p[0], z: p[1], signal: false, edges: [] });
  gNodeIdx.set(id, i); return i;
}
const gEdges = [];
for (const r of drivable) {
  let start = 0;
  for (let i = 1; i < r.nodeIds.length; i++) {
    const id = r.nodeIds[i];
    if (i === r.nodeIds.length - 1 || (useCount.get(id) || 0) >= 2) {
      const ids = r.nodeIds.slice(start, i + 1);
      const pts = ids.map(k => P.get(k));
      let len = 0; for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      if (len > 0.5 && pts.some(p => inRect(p, WORLD, 60))) {
        const a = gNode(ids[0]), b = gNode(ids[ids.length - 1]);
        if (a !== b) {
          const e = { a, b, pts, len, road: r };
          gEdges.push(e);
        }
      }
      start = i;
    }
  }
}
// Semáforos: nodo con highway=traffic_signals -> nodo de grafo más cercano sobre la misma vía (<= 35 m)
let sigCount = 0;
const wayOfNode = new Map();
for (const r of drivable) for (const id of r.nodeIds) { if (!wayOfNode.has(id)) wayOfNode.set(id, []); wayOfNode.get(id).push(r); }
for (const n of nodes.values()) {
  if (!n.tags || n.tags.highway !== 'traffic_signals') continue;
  const p = P.get(n.id); if (!inRect(p, WORLD, 50)) continue;
  if (gNodeIdx.has(n.id)) { gNodes[gNodeIdx.get(n.id)].signal = true; sigCount++; continue; }
  // buscar a lo largo de las vías que contienen el nodo
  let best = -1, bd = 36;
  for (const r of wayOfNode.get(n.id) || []) {
    const k = r.nodeIds.indexOf(n.id);
    for (const dir of [1, -1]) {
      let d = 0;
      for (let j = k + dir; j >= 0 && j < r.nodeIds.length; j += dir) {
        const a = P.get(r.nodeIds[j - dir]), b = P.get(r.nodeIds[j]);
        d += Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > bd) break;
        if (gNodeIdx.has(r.nodeIds[j]) && (useCount.get(r.nodeIds[j]) || 0) >= 3) { if (d < bd) { bd = d; best = gNodeIdx.get(r.nodeIds[j]); } break; }
      }
    }
  }
  if (best < 0) { // fallback euclídeo
    for (let i = 0; i < gNodes.length; i++) { const g = gNodes[i]; const d = Math.hypot(g.x - p[0], g.z - p[1]); if (d < bd && (useCount.get(g.id) || 0) >= 3) { bd = d; best = i; } }
  }
  if (best >= 0) { gNodes[best].signal = true; sigCount++; }
}
// Agrupar nodos semaforizados cercanos (avenidas de doble mano con cantero) en un mismo controlador
const sigGroups = []; const sigGroupOf = new Int32Array(gNodes.length).fill(-1);
for (let i = 0; i < gNodes.length; i++) {
  if (!gNodes[i].signal || sigGroupOf[i] >= 0) continue;
  const g = sigGroups.length; const stack = [i]; sigGroupOf[i] = g; const members = [];
  while (stack.length) {
    const k = stack.pop(); members.push(k);
    for (let j = 0; j < gNodes.length; j++) if (gNodes[j].signal && sigGroupOf[j] < 0 && Math.hypot(gNodes[j].x - gNodes[k].x, gNodes[j].z - gNodes[k].z) < 32) { sigGroupOf[j] = g; stack.push(j); }
  }
  sigGroups.push(members);
}
log('grafo', gNodes.length, 'nodos', gEdges.length, 'aristas; semáforos', sigCount, 'grupos', sigGroups.length);

// ---------------------------------------------------------------------------
// 4) Superficie de calzada (Clipper): unión de franjas + esquinas redondeadas
// ---------------------------------------------------------------------------
function stripPolys(list) {
  const out = [];
  for (const r of list) {
    const pts = r.pts.filter(p => inRect(p, WORLD, 200));
    if (pts.length < 2) continue;
    const co = new C.ClipperOffset(2, 0.15 * SC);
    co.AddPath(toPath(pts), C.JoinType.jtRound, C.EndType.etOpenRound);
    const sol = new C.Paths(); co.Execute(sol, (r.width / 2) * SC);
    out.push(...sol);
  }
  return out;
}
const worldRect = [rectPath(WORLD.minX, WORLD.minZ, WORLD.maxX, WORLD.maxZ)];
let carArea = union(stripPolys(drivable));
carArea = offset(offset(carArea, 2.2, C.JoinType.jtRound), -2.2, C.JoinType.jtRound); // cierre -> cordones redondeados
carArea = clip(carArea, worldRect, C.ClipType.ctIntersection);
const pedArea = clip(union(stripPolys(roads.filter(r => r.ped))), carArea, C.ClipType.ctDifference);
log('calzada', carArea.length, 'polígonos; peatonales', pedArea.length);

// Manzanas = mundo − calzada − peatonales (las peatonales separan manzanas; se dibujan a nivel de vereda)
const blocksEx = clipTree(worldRect, union(carArea.concat(pedArea)), C.ClipType.ctDifference).filter(b => pathArea(b.outer) > 4);
log('manzanas', blocksEx.length);

// Área edificable: manzana reducida por la vereda, con ochavas en las esquinas
const SIDEWALK = 2.7, OCHAVA = 4.0;
const blockPaths = [];
for (const b of blocksEx) { blockPaths.push(b.outer, ...b.holes); }
let buildable = offset(blockPaths, -(SIDEWALK + OCHAVA), C.JoinType.jtMiter);
buildable = offset(buildable, OCHAVA, C.JoinType.jtSquare);
buildable = clip(buildable, offset(pedArea, SIDEWALK - 0.3, C.JoinType.jtRound), C.ClipType.ctDifference);
log('área edificable', buildable.length);

// ---------------------------------------------------------------------------
// 5) Áreas verdes, agua, playas de vías, etc.
// ---------------------------------------------------------------------------
function wayRing(w) { const r = w.nodes.map(id => P.get(id)).filter(Boolean); if (r.length > 2 && w.nodes[0] === w.nodes[w.nodes.length - 1]) r.pop(); return r; }
function assembleRings(memberWays) {
  // une segmentos de ways en anillos cerrados
  const segs = memberWays.map(w => w.nodes.slice()).filter(s => s.length > 1);
  const rings = [];
  while (segs.length) {
    let cur = segs.shift();
    let guard = 0;
    while (cur[0] !== cur[cur.length - 1] && guard++ < 500) {
      const last = cur[cur.length - 1];
      let found = false;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (s[0] === last) { cur = cur.concat(s.slice(1)); segs.splice(i, 1); found = true; break; }
        if (s[s.length - 1] === last) { cur = cur.concat(s.slice(0, -1).reverse()); segs.splice(i, 1); found = true; break; }
      }
      if (!found) break;
    }
    if (cur[0] === cur[cur.length - 1]) { const r = cur.slice(0, -1).map(id => P.get(id)).filter(Boolean); if (r.length > 2) rings.push(r); }
  }
  return rings;
}
const areaFeatures = []; // {kind, name, outers:[ring], inners:[ring], tags}
function areaKind(t) {
  if (!t) return null;
  if (t.natural === 'water' || t.water || t.landuse === 'reservoir' || t.landuse === 'basin') return 'water';
  if (t.leisure === 'pitch' || t.leisure === 'track') return 'pitch';
  if (t.leisure === 'stadium') return 'stadium';
  if (t.leisure === 'park' || t.leisure === 'garden' || t.leisure === 'playground' || t.leisure === 'dog_park') return 'park';
  if (['grass', 'recreation_ground', 'meadow', 'village_green', 'greenfield', 'forest', 'orchard', 'flowerbed'].includes(t.landuse)) return 'grass';
  if (t.natural === 'wood' || t.natural === 'scrub' || t.natural === 'grassland') return 'grass';
  if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') return 'cemetery';
  if (t.landuse === 'railway') return 'rail';
  if (t.amenity === 'parking' && t.parking !== 'underground' && t.parking !== 'multi-storey') return 'parking';
  if (t.highway === 'pedestrian' && t.area === 'yes') return 'plaza';
  if (t.place === 'square') return 'plaza';
  return null;
}
for (const w of ways.values()) {
  const k = areaKind(w.tags); if (!k) continue;
  if (w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  const r = wayRing(w); if (r.length < 3) continue;
  if (!r.some(p => inRect(p, WORLD, 100))) continue;
  areaFeatures.push({ kind: k, name: w.tags.name || '', outers: [r], inners: [], id: w.id });
}
for (const rel of rels) {
  const k = areaKind(rel.tags); if (!k || rel.tags.type !== 'multipolygon') continue;
  const outerW = [], innerW = [];
  for (const m of rel.members) { if (m.type !== 'way' || !ways.has(m.ref)) continue; (m.role === 'inner' ? innerW : outerW).push(ways.get(m.ref)); }
  const outers = assembleRings(outerW), inners = assembleRings(innerW);
  if (outers.length) areaFeatures.push({ kind: k, name: rel.tags.name || '', outers, inners, id: rel.id });
}
log('áreas', areaFeatures.length, Object.entries(areaFeatures.reduce((a, f) => (a[f.kind] = (a[f.kind] || 0) + 1, a), {})).map(e => e.join(':')).join(' '));

// Recorte de áreas a manzanas (menos una franja de vereda)
const blocksInner = offset(blockPaths, -1.6, C.JoinType.jtRound);
const innerCache = new RegionCache(blocksInner, 30);
const areasOut = [];
const greenUnionPaths = [];
const PLAZA_IND_ID = 83586371;
let plazaInd = null;
// senderos OSM (footway/path/pedestrian lineales) con algún nodo dentro de un anillo
const footwaysIn = (ring) => { const out = []; for (const w of ways.values()) { const t = w.tags; if (!t || !['footway', 'path', 'pedestrian'].includes(t.highway) || t.area === 'yes') continue; const pts = w.nodes.map(id => P.get(id)).filter(Boolean); if (pts.length < 2 || !pts.some(p => pointInRing(p[0], p[1], ring))) continue; out.push(pts); } return out; };
const isGenericPlaza = (f) => {
  if (f.kind !== 'park' || f.outers.length !== 1 || f.inners.length || !/^Plaz/i.test(f.name || '')) return false;
  const r = f.outers[0]; const A = Math.abs(ringArea(r)); if (A < 700 || A > 26000) return false;
  return inRect(ringCentroid(r), PLAY) && footwaysIn(r).length === 0;
};
const plazaDefs = [];
for (const f of areaFeatures) { const pdef = PLAZA_DEFS[f.id] || (isGenericPlaza(f) ? genericPlazaDef(f) : null); if (pdef) { plazaDefs.push({ f, def: pdef }); if (f.id === PLAZA_IND_ID) plazaInd = f; } }
const plazaIds = new Set(plazaDefs.map(p => p.f.id));
const insidePlaza = (f) => { const c = ringCentroid(f.outers[0]); return plazaDefs.some(p => p.f !== f && pointInRing(c[0], c[1], p.f.outers[0])); };
for (const f of areaFeatures) {
  if (plazaIds.has(f.id)) continue;
  if (f.kind !== 'water' && insidePlaza(f)) continue; // juegos/césped dentro de plazas con trazado propio
  const subj = f.outers.map(toPath);
  let paths = f.inners.length ? clip(subj, f.inners.map(toPath), C.ClipType.ctDifference) : union(subj);
  const bbA = f.outers.flat().reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const lim = f.kind === 'water' ? worldRect : innerCache.get(Math.max(WORLD.minX, bbA[0]), Math.max(WORLD.minZ, bbA[1]), Math.min(WORLD.maxX, bbA[2]), Math.min(WORLD.maxZ, bbA[3]));
  const ex = clipTree(paths, lim, C.ClipType.ctIntersection);
  for (const e of ex) {
    if (pathArea(e.outer) < 6) continue;
    areasOut.push({ kind: f.kind, name: f.name, outer: fromPath(e.outer), holes: e.holes.map(fromPath) });
    if (['park', 'grass', 'pitch', 'cemetery', 'stadium'].includes(f.kind)) greenUnionPaths.push(e.outer);
  }
}
const waterPaths = union(areaFeatures.filter(f => f.kind === 'water').flatMap(f => f.outers.map(toPath)));
// Plazas: trazado propio (tools/plazas.mjs) o genérico. Independencia conserva fuente y estatua de OSM.
const plazaRings = [], plazaLayersOut = [], plazaBedsOut = [], plazaFeatsOut = [], plazaTrees = [];
const waterIn = (ring) => areaFeatures.filter(f => f.kind === 'water' && f.outers.length === 1).map(f => f.outers[0]).filter(r => { const c = ringCentroid(r); return pointInRing(c[0], c[1], ring); });
const pctx = { C, toPath, fromPath, toPathPos, offset, clip, union, clipTree, pathArea, pointInRing, mulberry32, SC, footwaysIn, waterIn };
for (const { f, def } of plazaDefs) {
  const res = buildPlaza(pctx, f, def);
  plazaRings.push(f.outers[0]); areasOut.push({ kind: 'plazaVerde', name: def.label || f.name || '', outer: f.outers[0], holes: [] });
  plazaLayersOut.push(...res.layers); plazaBedsOut.push(...res.beds); plazaTrees.push(...res.trees); plazaFeatsOut.push(...res.feats);
  for (const w of res.water) areasOut.push({ kind: 'water', name: '', outer: w, holes: [] });
  log('plaza', f.name || f.id, def.generic ? '(genérica)' : '', '· solados', res.layers.length, 'canteros', res.beds.length, 'árboles', res.trees.length, 'elementos', res.feats.length);
}
let plazaOut = null;
if (plazaInd) {
  let fountain = null;
  for (const w of ways.values()) if (w.id === 560408497) { const r = wayRing(w); const c = ringCentroid(r); let rr = 0; for (const p of r) rr += Math.hypot(p[0] - c[0], p[1] - c[1]); fountain = { x: c[0], z: c[1], r: rr / r.length }; }
  plazaOut = { ring: plazaInd.outers[0], fountain };
}
const greenUnion = union(greenUnionPaths);

// Senderos en parques (footway/path/pedestrian dentro de áreas verdes)
const pathPolys = [];
for (const w of ways.values()) {
  const t = w.tags; if (!t || !['footway', 'path', 'pedestrian', 'cycleway', 'steps'].includes(t.highway)) continue;
  if (t.highway === 'pedestrian' && t.area !== 'yes' && !t.footway) { /* peatonal lineal ya tratada */ }
  const pts = w.nodes.map(id => P.get(id)).filter(Boolean);
  if (pts.length < 2 || !pts.some(p => inRect(p, WORLD))) continue;
  if (t.area === 'yes') continue;
  const wd = t.highway === 'pedestrian' ? 5 : (t.highway === 'cycleway' ? 2.5 : 2.6);
  const co = new C.ClipperOffset(2, 0.15 * SC); co.AddPath(toPath(pts), C.JoinType.jtRound, C.EndType.etOpenRound);
  const sol = new C.Paths(); co.Execute(sol, wd / 2 * SC); pathPolys.push(...sol);
}
let parkPaths = clip(union(pathPolys), greenUnion, C.ClipType.ctIntersection);
if (plazaInd) parkPaths = clip(parkPaths, [toPathPos(plazaInd.outers[0])], C.ClipType.ctDifference);
parkPaths = clip(parkPaths, waterPaths, C.ClipType.ctDifference);
const parkPathsEx = clipTree(parkPaths, null, C.ClipType.ctUnion).filter(e => pathArea(e.outer) > 3);
log('senderos en parques', parkPathsEx.length);

// ---------------------------------------------------------------------------
// 6) Edificios
// ---------------------------------------------------------------------------
const LANDMARKS = {
  98347976: 'casa_gobierno', 98715290: 'san_francisco', 98348068: 'catedral', 7300925: 'casa_historica', 98822064: 'la_merced',
  97329684: 'teatro_sm', 97329686: 'ex_legislatura', 98680898: 'mercado_norte', 279485551: 'mercedes_sosa',
  497476282: 'santo_domingo', 531877607: 'estacion_mitre', 98681296: 'correo', 3536468: 'tribunales', 1399337: 'colegio_nacional',
  109353323: 'ex_banco_provincia', // Secretaría de Hacienda (ex Banco de la Provincia, 1928): esquina SE de San Martín y Laprida
};
const osmBuildings = [];
function levelsHeight(t) {
  let h = parseFloat(t.height); if (!(h > 0)) h = 0;
  const lv = parseFloat(t['building:levels']);
  if (!h && lv >= 0) h = Math.max(1, lv) * 3.2 + (lv >= 3 ? 1.0 : 0.6);
  let minH = parseFloat(t.min_height) || ((parseFloat(t['building:min_level']) || 0) * 3.2);
  return { h, lv: lv >= 0 ? lv : 0, minH };
}
for (const w of ways.values()) {
  const t = w.tags; if (!t || ((!t.building || t.building === 'no') && !LANDMARKS[w.id])) continue;
  if (w.nodes[0] !== w.nodes[w.nodes.length - 1]) continue;
  const r = wayRing(w); if (r.length < 3 || !r.some(p => inRect(p, WORLD))) continue;
  osmBuildings.push({ id: w.id, tags: t.building ? t : { ...t, building: 'yes' }, outers: [r], inners: [] });
}
for (const rel of rels) {
  const t = rel.tags; if (!t || !t.building || t.type !== 'multipolygon') continue;
  const outerW = [], innerW = [];
  for (const m of rel.members) { if (m.type !== 'way' || !ways.has(m.ref)) continue; (m.role === 'inner' ? innerW : outerW).push(ways.get(m.ref)); }
  const outers = assembleRings(outerW), inners = assembleRings(innerW);
  if (outers.length && outers[0].some(p => inRect(p, WORLD))) osmBuildings.push({ id: rel.id, tags: t, outers, inners });
}
const msRaw = JSON.parse(fs.readFileSync(path.join(RAW, 'ms-bbox.json'), 'utf8'));
const msPolys = [];
for (const poly of msRaw) {
  const r = poly.map(p => proj(p[0], p[1])); if (r.length > 3) r.pop();
  const c = ringCentroid(r); if (!inRect(c, WORLD)) continue;
  msPolys.push(r);
}
log('edificios OSM', osmBuildings.length, 'huellas ML', msPolys.length);

// Ángulo de grilla dominante por celda (a partir de las calles)
const angleGrid = new Map();
for (const e of gEdges) {
  for (let i = 1; i < e.pts.length; i++) {
    const a = e.pts[i - 1], b = e.pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 5) continue;
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); ang = ((ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const k = chunkKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (!angleGrid.has(k)) angleGrid.set(k, { s: 0, c: 0 });
    const g = angleGrid.get(k); g.s += Math.sin(ang * 4) * L; g.c += Math.cos(ang * 4) * L;
  }
}
function gridAngle(x, z) {
  let s = 0, c = 0;
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const g = angleGrid.get(`${cx + i},${cz + j}`); if (g) { const wgt = (i || j) ? 0.4 : 1; s += g.s * wgt; c += g.c * wgt; } }
  return Math.atan2(s, c) / 4;
}

// Zonificación de alturas (heurística documentada: no hay datos de altura para la mayoría)
const plazaDist = (x, z) => Math.hypot(x, z);
function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz || 1e-9; let t = ((px - ax) * dx + (pz - az) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, pz - az - t * dz); }
const avenueSegs = [];
for (const r of drivable) if (r.rank >= 5 || /Avenida|Bulevar/.test(r.name)) for (let i = 1; i < r.pts.length; i++) avenueSegs.push([r.pts[i - 1][0], r.pts[i - 1][1], r.pts[i][0], r.pts[i][1]]);
const avenueGrid = bucket(avenueSegs, s => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2]);
function avenueDist(x, z) {
  let best = 1e9; const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of avenueGrid.get(`${cx + i},${cz + j}`) || []) { const d = segDist(x, z, s[0], s[1], s[2], s[3]); if (d < best) best = d; }
  return best;
}
// Dentro de las 4 avenidas (aprox. con polígono de las avenidas reales Sarmiento / Avellaneda-Sáenz Peña / Roca / Mitre-Alem)
function zoneOf(x, z) {
  const d = plazaDist(x, z);
  const core = d < 650 ? 1 : d < 1300 ? 0.55 : d < 1900 ? 0.25 : 0.1;
  return core;
}
function pickFloors(rnd, x, z, area, frontage) {
  const core = zoneOf(x, z);
  const av = avenueDist(x, z) < 45 ? 1 : 0;
  const tall = (0.015 + 0.10 * core + 0.06 * av) * (frontage ? 1 : 0.15) * (area > 120 ? 1 : 0.2);
  const mid = (0.06 + 0.16 * core + 0.08 * av) * (frontage ? 1 : 0.4);
  const u = rnd();
  if (u < tall) return 8 + Math.floor(rnd() * rnd() * 16); // 8..23 pisos
  if (u < tall + mid) return 4 + Math.floor(rnd() * 4);    // 4..7
  const v = rnd();
  const p1 = 0.42 - 0.25 * core, p2 = 0.38;
  if (v < p1) return 1;
  if (v < p1 + p2) return 2;
  return 3;
}
function pickStyle(rnd, floors, x, z, osmKind) {
  // 0 colonial/histórico, 1 comercial+vivienda, 2 departamentos modernos, 3 oficinas vidriadas,
  // 4 casa baja, 5 institucional/galpón, 6 ladrillo visto
  if (osmKind === 'school' || osmKind === 'university' || osmKind === 'hospital' || osmKind === 'government' || osmKind === 'public') return 5;
  if (osmKind === 'industrial' || osmKind === 'warehouse' || osmKind === 'garage' || osmKind === 'roof') return 5;
  const core = zoneOf(x, z); const u = rnd();
  if (floors <= 1) return u < 0.25 + 0.35 * core ? 0 : (u < 0.8 ? 4 : 1);
  if (floors <= 2) return u < 0.3 + 0.25 * core ? 0 : (u < 0.8 ? 1 : 4);
  if (floors <= 3) return u < 0.25 ? 0 : (u < 0.8 ? 1 : 6);
  if (floors <= 7) return u < 0.45 ? 1 : (u < 0.75 ? 6 : 2);
  if (floors <= 13) return u < 0.45 ? 2 : (u < 0.8 ? 6 : 3);
  return u < 0.6 ? 2 : (u < 0.8 ? 3 : 6);
}
const FLOOR_H = 3.1;
const buildingsOut = []; // {rings:[outer, ...holes], h, minH, style, color, flags, name, lm}

// 6a) OSM
const carCache = new RegionCache(carArea, 40);
const buildCache = new RegionCache(buildable, 60);
const osmUnionByChunk = new Map();
const landmarkFootprints = {};
for (const b of osmBuildings) {
  const t = b.tags; const { h, lv, minH } = levelsHeight(t);
  const lm = LANDMARKS[b.id] || '';
  const outers = b.outers, inners = b.inners;
  for (const o of outers) {
    const c = ringCentroid(o); const k = chunkKey(c[0], c[1]);
    if (!osmUnionByChunk.has(k)) osmUnionByChunk.set(k, []);
    osmUnionByChunk.get(k).push(toPathPos(o));
  }
  let polys;
  if (lm) {
    polys = outers.map(o => ({ outer: o, holes: inners.filter(i => ringCentroid(i) && true) }));
    landmarkFootprints[lm] = outers[0];
  } else {
    let paths = inners.length ? clip(outers.map(toPath), inners.map(toPath), C.ClipType.ctDifference) : outers.map(toPath);
    const bb = outers[0].reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    // Edificios OSM: recortar solo contra calzada+1 m (se respeta la huella real)
    const road1 = offset(carCache.get(bb[0] - 5, bb[1] - 5, bb[2] + 5, bb[3] + 5), 1.0);
    polys = clipTree(paths, road1, C.ClipType.ctDifference).map(e => ({ outer: fromPath(e.outer), holes: e.holes.map(fromPath) }));
  }
  for (const pl of polys) {
    const area = Math.abs(ringArea(pl.outer)); if (area < 8) continue;
    const c = ringCentroid(pl.outer);
    const rnd = mulberry32(hash2(c[0], c[1]));
    let height = h, floors = lv;
    if (!height) {
      const kind = t.building;
      if (kind === 'church' || kind === 'cathedral' || kind === 'chapel') { height = 14; floors = 0; }
      else if (kind === 'roof') { height = 5; floors = 1; }
      else if (kind === 'grandstand') { height = 9; floors = 2; }
      else { floors = pickFloors(rnd, c[0], c[1], area, true); height = floors * FLOOR_H + (floors >= 3 ? 1.0 : 0.6); }
    }
    if (!floors) floors = Math.max(1, Math.round(height / FLOOR_H));
    const style = pickStyle(rnd, floors, c[0], c[1], t.building);
    buildingsOut.push({ rings: [simplifyRing(pl.outer, 0.15), ...pl.holes.map(hh => simplifyRing(hh, 0.15))], h: height, minH, floors, style, color: Math.floor(rnd() * 256), osm: 1, lm, name: t.name || '', kind: t.building });
  }
}
log('edificios OSM procesados', buildingsOut.length);

// 6b) Huellas ML: − OSM, ∩ área edificable, loteo de grandes superficies
const msByChunk = bucket(msPolys, r => ringCentroid(r));
let msCount = 0, lotCount = 0;
for (const [k, list] of msByChunk) {
  const [cx, cz] = k.split(',').map(Number);
  const x0 = cx * CH - 60, z0 = cz * CH - 60, x1 = (cx + 1) * CH + 60, z1 = (cz + 1) * CH + 60;
  const lim = buildCache.get(x0, z0, x1, z1);
  // OSM de este chunk y vecinos
  const osmNear = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) osmNear.push(...(osmUnionByChunk.get(`${cx + i},${cz + j}`) || []));
  const limMinusOsm = osmNear.length ? clip(lim, offset(osmNear, 0.4), C.ClipType.ctDifference) : lim;
  const limMinusWater = clip(limMinusOsm, waterPaths, C.ClipType.ctDifference);
  // el dataset ML trae huellas superpuestas: se procesan de mayor a menor y se descuenta lo ya usado
  list.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  const used = [];
  for (const ring of list) {
    let pieces = clipTree([toPath(ring)], limMinusWater, C.ClipType.ctIntersection);
    if (used.length && pieces.length) {
      const bbR = ring.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
      const near = used.filter(u => !(u.bb[2] < bbR[0] - 1 || u.bb[0] > bbR[2] + 1 || u.bb[3] < bbR[1] - 1 || u.bb[1] > bbR[3] + 1)).map(u => u.path);
      if (near.length) { const subj = []; for (const pc of pieces) { subj.push(pc.outer, ...pc.holes); } pieces = clipTree(subj, near, C.ClipType.ctDifference); }
    }
    for (const pc of pieces) { const o = fromPath(pc.outer); used.push({ path: toPathPos(o), bb: o.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]) }); }
    for (const pc of pieces) {
      const outer = fromPath(pc.outer); const area = Math.abs(ringArea(outer));
      if (area < 10) continue;
      // descartar astillas
      let per = 0; for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length]; per += Math.hypot(b[0] - a[0], b[1] - a[1]); }
      if (area / per < 0.9) continue;
      msCount++;
      const c = ringCentroid(outer);
      if (area > 520) { lotCount += subdivide(outer, pc.holes.map(fromPath), c); continue; }
      const rnd = mulberry32(hash2(c[0], c[1]));
      const floors = area < 25 ? 1 : pickFloors(rnd, c[0], c[1], area, true);
      const height = floors * FLOOR_H + (floors >= 3 ? 1.0 : 0.6) + (rnd() - 0.5) * 0.4;
      buildingsOut.push({ rings: [simplifyRing(outer), ...pc.holes.map(h => simplifyRing(fromPath(h)))], h: height, minH: 0, floors, style: pickStyle(rnd, floors, c[0], c[1], ''), color: Math.floor(rnd() * 256), osm: 0, lm: '', name: '' });
    }
  }
}
function subdivide(outer, holes, c, allFront = false, patios = false) {
  // Loteo: grilla orientada según la trama urbana; lotes frentistas con alturas variadas, interior bajo
  const ang = gridAngle(c[0], c[1]); const ca = Math.cos(ang), sa = Math.sin(ang);
  const toU = p => [p[0] * ca + p[1] * sa, -p[0] * sa + p[1] * ca];
  const fromU = p => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca];
  const ro = outer.map(toU);
  const bb = ro.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const rnd = mulberry32(hash2(c[0], c[1]) ^ 0x9e3779b9);
  function cuts(a, b) {
    const L = b - a; const res = [a];
    if (L < 30) { if (L > 18 && rnd() < 0.5) res.push(a + L * (0.4 + rnd() * 0.2)); res.push(b); return res; }
    const d0 = 13 + rnd() * 9, d1 = 13 + rnd() * 9;
    let p = a + d0; res.push(p);
    while (p < b - d1 - 7) { p += 8 + rnd() * 7; if (p > b - d1 - 4) break; res.push(p); }
    res.push(b); return res;
  }
  const us = cuts(bb[0], bb[2]), vs = cuts(bb[1], bb[3]);
  const nu = us.length - 1, nv = vs.length - 1;
  const piecePath = [toPath(outer)]; const holePaths = holes.map(toPath);
  const subj = holePaths.length ? clip(piecePath, holePaths, C.ClipType.ctDifference) : piecePath;
  const cells = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const ring = [fromU([us[i], vs[j]]), fromU([us[i + 1], vs[j]]), fromU([us[i + 1], vs[j + 1]]), fromU([us[i], vs[j + 1]])];
    const ringIdx = allFront ? 0 : Math.min(i, nu - 1 - i, j, nv - 1 - j);
    cells.push({ i, j, ring, ringIdx, taken: false });
  }
  let n = 0;
  const interior = [];
  const emit = (paths, floors, frontage) => {
    const ex = clipTree(subj, paths, C.ClipType.ctIntersection);
    for (const e of ex) {
      const o = fromPath(e.outer); const a = Math.abs(ringArea(o)); if (a < 10) continue;
      const cc = ringCentroid(o); const r2 = mulberry32(hash2(cc[0], cc[1]));
      const fl = floors || (a < 25 ? 1 : pickFloors(r2, cc[0], cc[1], a, frontage));
      const height = fl * FLOOR_H + (fl >= 3 ? 1.0 : 0.6) + (r2() - 0.5) * 0.4;
      buildingsOut.push({ rings: [simplifyRing(o), ...e.holes.map(h => simplifyRing(fromPath(h)))], h: height, minH: 0, floors: fl, style: pickStyle(r2, fl, cc[0], cc[1], ''), color: Math.floor(r2() * 256), osm: 0, lm: '', name: '' });
      n++;
    }
  };
  // Frentistas
  for (const cell of cells) {
    if (cell.ringIdx > 0) continue;
    const cc = ringCentroid(cell.ring); const r2 = mulberry32(hash2(cc[0], cc[1]) ^ 77);
    let fl = pickFloors(r2, cc[0], cc[1], 200, true);
    const rings = [toPath(cell.ring)];
    if (fl >= 8) {
      // torre: sumar la celda interior vecina
      const di = cell.i === 0 ? 1 : (cell.i === nu - 1 ? -1 : 0), dj = cell.j === 0 ? 1 : (cell.j === nv - 1 ? -1 : 0);
      const nb = cells.find(q => q.i === cell.i + di && q.j === cell.j + dj && q.ringIdx > 0 && !q.taken);
      if (nb) { nb.taken = true; rings.push(toPath(nb.ring)); }
    }
    emit(union(rings), fl, true);
  }
  for (const cell of cells) if (cell.ringIdx > 0 && !cell.taken) interior.push(toPath(cell.ring));
  if (interior.length) {
    const r2 = mulberry32(hash2(c[0], c[1]) ^ 1234);
    // en rellenos estimados se dejan patios (celdas interiores vacías)
    const keep = patios ? interior.filter(() => r2() > 0.3) : interior;
    if (keep.length) emit(union(keep), r2() < 0.6 ? 1 : 2, false);
  }
  return n;
}
log('huellas ML recortadas', msCount, 'lotes generados', lotCount, 'total edificios', buildingsOut.length);

// 6c) Relleno de huecos: el dataset ML tiene manzanas incompletas (verificado contra imagen satelital:
// el centro está densamente edificado). Se completan los frentes vacíos con lotes estimados.
{
  const bIdx = new Map(); const BGc = 40;
  buildingsOut.forEach((b, i) => { const c = ringCentroid(b.rings[0]); const k = Math.floor(c[0] / BGc) + ',' + Math.floor(c[1] / BGc); if (!bIdx.has(k)) bIdx.set(k, []); bIdx.get(k).push(i); });
  const nonUrban = new PathIndex(union(areaFeatures.filter(f => ['park', 'grass', 'pitch', 'cemetery', 'rail', 'stadium', 'water', 'parking'].includes(f.kind)).flatMap(f => f.outers.map(toPathPos))), 50);
  let filled = 0, gapsN = 0; const before = buildingsOut.length;
  for (const b of blocksEx) {
    const outer = fromPath(b.outer); const area = pathArea(b.outer); if (area < 500) continue;
    const bb = outer.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    // muestrear si la manzana es mayormente no urbana (parque, vías, playa de estacionamiento…)
    let nu = 0, tot = 0;
    for (let x = bb[0]; x <= bb[2]; x += 8) for (let z = bb[1]; z <= bb[3]; z += 8) { if (!pointInRing(x, z, outer)) continue; tot++; if (nonUrban.contains(x, z)) nu++; }
    if (!tot || nu / tot > 0.25) continue;
    const buildB = clip(buildCache.get(bb[0], bb[1], bb[2], bb[3]), [b.outer], C.ClipType.ctIntersection);
    if (!buildB.length) continue;
    const band = buildB; // todo el área edificable restante (frentes + interior bajo)
    const existing = [];
    for (let i = Math.floor(bb[0] / BGc) - 1; i <= Math.floor(bb[2] / BGc) + 1; i++) for (let j = Math.floor(bb[1] / BGc) - 1; j <= Math.floor(bb[3] / BGc) + 1; j++)
      for (const idx of bIdx.get(i + ',' + j) || []) existing.push(toPathPos(buildingsOut[idx].rings[0]));
    const gaps = clipTree(band, existing.length ? offset(existing, 0.6) : [], C.ClipType.ctDifference);
    for (const g of gaps) {
      const ga = pathArea(g.outer); if (ga < 160) continue;
      const o = fromPath(g.outer); let per = 0; for (let i = 0; i < o.length; i++) { const a = o[i], q = o[(i + 1) % o.length]; per += Math.hypot(q[0] - a[0], q[1] - a[1]); }
      if (ga / per < 2.2) continue; // franjas muy finas
      gapsN++; filled += subdivide(o, g.holes.map(fromPath), ringCentroid(o), false, true);
    }
  }
  for (let i = before; i < buildingsOut.length; i++) buildingsOut[i].est = 1;
  log('relleno de huecos:', gapsN, 'huecos,', filled, 'lotes estimados; total edificios', buildingsOut.length);
}

// 6d) Frentes de hitos despejados: la Casa de Gobierno tiene jardín con reja hacia la plaza.
// Se quitan/recortan edificios genéricos que caen en esa franja y en la huella de cualquier hito.
{
  const clear = [], clearEst = [];
  for (const b of buildingsOut) {
    if (!b.lm) continue; const ring = b.rings[0];
    clear.push(...offset([toPathPos(ring)], 1.5, C.JoinType.jtMiter));
    // lotes estimados: se despeja una franja de 8 m sólo del lado de los frentes que dan a la calle
    { const c = ringCentroid(ring);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], q = ring[(i + 1) % ring.length]; const dx = q[0] - a[0], dz = q[1] - a[1], L = Math.hypot(dx, dz); if (L < 4) continue;
        const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2; let dmin = 1e9;
        for (const e of gEdges) for (let k = 1; k < e.pts.length; k++) { const d = segDist(mx, mz, e.pts[k - 1][0], e.pts[k - 1][1], e.pts[k][0], e.pts[k][1]); if (d < dmin) dmin = d; }
        if (dmin > 16) continue;
        let nx = -dz / L, nz = dx / L; if ((mx - c[0]) * nx + (mz - c[1]) * nz < 0) { nx = -nx; nz = -nz; }
        clearEst.push(toPathPos([[a[0], a[1]], [q[0], q[1]], [q[0] + nx * 8, q[1] + nz * 8], [a[0] + nx * 8, a[1] + nz * 8]]));
      } }
    if (b.lm === 'casa_gobierno') {
      // lado de la huella más cercano a la plaza (origen) → franja de 15 m hacia afuera
      let bi = 0, bd = 1e9; for (let i = 0; i < ring.length; i++) { const a = ring[i], q = ring[(i + 1) % ring.length]; const d = Math.hypot((a[0] + q[0]) / 2, (a[1] + q[1]) / 2); if (d < bd) { bd = d; bi = i; } }
      const a = ring[bi], q = ring[(bi + 1) % ring.length]; const dx = q[0] - a[0], dz = q[1] - a[1], L = Math.hypot(dx, dz); const c = ringCentroid(ring);
      let nx = -dz / L, nz = dx / L; if ((a[0] - c[0]) * nx + (a[1] - c[1]) * nz < 0) { nx = -nx; nz = -nz; }
      clear.push(toPathPos([[a[0] - dx / L * 2, a[1] - dz / L * 2], [q[0] + dx / L * 2, q[1] + dz / L * 2], [q[0] + dx / L * 2 + nx * 15, q[1] + dz / L * 2 + nz * 15], [a[0] - dx / L * 2 + nx * 15, a[1] - dz / L * 2 + nz * 15]]));
    }
  }
  const clearU = union(clear); const clearIdx = new PathIndex(clearU, 50); let removed = 0, trimmed = 0;
  const estIdx = new PathIndex(union(clearEst), 50);
  for (let i = buildingsOut.length - 1; i >= 0; i--) { const b = buildingsOut[i]; if (!b.est || b.lm) continue; if (b.rings[0].some(p => estIdx.contains(p[0], p[1])) || estIdx.contains(...ringCentroid(b.rings[0]))) { buildingsOut.splice(i, 1); removed++; } }
  const cbb = clearU.map(p => { let x0 = 1e18, z0 = 1e18, x1 = -1e18, z1 = -1e18; for (const q of p) { x0 = Math.min(x0, q.X); x1 = Math.max(x1, q.X); z0 = Math.min(z0, q.Y); z1 = Math.max(z1, q.Y); } return [x0 / SC, z0 / SC, x1 / SC, z1 / SC]; });
  for (let i = buildingsOut.length - 1; i >= 0; i--) {
    const b = buildingsOut[i]; if (b.lm) continue; const r = b.rings[0];
    const bb = r.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
    const near = clearU.filter((p, k) => !(cbb[k][2] < bb[0] || cbb[k][0] > bb[2] || cbb[k][3] < bb[1] || cbb[k][1] > bb[3]));
    if (!near.length) continue;
    const cc = ringCentroid(r); if (clearIdx.contains(cc[0], cc[1])) { buildingsOut.splice(i, 1); removed++; continue; }
    const res = clipTree(b.rings.map((rr, k) => k === 0 ? toPathPos(rr) : toPathPos(rr).reverse()), near, C.ClipType.ctDifference);
    if (!res.length) { buildingsOut.splice(i, 1); removed++; continue; }
    const big = res.sort((x, y) => pathArea(y.outer) - pathArea(x.outer))[0];
    if (pathArea(big.outer) < 10) { buildingsOut.splice(i, 1); removed++; continue; }
    b.rings = [fromPath(big.outer), ...big.holes.map(fromPath)]; trimmed++;
  }
  log('frentes de hitos: quitados', removed, 'recortados', trimmed);
}

// ---------------------------------------------------------------------------
// 7) Árboles, luminarias, red peatonal
// ---------------------------------------------------------------------------
const trees = []; // [x, z, type, scale]
// Tipos: 0 tipa (copa ancha), 1 lapacho rosado, 2 naranjo, 3 jacarandá (tarco), 4 palmera, 5 genérico, 6 lapacho amarillo, 7 fresno, 8 grevillea
function pointInPaths(x, z, paths) {
  const pt = { X: Math.round(x * SC), Y: Math.round(z * SC) };
  let inside = 0;
  for (const p of paths) { const r = C.Clipper.PointInPolygon(pt, p); if (r !== 0) inside += (C.Clipper.Orientation(p) ? 1 : -1); }
  return inside > 0;
}
// Grilla de edificios para evitar colisiones con árboles
const bGrid = new Map(); const BG = 20;
buildingsOut.forEach((b, idx) => {
  const r = b.rings[0]; const bb = r.reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  b.bb = bb;
  for (let i = Math.floor(bb[0] / BG); i <= Math.floor(bb[2] / BG); i++) for (let j = Math.floor(bb[1] / BG); j <= Math.floor(bb[3] / BG); j++) { const k = i + ',' + j; if (!bGrid.has(k)) bGrid.set(k, []); bGrid.get(k).push(idx); }
});
function pointInRing(x, z, r) { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if (((a[1] > z) !== (b[1] > z)) && (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])) ins = !ins; } return ins; }
function nearBuilding(x, z, m) {
  for (const idx of bGrid.get(Math.floor(x / BG) + ',' + Math.floor(z / BG)) || []) {
    const b = buildingsOut[idx]; if (x < b.bb[0] - m || x > b.bb[2] + m || z < b.bb[1] - m || z > b.bb[3] + m) continue;
    if (pointInRing(x, z, b.rings[0])) return true;
    const r = b.rings[0]; for (let i = 0; i < r.length; i++) { const a = r[i], q = r[(i + 1) % r.length]; if (segDist(x, z, a[0], a[1], q[0], q[1]) < m) return true; }
  }
  return false;
}
// Árboles de parques (muestreo tipo Poisson por grilla con jitter)
const parkAreas = areasOut.filter(a => a.kind === 'park' || a.kind === 'grass' || a.kind === 'cemetery');
const pathIdx = new PathIndex(parkPaths, 50); const waterIdx = new PathIndex(waterPaths, 50); const greenIdx = new PathIndex(greenUnion, 50);
for (const a of parkAreas) {
  const ringsP = [toPath(a.outer), ...a.holes.map(toPath)];
  const bb = a.outer.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const area = Math.abs(ringArea(a.outer));
  const isP9 = /9 de Julio/.test(a.name) || (bb[0] > 850 && bb[2] < 2700 && bb[1] > -1200 && bb[3] < 700 && area > 3000);
  const sp = a.kind === 'cemetery' ? 16 : (isP9 ? 13 : (area < 20000 ? 8.5 : 11));
  const rnd = mulberry32(hash2(bb[0], bb[1]));
  for (let x = bb[0]; x < bb[2]; x += sp) for (let z = bb[1]; z < bb[3]; z += sp) {
    const px = x + (rnd() - 0.5) * sp * 0.8, pz = z + (rnd() - 0.5) * sp * 0.8;
    if (rnd() < (isP9 ? 0.35 : 0.2)) continue;
    if (!pointInPaths(px, pz, ringsP)) continue;
    if (pathIdx.contains(px, pz)) continue;
    if (waterIdx.contains(px, pz)) continue;
    if (nearBuilding(px, pz, 2.5)) continue;
    if (plazaRings.some(r => pointInRing(px, pz, r))) continue;
    const u = rnd();
    let type = u < 0.25 ? 0 : u < 0.38 ? 1 : u < 0.46 ? 6 : u < 0.6 ? 3 : u < 0.7 ? 4 : u < 0.78 ? 2 : u < 0.88 ? 7 : 5;
    trees.push([px, pz, type, 0.8 + rnd() * 0.5]);
  }
}
for (const t of plazaTrees) trees.push(t);
const nParkTrees = trees.length;
// Arbolado de veredas y luminarias: recorrer el borde de cada manzana (cordón)
const lamps = []; // [x, z, ang]
const pedLoops = [];
const PED_INSET = 1.35;
for (const b of blocksEx) {
  const outerR = fromPath(b.outer); const area = Math.abs(ringArea(outerR));
  if (area < 60) continue;
  const c = ringCentroid(outerR);
  const rnd = mulberry32(hash2(c[0], c[1]) ^ 0x1234567);
  // ¿Es un cantero central (angosto)? -> palmeras/árboles en eje
  let per = 0; for (let i = 0; i < outerR.length; i++) { const a = outerR[i], q = outerR[(i + 1) % outerR.length]; per += Math.hypot(q[0] - a[0], q[1] - a[1]); }
  const thin = area / per < 3.2;
  const core = zoneOf(c[0], c[1]);
  const inPark = greenIdx.contains(c[0], c[1]);
  const isPlazaInd = plazaRings.some(r => pointInRing(c[0], c[1], r));
  // Orientación: los anillos exteriores de Clipper tienen área positiva
  const sgn = Math.sign(C.Clipper.Area(b.outer)) || 1;
  const treeProb = thin ? 0.85 : (0.25 + 0.5 * (1 - core));
  let acc = rnd() * 10, accL = rnd() * 30;
  for (let i = 0; i < outerR.length; i++) {
    const a = outerR[i], q = outerR[(i + 1) % outerR.length];
    const L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 0.5) continue;
    const dx = (q[0] - a[0]) / L, dz = (q[1] - a[1]) / L;
    // normal hacia el interior de la manzana
    const nx = -dz * sgn, nz = dx * sgn;
    // Para rings con área positiva en (x,z) con orientación Clipper, el interior queda a la izquierda -> (−dz, dx)
    for (let s = 0; s < L; s += 1) {
      acc += 1; accL += 1;
      const px = a[0] + dx * s, pz = a[1] + dz * s;
      if (thin) {
        if (acc > 11) { acc = 0; if (rnd() < treeProb) { const mid = [px + nx * 1.5, pz + nz * 1.5]; trees.push([mid[0], mid[1], rnd() < 0.55 ? 4 : 0, 0.8 + rnd() * 0.4]); } }
        continue;
      }
      if (inPark) continue;
      if (acc > 9 + rnd() * 4) {
        acc = 0;
        if (rnd() < treeProb && !isPlazaInd) {
          const tx = px + nx * 0.9, tz = pz + nz * 0.9;
          if (!nearBuilding(tx, tz, 1.3)) {
            const u = rnd();
            // centro: predominan naranjos agrios; también lapachos, fresnos y jacarandás (tarcos)
            const type = core > 0.6 ? (u < 0.55 ? 2 : u < 0.65 ? 1 : u < 0.75 ? 6 : u < 0.9 ? 7 : 3) : (u < 0.22 ? 0 : u < 0.37 ? 1 : u < 0.45 ? 6 : u < 0.6 ? 3 : u < 0.75 ? 7 : u < 0.87 ? 2 : 5);
            trees.push([tx, tz, type, 0.75 + rnd() * 0.4]);
          }
        }
      }
      if (accL > 31) {
        accL = 0;
        const lx = px + nx * 0.45, lz = pz + nz * 0.45;
        if (!nearBuilding(lx, lz, 0.6)) lamps.push([lx, lz, Math.atan2(-nx, -nz)]);
      }
    }
  }
  // Recorrido peatonal (anillo interior de vereda)
  if (!thin && area > 250) {
    const loop = offset([b.outer], -PED_INSET, C.JoinType.jtRound);
    for (const lp of loop) {
      if (C.Clipper.Area(lp) * sgn <= 0) continue;
      const r = simplifyRing(fromPath(lp), 0.3);
      if (r.length >= 3 && Math.abs(ringArea(r)) > 100) pedLoops.push(r);
    }
  }
}
log('árboles', trees.length, '(parques', nParkTrees + ')', 'luminarias', lamps.length, 'anillos peatonales', pedLoops.length);

// Árboles OSM individuales
for (const n of nodes.values()) if (n.tags && n.tags.natural === 'tree') { const p = P.get(n.id); if (inRect(p, WORLD)) trees.push([p[0], p[1], 5, 1]); }

// ---------------------------------------------------------------------------
// 8) Puntos de interés (para misiones y mapa)
// ---------------------------------------------------------------------------
const pois = [];
const seenPoi = new Set();
function addPoi(name, x, z, kind) { const k = name + '|' + kind; if (seenPoi.has(k) || !inRect([x, z], PLAY)) return; seenPoi.add(k); pois.push([name, Math.round(x * 10) / 10, Math.round(z * 10) / 10, kind]); }
for (const e of osm.elements) {
  const t = e.tags; if (!t || !t.name) continue;
  let kind = null;
  if (t.tourism === 'museum' || t.historic) kind = 'historia';
  else if (t.amenity === 'theatre' || t.amenity === 'cinema' || t.amenity === 'arts_centre') kind = 'cultura';
  else if (t.amenity === 'place_of_worship') kind = 'iglesia';
  else if (t.amenity === 'hospital' || t.amenity === 'clinic') kind = 'salud';
  else if (t.amenity === 'university' || t.amenity === 'college') kind = 'educacion';
  else if (t.amenity === 'bus_station' || (t.public_transport === 'station' && !t.railway) || t.building === 'train_station' || t.railway === 'station') kind = 'transporte';
  else if (t.amenity === 'marketplace' || t.shop === 'mall' || t.shop === 'department_store' || t.shop === 'supermarket') kind = 'compras';
  else if (t.leisure === 'park' || t.place === 'square') kind = 'plaza';
  else if (t.leisure === 'stadium' || t.leisure === 'sports_centre') kind = 'deporte';
  else if (t.tourism === 'hotel') kind = 'hotel';
  else if (t.office === 'government' || t.amenity === 'townhall' || t.amenity === 'courthouse' || t.building === 'government' || t.building === 'parliament') kind = 'gobierno';
  else if (t.amenity === 'bank') kind = 'banco';
  else if (t.amenity === 'restaurant' || t.amenity === 'cafe' || t.amenity === 'fast_food' || t.amenity === 'bar' || t.amenity === 'ice_cream') kind = 'comida';
  else if (t.amenity === 'police' || t.amenity === 'fire_station') kind = 'emergencia';
  if (!kind) continue;
  let pt = null;
  if (e.type === 'node') pt = P.get(e.id);
  else if (e.type === 'way') { const r = wayRing(e); if (r.length) pt = ringCentroid(r); }
  else if (e.type === 'relation') { const ms = e.members.filter(m => m.type === 'way' && ways.has(m.ref) && m.role !== 'inner').map(m => ways.get(m.ref)); const r = assembleRings(ms)[0]; if (r) pt = ringCentroid(r); }
  if (pt) addPoi(t.name, pt[0], pt[1], kind);
}
log('POIs', pois.length);

// Paradas de colectivo (nodos OSM highway=bus_stop): posición y orientación según la calle más cercana
const busStops = [];
for (const n of nodes.values()) {
  if (!n.tags || n.tags.highway !== 'bus_stop') continue; const p = P.get(n.id); if (!inRect(p, WORLD)) continue;
  let best = null, bd = 30;
  for (const e of gEdges) { const pts = e.pts; for (let i = 1; i < pts.length; i++) { const d = segDist(p[0], p[1], pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); if (d < bd) { bd = d; best = { e, a: pts[i - 1], b: pts[i] }; } } }
  if (!best) continue;
  const dx = best.b[0] - best.a[0], dz = best.b[1] - best.a[1]; const L = Math.hypot(dx, dz) || 1;
  // lado de la calle donde está la parada
  const side = Math.sign((p[0] - best.a[0]) * (-dz) + (p[1] - best.a[1]) * dx) || 1;
  // proyectar sobre el borde de vereda de esa calle
  const t = Math.max(0, Math.min(1, ((p[0] - best.a[0]) * dx + (p[1] - best.a[1]) * dz) / (L * L)));
  const cx = best.a[0] + dx * t, cz = best.a[1] + dz * t; const off = best.e.road.width / 2 + 1.6;
  const x = cx + (-dz / L) * side * off, z = cz + (dx / L) * side * off;
  busStops.push([q1(x), q1(z), Math.round(Math.atan2(-(-dz / L) * side, -(dx / L) * side) * 1000), n.tags.name || '']);
}
log('paradas de colectivo', busStops.length);

// Estatua de la Libertad (Lola Mora) — nodo OSM real en el centro de la plaza
let statue = null;
for (const n of nodes.values()) if (n.tags && /Libertad/.test(n.tags.name || '') && n.tags.tourism === 'artwork') statue = P.get(n.id);

// ---------------------------------------------------------------------------
// 9) Vías férreas
// ---------------------------------------------------------------------------
const rails = [];
for (const w of ways.values()) {
  const t = w.tags; if (!t || t.railway !== 'rail' && t.railway !== 'abandoned' && t.railway !== 'disused') continue;
  if (t.railway !== 'rail') continue;
  const pts = w.nodes.map(id => P.get(id)).filter(Boolean);
  if (pts.some(p => inRect(p, WORLD))) rails.push(pts);
}

// ---------------------------------------------------------------------------
// 10) Relieve de fondo (DEM Terrarium)
// ---------------------------------------------------------------------------
const demTiles = new Map();
for (const f of fs.readdirSync(path.join(RAW, 'dem'))) {
  const [z, x, y] = f.replace('.png', '').split('_').map(Number);
  const png = PNG.sync.read(fs.readFileSync(path.join(RAW, 'dem', f)));
  demTiles.set(`${z}/${x}/${y}`, png);
}
function elevAt(lat, lon, z) {
  const n = 1 << z;
  const fx = (lon + 180) / 360 * n; const r = lat * Math.PI / 180;
  const fy = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n;
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const t = demTiles.get(`${z}/${tx}/${ty}`); if (!t) return null;
  const px = (fx - tx) * 256 - 0.5, py = (fy - ty) * 256 - 0.5;
  const x0 = Math.max(0, Math.min(255, Math.floor(px))), y0 = Math.max(0, Math.min(255, Math.floor(py)));
  const x1 = Math.min(255, x0 + 1), y1 = Math.min(255, y0 + 1); const ax = Math.max(0, Math.min(1, px - x0)), ay = Math.max(0, Math.min(1, py - y0));
  const h = (x, y) => { const i = (y * 256 + x) * 4; return t.data[i] * 256 + t.data[i + 1] + t.data[i + 2] / 256 - 32768; };
  return (h(x0, y0) * (1 - ax) + h(x1, y0) * ax) * (1 - ay) + (h(x0, y1) * (1 - ax) + h(x1, y1) * ax) * ay;
}
const elev = (lat, lon) => { const e = elevAt(lat, lon, 11); return e != null ? e : elevAt(lat, lon, 9); };
const baseElev = elev(ORIGIN.lat, ORIGIN.lon);
function demGrid(x0, z0, x1, z1, step) {
  const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
  const arr = new Int16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    const lon = ORIGIN.lon + x / KX, lat = ORIGIN.lat - z / KY;
    let e = elev(lat, lon); if (e == null) e = baseElev;
    let h = e - baseElev;
    // aplanar la ciudad jugable, transición suave
    const dx = Math.max(WORLD.minX - x, 0, x - WORLD.maxX), dz = Math.max(WORLD.minZ - z, 0, z - WORLD.maxZ);
    const d = Math.hypot(dx, dz); const k = Math.min(1, Math.max(0, (d - 400) / 2500));
    h = h * k * k * (3 - 2 * k) - (1 - k) * 0.3;
    arr[j * nx + i] = Math.round(Math.max(-200, Math.min(6000, h)));
  }
  return { x0, z0, step, nx, nz, data: Buffer.from(arr.buffer).toString('base64') };
}
const demNear = demGrid(-32000, -26000, 8000, 26000, 200);
const demFar = demGrid(-120000, -90000, 40000, 100000, 1000);
log('DEM base', baseElev.toFixed(1), 'm; grillas', demNear.nx + 'x' + demNear.nz, demFar.nx + 'x' + demFar.nz);
// Cristo Bendicente (Cerro San Javier) — 26.7964 S, 65.3610 O; 28 m (Wikipedia)
const CRISTO = { lat: -26.7964, lon: -65.3610 };
const cristoXZ = proj(CRISTO.lon, CRISTO.lat);
const cristoH = elev(CRISTO.lat, CRISTO.lon) - baseElev;

// ---------------------------------------------------------------------------
// 11) Serialización compacta
// ---------------------------------------------------------------------------
const names = []; const nameIdx = new Map();
const nm = s => { if (!s) return -1; if (!nameIdx.has(s)) { nameIdx.set(s, names.length); names.push(s); } return nameIdx.get(s); };
function flatRing(r) { const o = [r.length]; for (const p of r) o.push(q1(p[0]), q1(p[1])); return o; }
function encPoly(outer, holes) { const o = [holes.length + 1, ...flatRing(outer)]; for (const h of holes) o.push(...flatRing(h)); return o; }

const outRoads = [];
for (const r of roads) {
  const pts = r.pts; if (!pts.some(p => inRect(p, WORLD, 50))) continue;
  outRoads.push([r.typeIdx, nm(r.name), r.oneway, r.lanesF, r.lanesB, Math.round(r.width * 10), Math.round(r.parkL * 10), r.speed, pts.length, ...pts.flatMap(p => [q1(p[0]), q1(p[1])])]);
}
const outNodes = []; for (const g of gNodes) outNodes.push(q1(g.x), q1(g.z), g.signal ? 1 : 0);
const outEdges = [];
for (const e of gEdges) {
  const r = e.road;
  outEdges.push([e.a, e.b, r.oneway, r.lanesF, r.lanesB, Math.round(r.width * 10), Math.round(r.parkL * 10), r.speed, r.typeIdx, nm(r.name), e.pts.length, ...e.pts.flatMap(p => [q1(p[0]), q1(p[1])])]);
}
const outBlocks = blocksEx.map(b => encPoly(fromPath(b.outer).map(p => p), b.holes.map(fromPath)));
const innerEx = clipTree(clip(offset(blockPaths, -SIDEWALK, C.JoinType.jtMiter), union(plazaRings.map(toPathPos)), C.ClipType.ctDifference), null, C.ClipType.ctUnion).filter(e => pathArea(e.outer) > 40); // sin plazas
const outInner = innerEx.map(e => encPoly(simplifyRing(fromPath(e.outer), 0.2), e.holes.map(h => simplifyRing(fromPath(h), 0.2))));
const outPed = pedArea.map(p => flatRing(fromPath(p)));
const KIND_IDX = { park: 0, grass: 1, pitch: 2, water: 3, cemetery: 4, rail: 5, parking: 6, plaza: 7, stadium: 8, plazaVerde: 9 };
const outAreas = areasOut.map(a => [KIND_IDX[a.kind], nm(a.name), ...encPoly(simplifyRing(a.outer, 0.2), a.holes.map(h => simplifyRing(h, 0.2)))]);
const outPlazaLayers = plazaLayersOut.map(l => [PAVE_MATS.indexOf(l.mat), l.order, ...encPoly(simplifyRing(l.outer, 0.08), l.holes.map(h => simplifyRing(h, 0.08)))]);
const outPlazaBeds = plazaBedsOut.map(b => [PAVE_MATS.indexOf(b.mat), ...encPoly(simplifyRing(b.outer, 0.08), b.holes.map(h => simplifyRing(h, 0.08)))]);
const outPlazaFeats = plazaFeatsOut.map(f => { const { k, x, z, rot, ...rest } = f; return [FEAT_KINDS.indexOf(k), q1(x), q1(z), Math.round((rot || 0) * 1000), JSON.stringify(rest)]; });
const outParkPaths = parkPathsEx.map(e => encPoly(simplifyRing(fromPath(e.outer), 0.15), e.holes.map(h => simplifyRing(fromPath(h), 0.15))));
const outBuildings = [];
const LM_LIST = ['', 'casa_gobierno', 'san_francisco', 'catedral', 'casa_historica', 'la_merced', 'teatro_sm', 'ex_legislatura', 'mercado_norte', 'mercedes_sosa', 'santo_domingo', 'estacion_mitre', 'correo', 'tribunales', 'colegio_nacional', 'casa_padilla', 'timoteo_navarro', 'jockey_club', 'federacion_economica', 'hotel_plaza', 'caja_popular', 'ex_banco_provincia', 'la_continental', 'ente_turismo', 'hotel_corona'];
// Las plazas no tienen edificios (el dataset ML a veces detecta canteros o monumentos como techos)
{ const before = buildingsOut.length; for (let i = buildingsOut.length - 1; i >= 0; i--) { const b = buildingsOut[i]; if (b.osm || b.lm) continue; const c = ringCentroid(b.rings[0]); if (plazaRings.some(r => pointInRing(c[0], c[1], r))) buildingsOut.splice(i, 1); } log('edificios quitados de plazas', before - buildingsOut.length); }
// Edificios de referencia sin huella OSM propia:
//  * se adopta la huella existente que contiene el punto (Casa Padilla, Museo Timoteo Navarro), o
//  * se arma un lote sobre la línea municipal de San Martín frente a la plaza, ubicado por numeración (aproximado)
{
  const LANDMARK_AT = [{ lm: 'casa_padilla', x: -93, z: -8, h: 6.5, floors: 1 }, { lm: 'timoteo_navarro', x: -81, z: 128, h: 10.5, floors: 2 }];
  for (const L of LANDMARK_AT) { const b = buildingsOut.find(bb => !bb.lm && pointInRing(L.x, L.z, bb.rings[0])); if (b) { b.lm = L.lm; b.h = L.h; b.floors = L.floors; landmarkFootprints[L.lm] = b.rings[0]; } }
  const zf = x => -91.5 + (x + 40) * 0.21, nrm = [0.2055, -0.9787];
  const SM = (xa, xb, D) => [[xa, zf(xa)], [xb, zf(xb)], [xb + nrm[0] * D, zf(xb) + nrm[1] * D], [xa + nrm[0] * D, zf(xa) + nrm[1] * D]];
  // anchos a partir de la proporción de las fotos rectificadas (Commons) y alturas plausibles; empiezan en el borde este del Teatro Mercedes Sosa
  const LOTS = [{ lm: 'caja_popular', r: SM(24, 34.3, 26), h: 17, fl: 5 }, { lm: 'jockey_club', r: SM(34.3, 46.8, 32), h: 16, fl: 3 }, { lm: 'hotel_plaza', r: SM(46.8, 61, 24), h: 15.5, fl: 4 },
    { lm: 'federacion_economica', r: SM(61, 72, 24), h: 9, fl: 2 }, { lm: 'la_continental', r: SM(72, 82.7, 26), h: 26, fl: 8 }];
  for (const L of LOTS) {
    let ring = L.r; if (ringArea(ring) < 0) ring = ring.slice().reverse();
    for (let i = buildingsOut.length - 1; i >= 0; i--) { const b = buildingsOut[i]; if (b.lm || b.osm) continue; const c = ringCentroid(b.rings[0]); if (pointInRing(c[0], c[1], ring)) buildingsOut.splice(i, 1); }
    buildingsOut.push({ rings: [ring], h: L.h, minH: 0, floors: L.fl, style: 7, color: 0, osm: 1, lm: L.lm, name: '' }); landmarkFootprints[L.lm] = ring;
  }
  // Frente sur de la plaza sobre 24 de Septiembre (línea municipal por el frente de 11,1 m de la Casa Nougués en las huellas ML):
  // de oeste a este, ex Gran Hotel Corona en la esquina con 9 de Julio (10 pisos: basamento de 2 niveles + torre del lado este),
  // Casa Nougués (Ente Tucumán Turismo, N° 484: cuerpo principal + patio de acceso con reja) y Casa Serafina. Anchos ±5 m.
  const P24 = [-46.3, 65.9], t24 = [0.9799, 0.1995], n24 = [-0.1995, 0.9799];
  const S24 = (s, n) => [P24[0] + t24[0] * s + n24[0] * n, P24[1] + t24[1] * s + n24[1] * n];
  const LOTS24 = [
    // cuerpo principal = frente ML de 11,1 m; el patio con reja queda al ESTE (foto de Commons 2012 tomada desde la plaza)
    { lm: 'ente_turismo', r: [S24(-1.1, 0), S24(15.3, 0), S24(15.3, 16), S24(-1.1, 16)], h: 14, fl: 3 },
    { lm: 'hotel_corona', r: [S24(-31, 0), S24(-1.1, 0), S24(-1.1, 24), S24(-33.6, 24), S24(-33.6, 2.6)], h: 31.5, fl: 10 },
  ];
  // Alturas verificadas de hospitales y sanatorios (sitios oficiales / La Gaceta; tools/raw/photofacades/places.json):
  // se aplican al edificio que contiene un punto 5 m adentro del frente.
  const BUILDING_AT = [
    { x: -20.6, z: -544.2, floors: 10, style: 3, what: 'Sanatorio 9 de Julio (Torre San Juan, 10 pisos)' },
    { x: 366.6, z: -696.5, floors: 6, style: 3, what: 'Centro Privado de Cardiología (PB + 5)' },
    { x: 104.2, z: -775.2, floors: 3, style: 5, what: 'Sanatorio Modelo (frente de 25 de Mayo, 3 niveles)' },
    { x: -724.2, z: 1119.5, floors: 3, style: 5, what: 'Hospital del Niño Jesús (PB + 2)' },
    { x: 386.3, z: 53.0, floors: 2, style: 0, what: 'Sanatorio Pasquini (PB + 1)' },
  ];
  for (const B of BUILDING_AT) {
    const b = buildingsOut.find(bb => !bb.lm && pointInRing(B.x, B.z, bb.rings[0]));
    if (!b) { log('sin huella para', B.what); continue; }
    b.floors = B.floors; b.h = B.floors * FLOOR_H + (B.floors >= 3 ? 1.0 : 0.6); if (B.style != null) b.style = B.style;
  }
  for (const L of LOTS24) {
    let ring = L.r; if (ringArea(ring) < 0) ring = ring.slice().reverse();
    for (let i = buildingsOut.length - 1; i >= 0; i--) { const b = buildingsOut[i]; if (b.lm) continue; const c = ringCentroid(b.rings[0]); if (pointInRing(c[0], c[1], ring)) buildingsOut.splice(i, 1); }
    buildingsOut.push({ rings: [ring], h: L.h, minH: 0, floors: L.fl, style: 7, color: 0, osm: 1, lm: L.lm, name: '' }); landmarkFootprints[L.lm] = ring;
  }
}
// Medianeras: lados de la huella pegados a otro edificio (el punto a 0.7 m hacia afuera cae dentro de otra huella).
// En la ciudad argentina esos muros son ciegos; se marcan para dibujarlos sin ventanas.
const PG = 20, bgrid = new Map(), bbs = [];
buildingsOut.forEach((b, i) => { const r = b.rings[0]; if (!r || r.length < 3) { bbs.push(null); return; } const bb = r.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]); bbs.push(bb);
  for (let gx = Math.floor(bb[0] / PG); gx <= Math.floor(bb[2] / PG); gx++) for (let gz = Math.floor(bb[1] / PG); gz <= Math.floor(bb[3] / PG); gz++) { const k = gx + ',' + gz; let l = bgrid.get(k); if (!l) { l = []; bgrid.set(k, l); } l.push(i); } });
const insideOther = (x, z, self) => { const l = bgrid.get(Math.floor(x / PG) + "," + Math.floor(z / PG)); if (!l) return -1; for (const j of l) { if (j === self) continue; const bb = bbs[j]; if (!bb || x < bb[0] || x > bb[2] || z < bb[1] || z > bb[3]) continue; if (pointInRing(x, z, buildingsOut[j].rings[0])) return j; } return -1; };
// dirección de la calle más cercana (para distinguir frente/contrafrente de laterales)
const RG = 40, rgrid = new Map();
for (const e of gEdges) for (let k = 1; k < e.pts.length; k++) { const a = e.pts[k - 1], b = e.pts[k]; const cx = Math.floor((a[0] + b[0]) / 2 / RG), cz = Math.floor((a[1] + b[1]) / 2 / RG); for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) { const kk = gx + ',' + gz; let l = rgrid.get(kk); if (!l) { l = []; rgrid.set(kk, l); } l.push([a, b]); } }
const nearestRoadDir = (x, z) => { const l = rgrid.get(Math.floor(x / RG) + ',' + Math.floor(z / RG)); if (!l) return null; let best = null, bd = 60; for (const [a, b] of l) { const d = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < bd) { bd = d; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; best = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, d]; } } return best; };
const outParty = []; let nParty = 0;
for (let bi = 0; bi < buildingsOut.length; bi++) {
  const b = buildingsOut[bi];
  const rings = b.rings.filter(r => r.length >= 3);
  if (!rings.length) continue;
  if (ringArea(rings[0]) < 0) rings[0] = rings[0].slice().reverse(); // exterior positivo (el decodificador no lo invierte)
  let party = '';
  if (b.h >= 5 && !b.lm) {
    const r = rings[0]; let any = false; const flags = [];
    for (let i = 0; i < r.length; i++) {
      const p0 = r[i], p1 = r[(i + 1) % r.length]; const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz);
      let hits = 0, tallN = 0; if (L > 1.2) { const nx = dz / L, nz = -dx / L; for (const t of [0.2, 0.5, 0.8]) { const j = insideOther(p0[0] + dx * t + nx * 0.7, p0[1] + dz * t + nz * 0.7, bi); if (j >= 0) { hits++; if (buildingsOut[j].h >= b.h * 0.7) tallN++; } } }
      let f = hits >= 2;
      if (f) { // frente o contrafrente (paralelo a la calle): ciego solo si el vecino es casi tan alto; laterales: siempre
        const rd = nearestRoadDir((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
        if (rd && Math.abs(rd[0] * dx / L + rd[1] * dz / L) > 0.85 && tallN < 2) f = false;
      }
      // frente a la calle (para balcones 3D en torres): lado paralelo a una calle cercana y sin vecino pegado
      let front = false;
      if (!f && hits < 2 && b.floors >= 5 && L > 5) { const rd = nearestRoadDir((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2); if (rd && rd[2] < 24 && Math.abs(rd[0] * dx / L + rd[1] * dz / L) > 0.85) front = true; }
      flags.push(f ? '1' : front ? '2' : '0'); if (f || front) any = true; if (f) nParty++;
    }
    if (any) party = flags.join('');
  }
  outParty.push(party);
  outBuildings.push([Math.round(b.h * 10), Math.round((b.minH || 0) * 10), b.floors, b.style, b.color, LM_LIST.indexOf(b.lm), nm(b.name), ...encPoly(rings[0], rings.slice(1))]);
}
log('medianeras marcadas', nParty);
const outTrees = []; for (const t of trees) outTrees.push(q1(t[0]), q1(t[1]), t[2], Math.round(t[3] * 100));
const outLamps = []; for (const l of lamps) outLamps.push(q1(l[0]), q1(l[1]), Math.round(l[2] * 1000));
const outPedLoops = pedLoops.map(flatRing);
const outRails = rails.map(r => [r.length, ...r.flatMap(p => [q1(p[0]), q1(p[1])])]);
const outSigGroups = sigGroups;

const data = {
  v: 1,
  generated: new Date().toISOString(),
  attribution: '© OpenStreetMap contributors (ODbL) · Microsoft Global ML Building Footprints (ODbL) · Terrain Tiles (AWS Open Data / Mapzen, SRTM)',
  origin: ORIGIN, play: PLAY, world: WORLD,
  types: TYPE_LIST, names,
  roads: outRoads, nodes: outNodes, edges: outEdges, sigGroups: outSigGroups,
  blocks: outBlocks, inner: outInner, ped: outPed, areas: outAreas, parkPaths: outParkPaths,
  plazaLayers: outPlazaLayers, plazaBeds: outPlazaBeds, plazaFeats: outPlazaFeats,
  buildings: outBuildings, party: outParty, landmarks: Object.fromEntries(Object.entries(landmarkFootprints).map(([k, r]) => [k, flatRing(r)])),
  trees: outTrees, lamps: outLamps, pedLoops: outPedLoops, rails: outRails, busStops,
  pois, statue: statue ? [q1(statue[0]), q1(statue[1])] : null,
  fountain: plazaOut && plazaOut.fountain ? [q1(plazaOut.fountain.x), q1(plazaOut.fountain.z), q1(plazaOut.fountain.r)] : null,
  demNear, demFar, baseElev: Math.round(baseElev), cristo: [q1(cristoXZ[0]), q1(cristoXZ[1]), Math.round(cristoH)],
};
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const json = JSON.stringify(data);
fs.writeFileSync(path.join(ROOT, 'dist', 'map-data.js'), '/* Datos del mapa de San Miguel de Tucumán. ' + data.attribution + ' */\nwindow.TUC_MAP=' + json + ';\n');
log('map-data.js', (json.length / 1e6).toFixed(2), 'MB; edificios', outBuildings.length, 'manzanas', outBlocks.length, 'aristas', outEdges.length);
