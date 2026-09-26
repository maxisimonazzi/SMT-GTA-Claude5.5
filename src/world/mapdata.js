// Decodifica window.TUC_MAP (generado por tools/build-map.mjs) a estructuras cómodas.
import { ringArea } from '../core/util.js';

function readRings(arr, i) {
  const n = arr[i++]; const rings = [];
  for (let r = 0; r < n; r++) {
    const m = arr[i++]; const ring = new Array(m);
    for (let k = 0; k < m; k++) { ring[k] = [arr[i] / 10, arr[i + 1] / 10]; i += 2; }
    rings.push(ring);
  }
  return { rings, next: i };
}
// Normaliza orientación: exterior con área positiva, huecos con área negativa
function orient(rings) {
  rings.forEach((r, i) => { const a = ringArea(r); if ((i === 0 && a < 0) || (i > 0 && a > 0)) r.reverse(); });
  return rings;
}
function readPts(arr, i, n) { const pts = new Array(n); for (let k = 0; k < n; k++) { pts[k] = [arr[i] / 10, arr[i + 1] / 10]; i += 2; } return pts; }

export const PAVE_MATS = ['ladrillo', 'baldosa', 'granito', 'porfido', 'calcareo', 'tierra', 'cesped'];
export const FEAT_KINDS = ['ecuestre', 'estatua', 'busto', 'obelisco', 'fuente', 'mastil', 'banco', 'farol', 'juegos', 'glorieta', 'pergola', 'placa', 'calesita', 'kiosco', 'monolito', 'escultura', 'lolamora', 'piramide', 'tunel'];
export const AREA_KINDS = ['park', 'grass', 'pitch', 'water', 'cemetery', 'rail', 'parking', 'plaza', 'stadium', 'plazaVerde'];
export const LANDMARK_IDS = ['', 'casa_gobierno', 'san_francisco', 'catedral', 'casa_historica', 'la_merced', 'teatro_sm', 'ex_legislatura', 'mercado_norte', 'mercedes_sosa', 'santo_domingo', 'estacion_mitre', 'correo', 'tribunales', 'colegio_nacional', 'casa_padilla', 'timoteo_navarro', 'jockey_club', 'federacion_economica', 'hotel_plaza', 'caja_popular', 'ex_banco_provincia', 'la_continental', 'ente_turismo', 'hotel_corona'];

export function decodeMap(raw) {
  const M = {
    origin: raw.origin, play: raw.play, world: raw.world, names: raw.names, types: raw.types,
    attribution: raw.attribution, baseElev: raw.baseElev,
  };
  const nm = i => (i >= 0 ? raw.names[i] : '');
  M.roads = raw.roads.map(r => ({
    type: raw.types[r[0]], name: nm(r[1]), oneway: r[2], lanesF: r[3], lanesB: r[4], width: r[5] / 10, parkL: r[6] / 10, speed: r[7],
    pts: readPts(r, 9, r[8]),
  }));
  M.nodes = [];
  for (let i = 0; i < raw.nodes.length; i += 3) M.nodes.push({ x: raw.nodes[i] / 10, z: raw.nodes[i + 1] / 10, signal: !!raw.nodes[i + 2] });
  M.edges = raw.edges.map(e => ({
    a: e[0], b: e[1], oneway: e[2], lanesF: e[3], lanesB: e[4], width: e[5] / 10, parkL: e[6] / 10, speed: e[7],
    type: raw.types[e[8]], name: nm(e[9]), pts: readPts(e, 11, e[10]),
  }));
  M.sigGroups = raw.sigGroups;
  M.blocks = raw.blocks.map(b => orient(readRings(b, 0).rings));
  M.inner = (raw.inner || []).map(b => orient(readRings(b, 0).rings));
  M.ped = raw.ped.map(p => orient([readPts(p, 1, p[0])]));
  M.areas = raw.areas.map(a => ({ kind: AREA_KINDS[a[0]], name: nm(a[1]), rings: orient(readRings(a, 2).rings) }));
  M.parkPaths = raw.parkPaths.map(p => orient(readRings(p, 0).rings));
  M.plazaLayers = (raw.plazaLayers || []).map(a => ({ mat: PAVE_MATS[a[0]], order: a[1], rings: orient(readRings(a, 2).rings) }));
  M.plazaBeds = (raw.plazaBeds || []).map(a => ({ mat: PAVE_MATS[a[0]], rings: orient(readRings(a, 1).rings) }));
  M.plazaFeats = (raw.plazaFeats || []).map(f => ({ k: FEAT_KINDS[f[0]], x: f[1] / 10, z: f[2] / 10, rot: f[3] / 1000, ...JSON.parse(f[4] || '{}') }));
  M.buildings = raw.buildings.map(b => ({
    h: b[0] / 10, minH: b[1] / 10, floors: b[2], style: b[3], color: b[4], lm: LANDMARK_IDS[b[5]] || '', name: nm(b[6]),
    rings: orient(readRings(b, 7).rings),
  }));
  (raw.party || []).forEach((pm, i) => { if (pm && M.buildings[i]) M.buildings[i].party = pm; });
  M.landmarks = {};
  for (const [k, r] of Object.entries(raw.landmarks)) M.landmarks[k] = orient([readPts(r, 1, r[0])])[0];
  M.trees = []; for (let i = 0; i < raw.trees.length; i += 4) M.trees.push({ x: raw.trees[i] / 10, z: raw.trees[i + 1] / 10, type: raw.trees[i + 2], s: raw.trees[i + 3] / 100 });
  M.lamps = []; for (let i = 0; i < raw.lamps.length; i += 3) M.lamps.push({ x: raw.lamps[i] / 10, z: raw.lamps[i + 1] / 10, a: raw.lamps[i + 2] / 1000 });
  M.pedLoops = raw.pedLoops.map(l => readPts(l, 1, l[0]));
  M.rails = raw.rails.map(r => readPts(r, 1, r[0]));
  M.busStops = (raw.busStops || []).map(b => ({ x: b[0] / 10, z: b[1] / 10, a: b[2] / 1000, name: b[3] }));
  M.pois = raw.pois.map(p => ({ name: p[0], x: p[1], z: p[2], kind: p[3] }));
  M.statue = raw.statue ? { x: raw.statue[0] / 10, z: raw.statue[1] / 10 } : { x: 0, z: 0 };
  M.fountain = raw.fountain ? { x: raw.fountain[0] / 10, z: raw.fountain[1] / 10, r: raw.fountain[2] / 10 } : null;
  M.demNear = decodeDem(raw.demNear); M.demFar = decodeDem(raw.demFar);
  M.cristo = { x: raw.cristo[0] / 10, z: raw.cristo[1] / 10, h: raw.cristo[2] };
  return M;
}
function decodeDem(d) {
  const bin = atob(d.data); const buf = new ArrayBuffer(bin.length); const u8 = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return { x0: d.x0, z0: d.z0, step: d.step, nx: d.nx, nz: d.nz, h: new Int16Array(buf) };
}
export function demSample(dem, x, z) {
  const fx = (x - dem.x0) / dem.step, fz = (z - dem.z0) / dem.step;
  if (fx < 0 || fz < 0 || fx > dem.nx - 1 || fz > dem.nz - 1) return null;
  const i = Math.min(dem.nx - 2, Math.floor(fx)), j = Math.min(dem.nz - 2, Math.floor(fz)); const ax = fx - i, az = fz - j;
  const h = dem.h, n = dem.nx;
  return (h[j * n + i] * (1 - ax) + h[j * n + i + 1] * ax) * (1 - az) + (h[(j + 1) * n + i] * (1 - ax) + h[(j + 1) * n + i + 1] * ax) * az;
}
