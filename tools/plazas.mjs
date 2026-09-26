// Plazas del centro de San Miguel de Tucumán.
// El contorno sale de OSM; el interior (senderos, explanadas, canteros, monumentos, fuentes, árboles) se
// trazó a mano sobre imagen satelital (Esri World Imagery, usada solo como referencia visual) cruzada con
// fotos y descripciones. Donde OSM trae senderos (Independencia, Urquiza) se usan esos.
// Coordenadas locales del juego: x = este, z = sur, en metros; origen en el centro de Plaza Independencia.
//
// Materiales de solado: 'ladrillo' (polvo de ladrillo), 'baldosa' (cerámica roja), 'granito', 'porfido',
// 'calcareo' (baldosa gris de vereda), 'tierra'. Canteros: 'cesped' o 'tierra'.
// Especies (tipos de árbol del juego): 0 tipa, 1 lapacho rosado, 2 naranjo, 3 jacarandá, 4 palmera,
// 5 genérico, 6 lapacho amarillo, 7 fresno, 8 grevillea, 9 palo borracho, 10 ficus/gomero.

export const PAVE_MATS = ['ladrillo', 'baldosa', 'granito', 'porfido', 'calcareo', 'tierra', 'cesped'];
export const FEAT_KINDS = ['ecuestre', 'estatua', 'busto', 'obelisco', 'fuente', 'mastil', 'banco', 'farol', 'juegos', 'glorieta', 'pergola', 'placa', 'calesita', 'kiosco', 'monolito', 'escultura', 'lolamora', 'piramide', 'tunel'];

// Mezclas de especies típicas del arbolado de plazas del centro
const MIX_PLAZA = { 0: 3, 3: 2, 4: 2, 1: 1.5, 6: 1, 10: 1, 9: 1, 7: 1 };

export const PLAZA_DEFS = {
  // Plaza Independencia (remodelada 2019–21): diagonales y ejes de OSM que llegan al círculo central (≈24 m) de la
  // Estatua de la Libertad (mira al oeste, hacia la Casa de Gobierno); Fuente de los Leones ≈30 m al sur bajo un gran ficus;
  // mástil blanco del lado de 25 de Mayo sobre plataformas escalonadas; pórfido con bordes de granito;
  // 2–3 hileras de naranjos en el perímetro, lapachos rosados sobre 24 de Septiembre, grevilleas altas al centro.
  83586371: {
    name: 'Plaza Independencia', seed: 1816,
    perimeter: { w: 8.5, mat: 'porfido' },
    osmPaths: { w: 4.6, mat: 'porfido' },
    circles: [{ x: 2, z: -1, r: 12, mat: 'granito' }, { x: -4, z: 28.5, r: 9.5, mat: 'porfido' }, { x: -49, z: -13, r: 5.5, mat: 'granito' }],
    clear: [[2, -1, 12.5], [-4, 28.5, 10], [-49, -13, 6]],
    features: [{ k: 'mastil', x: -49, z: -13, h: 18, plataforma: 1 }],
    lampStyle: 'colonial', benchSpacing: 9, lampSpacing: 14,
    trees: {
      insetRows: [
        { inset: 2.4, spacing: 6.0, mix: { 2: 1 }, s: 1.05, skip: (x, z) => z > 0.21 * x + 38 },
        { inset: 6.0, spacing: 6.4, mix: { 2: 1 }, s: 1.0 },
      ],
      rows: [{ pts: [[-52, 43], [40, 62]], spacing: 6.2, mix: { 1: 1 }, s: 1.05 }],
      fill: { spacing: 5.8, mix: { 8: 3, 4: 3, 1: 2, 3: 1.5, 0: 1.5, 6: 1 }, edge: 1.3, s: 1.15 },
      explicit: [[5, 38, 10, 1.45]], // gran ficus junto a la fuente
    },
  },
  // Plaza San Martín (Barrio Sur): ecuestre de bronce con el caballo encabritado y el brazo señalando (réplica del de Daumas),
  // sobre pedestal blanco prismático; senderos radiales en asterisco; 3 fuentes chicas (≈3 m) en los senderos; naranjos agrios
  // en el perímetro, palmeras y canteros elevados.
  368765199: {
    name: 'Plaza San Martín', seed: 1778,
    perimeter: { w: 3.2, mat: 'calcareo' },
    circles: [{ x: -682, z: 941, r: 16, mat: 'baldosa' }],
    paths: [
      { pts: [[-730, 866], [-688, 928]], w: 3.6, mat: 'ladrillo' }, { pts: [[-594, 898], [-669, 934]], w: 3.6, mat: 'ladrillo' },
      { pts: [[-626, 1027], [-672, 954]], w: 3.6, mat: 'ladrillo' }, { pts: [[-760, 995], [-692, 952]], w: 3.6, mat: 'ladrillo' },
      { pts: [[-745, 931], [-697, 940]], w: 3.6, mat: 'ladrillo' }, { pts: [[-609, 962], [-667, 946]], w: 3.6, mat: 'ladrillo' },
      { pts: [[-661, 882], [-677, 926]], w: 3.6, mat: 'ladrillo' }, { pts: [[-693, 1011], [-685, 956]], w: 3.6, mat: 'ladrillo' },
    ],
    monuments: [{ k: 'ecuestre', x: -680, z: 940, rot: 0.23 + Math.PI, ped: 6.2, pw: 3.4, pd: 6, scale: 1.9, pose: 'encabritado', brazo: 1, stone: 'marmol', clear: 9, name: 'Monumento al General José de San Martín' }],
    fountains: [{ x: -671, z: 897, r: 1.6, tiers: 1 }, { x: -630, z: 933, r: 1.6, tiers: 1 }, { x: -711, z: 984, r: 1.6, tiers: 1 }],
    trees: {
      insetRows: [{ inset: 1.6, spacing: 6.2, mix: { 2: 1 } }],
      fill: { spacing: 5.6, mix: { 4: 3, 0: 3, 3: 2, 10: 1, 1: 1, 9: 1 }, edge: 1.1, s: 1.15 },
    },
  },
  // Plaza Alberdi (frente a la Estación Mitre, al norte, cruzando Corrientes): monumento de Lola Mora (1904) al centro,
  // grupo piramidal de mármol bajo una cubierta poligonal translúcida; escalinata hacia las vías; tarcos y palmeras.
  87317878: {
    name: 'Plaza Alberdi', seed: 1810,
    perimeter: { w: 3, mat: 'calcareo' },
    circles: [{ x: -728, z: -967, r: 11, mat: 'granito' }],
    paths: [
      { pts: [[-718, -1025], [-726, -978]], w: 5, mat: 'baldosa' }, { pts: [[-730, -956], [-746, -906]], w: 4, mat: 'baldosa' },
      { pts: [[-787, -977], [-739, -968]], w: 3, mat: 'ladrillo' }, { pts: [[-677, -954], [-717, -965]], w: 3, mat: 'ladrillo' },
      { pts: [[-772, -1038], [-735, -976]], w: 3, mat: 'ladrillo' }, { pts: [[-664, -1012], [-720, -974]], w: 3, mat: 'ladrillo' },
    ],
    monuments: [{ k: 'lolamora', x: -728, z: -967, rot: Math.PI + 0.23, clear: 8, name: 'Monumento a Juan Bautista Alberdi (Lola Mora)' }],
    trees: { fill: { spacing: 5.6, mix: { 3: 4, 4: 2, 0: 2, 1: 1, 6: 1 }, edge: 1.1, s: 1.15 }, rows: [{ pts: [[-740, -958], [-716, -952]], spacing: 8, mix: { 4: 1 } }] },
  },
  // Plaza Belgrano (sitio de la Batalla de Tucumán): Pirámide de 1818 al centro (obelisco de mármol con esfera, reja de acero y
  // vidrio sobre solado oscuro); estatua de Belgrano (bronce sobre pedestal de mármol, rodeada por una fuente de cortina de agua);
  // juegos con piso de caucho; palmeras altas. (Ubicación exacta de la estatua: aproximada.)
  83586659: {
    name: 'Plaza Belgrano', seed: 1812,
    perimeter: { w: 3, mat: 'calcareo' },
    circles: [{ x: -1312, z: 754, r: 12, mat: 'granito' }, { x: -1244, z: 764, r: 8, mat: 'granito' }],
    polys: [{ pts: [[-1322, 760], [-1298, 765], [-1302, 782], [-1325, 777]], mat: 'granito' }, { pts: [[-1215, 795], [-1196, 800], [-1200, 816], [-1219, 811]], mat: 'tierra' }],
    paths: [
      { pts: [[-1300, 757], [-1252, 763]], w: 3.5, mat: 'ladrillo' }, { pts: [[-1236, 766], [-1166, 780]], w: 3.5, mat: 'ladrillo' },
      { pts: [[-1250, 700], [-1246, 756]], w: 6, mat: 'ladrillo' }, { pts: [[-1242, 772], [-1228, 830]], w: 6, mat: 'ladrillo' },
      { pts: [[-1355, 760], [-1324, 755]], w: 3, mat: 'ladrillo' }, { pts: [[-1312, 742], [-1318, 713]], w: 3, mat: 'ladrillo' }, { pts: [[-1306, 782], [-1300, 808]], w: 3, mat: 'ladrillo' },
    ],
    monuments: [
      { k: 'piramide', x: -1244, z: 764, rot: 0.23, h: 9, clear: 6, name: 'Pirámide de la Plaza Belgrano (1818)' },
      { k: 'estatua', x: -1312, z: 754, rot: 0.23 + Math.PI / 2, ped: 3.4, pw: 1.8, scale: 1.55, stone: 'marmol', pose: 'brazo', clear: 8, cortina: 6.5, name: 'Estatua de Manuel Belgrano' },
    ],
    features: [{ k: 'juegos', x: -1207, z: 806, rot: 0.23, w: 16, d: 12 }],
    trees: { fill: { spacing: 5.8, mix: { 4: 4, 0: 3, 3: 2, 10: 1, 1: 1 }, edge: 1.1, s: 1.2 } },
  },
  // Plaza Hipólito Yrigoyen (explanada de Tribunales, al sur): gran explanada central de solado rojizo, estatua de Yrigoyen
  // (mármol travertino) sobre pedestal escalonado en el extremo sur, césped y árboles a los lados; faroles de fundición con globo.
  90620241: {
    name: 'Plaza Hipólito Yrigoyen', seed: 1916,
    perimeter: { w: 3, mat: 'calcareo' },
    paths: [{ pts: [[-142, 681], [-157, 746]], w: 16, mat: 'baldosa' }, { pts: [[-212, 697], [-160, 710]], w: 3, mat: 'ladrillo' }, { pts: [[-140, 715], [-78, 730]], w: 3, mat: 'ladrillo' }],
    monuments: [{ k: 'estatua', x: -155, z: 737, rot: 0.23 + Math.PI, ped: 3.2, pw: 1.8, scale: 1.5, mat: 'marmol', stone: 'marmol', clear: 5, name: 'Monumento a Hipólito Yrigoyen' }],
    lampStyle: 'globo',
    trees: { fill: { spacing: 5.4, mix: MIX_PLAZA, edge: 1.1, s: 1.15 } },
  },
  // Plaza Los Decididos de Tucumán (ex Rivadavia; el busto se retiró en 2014): juegos en la mitad oeste, calesita, túnel de agua
  // al centro y monumento a la Batalla de Tucumán con cinco placas (forma no verificada).
  368765197: {
    name: 'Plaza Rivadavia', label: 'Plaza Los Decididos de Tucumán', seed: 1826,
    perimeter: { w: 3, mat: 'calcareo' },
    paths: [{ pts: [[-638, 1046], [-700, 1068], [-772, 1078]], w: 3.2, mat: 'ladrillo' }, { pts: [[-700, 1068], [-716, 1033]], w: 3, mat: 'ladrillo' }, { pts: [[-700, 1068], [-688, 1098]], w: 3, mat: 'ladrillo' }],
    circles: [{ x: -700, z: 1068, r: 7, mat: 'baldosa' }],
    polys: [{ pts: [[-729, 1065], [-748, 1051], [-758, 1064], [-739, 1078]], mat: 'tierra' }, { pts: [[-719, 1051], [-728, 1046], [-735, 1057], [-727, 1063]], mat: 'tierra' }],
    features: [
      { k: 'juegos', x: -743, z: 1064, rot: 0.64, w: 14, d: 11 }, { k: 'juegos', x: -727, z: 1054, rot: 0.64, w: 9, d: 7 },
      { k: 'tunel', x: -700, z: 1068, rot: 0.23, len: 10 }, { k: 'calesita', x: -757, z: 1040 },
      { k: 'monolito', x: -668, z: 1062, rot: 0.23, h: 2.6, w: 1.4, placas: 5, name: 'Monumento a la Batalla de Tucumán' },
    ],
    trees: { fill: { spacing: 5.8, mix: MIX_PLAZA, edge: 1.1, s: 1.15 } },
  },
  // Plaza Urquiza (cerrada desde agosto de 2026 por remodelación; se modela el estado previo): senderos de OSM, laguna con
  // isla y canales (OSM), juegos, calesita histórica, gomero histórico; estatua de Urquiza de pie con capa, Borges sentado
  // en una roca (oeste) y Gardel policromado (lado 25 de Mayo, este).
  87317879: {
    name: 'Plaza Urquiza', seed: 1901,
    perimeter: { w: 3, mat: 'calcareo' },
    osmPaths: { w: 3.2, mat: 'ladrillo' },
    polys: [{ pts: [[137, -1241], [130, -1239], [129, -1227], [134, -1220], [148, -1229], [139, -1243]], mat: 'tierra' }],
    circles: [{ x: 100, z: -1243, r: 6, mat: 'baldosa' }, { x: 176, z: -1245, r: 7, mat: 'granito' }],
    monuments: [
      { k: 'estatua', x: 100, z: -1243, rot: 0.23 + Math.PI, ped: 3, pw: 1.6, scale: 1.5, pose: 'capa', clear: 5, name: 'Justo José de Urquiza (ubicación aproximada)' },
      { k: 'escultura', x: 72, z: -1247, rot: 0.23 - Math.PI / 2, style: 'borges', clear: 3, name: 'Borges' },
      { k: 'escultura', x: 176, z: -1245, rot: 0.23 - Math.PI / 2, style: 'gardel', clear: 3, name: 'Carlos Gardel' },
    ],
    features: [{ k: 'juegos', x: 138, z: -1231, rot: 0.6, w: 13, d: 10 }, { k: 'calesita', x: 150, z: -1196 }],
    fountains: [{ x: 171, z: -1216, r: 2.2, tiers: 1 }],
    trees: { fill: { spacing: 5.6, mix: { 0: 3, 10: 2, 3: 2, 4: 2, 1: 1, 9: 1 }, edge: 1.1, s: 1.15 }, explicit: [[118, -1255, 10, 1.6]] },
  },
};

// ---------------------------------------------------------------------------------------------
// Construcción (usa las utilidades de Clipper de build-map)
// ---------------------------------------------------------------------------------------------
export function buildPlaza(ctx, feature, def) {
  const { C, toPath, fromPath, toPathPos, offset, clip, union, clipTree, pathArea, pointInRing, mulberry32, SC } = ctx;
  const ring = feature.outers[0];
  const base = clip([toPathPos(ring)], offset([toPathPos(ring)], -(def.inset ?? 0.5)), C.ClipType.ctIntersection);
  const circ = (x, z, r, n = 40) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push([x + Math.cos(a) * r, z + Math.sin(a) * r]); } return toPathPos(pts); };
  const line = (pts, w) => { const co = new C.ClipperOffset(2, 0.1 * SC); co.AddPath(toPath(pts), C.JoinType.jtRound, C.EndType.etOpenRound); const sol = new C.Paths(); co.Execute(sol, w / 2 * SC); return sol; };
  const order = []; const paved = new Map();
  const add = (mat, paths) => { if (!paths || !paths.length) return; if (!paved.has(mat)) { paved.set(mat, []); order.push(mat); } paved.get(mat).push(...paths); };
  if (def.pave) add(def.pave, base); // solado de fondo en toda la plaza (canteros encima)
  if (def.perimeter) add(def.perimeter.mat, clip(base, offset(base, -def.perimeter.w), C.ClipType.ctDifference));
  if (def.osmPaths) for (const pl of ctx.footwaysIn(ring)) add(def.osmPaths.mat, line(pl, def.osmPaths.w));
  for (const p of def.paths || []) add(p.mat, line(p.pts, p.w));
  for (const c of def.circles || []) add(c.mat, [circ(c.x, c.z, c.r)]);
  for (const r of def.rings || []) add(r.mat, clip([circ(r.x, r.z, r.r + r.w / 2)], [circ(r.x, r.z, Math.max(0.1, r.r - r.w / 2))], C.ClipType.ctDifference));
  for (const q of def.polys || []) add(q.mat, [toPathPos(q.pts)]);
  const layers = [];
  let allPaved = [];
  const osmWater = union((ctx.waterIn ? ctx.waterIn(ring) : []).map(r => toPathPos(r)));
  for (const mat of order) {
    let u = clip(union(paved.get(mat)), base, C.ClipType.ctIntersection); if (osmWater.length) u = clip(u, osmWater, C.ClipType.ctDifference); allPaved = allPaved.concat(u);
    if (mat === def.pave) continue; // el fondo se emite aparte (debajo de todo)
    for (const e of clipTree(u, null, C.ClipType.ctUnion)) if (pathArea(e.outer) > 0.5) layers.push({ mat, order: order.indexOf(mat), outer: fromPath(e.outer), holes: e.holes.map(fromPath) });
  }
  if (def.pave) for (const e of clipTree(base, null, C.ClipType.ctUnion)) layers.push({ mat: def.pave, order: -1, outer: fromPath(e.outer), holes: e.holes.map(fromPath) });
  // canteros: explícitos (plaza de solado duro con canteros) o = plaza − solados − agua − recortes
  const pavedTop = union(order.filter(m => m !== def.pave).flatMap(m => paved.get(m)));
  const cut = union([...pavedTop, ...osmWater, ...(def.water || []).map(w => toPathPos(w.pts)), ...(def.bedCut || []).map(c => circ(c.x, c.z, c.r))]);
  const bedArea = def.bedPolys ? clip(clip(union(def.bedPolys.map(q => toPathPos(q))), base, C.ClipType.ctIntersection), cut, C.ClipType.ctDifference) : clip(base, cut, C.ClipType.ctDifference);
  const bedsP = clipTree(bedArea, null, C.ClipType.ctUnion).filter(e => pathArea(e.outer) > 4);
  const beds = bedsP.map(e => ({ mat: def.beds || 'cesped', outer: fromPath(e.outer), holes: e.holes.map(fromPath) }));
  const water = (def.water || []).map(w => w.pts);
  // árboles
  const rnd = mulberry32(def.seed || 7);
  const trees = [];
  const feats = [];
  const clearZones = [...(def.monuments || []).map(m => [m.x, m.z, m.clear ?? 8]), ...(def.fountains || []).map(f => [f.x, f.z, f.r + 2.5]), ...(def.clear || [])];
  const pathOnly = union([...(def.osmPaths ? ctx.footwaysIn(ring).flatMap(pl => line(pl, def.osmPaths.w + 1.2)) : []), ...(def.paths || []).flatMap(p => line(p.pts, p.w + 1.2))]).map(fromPath);
  const crossesPath = (x, z) => pathOnly.some(r => pointInRing(x, z, r));
  const isClear = (x, z, pad = 0) => clearZones.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r + pad);
  const pick = (mix) => { const e = Object.entries(mix); const tot = e.reduce((s, [, w]) => s + w, 0); let u = rnd() * tot; for (const [k, w] of e) { u -= w; if (u <= 0) return +k; } return +e[0][0]; };
  const T = def.trees || {};
  for (const row of T.rows || []) {
    const pts = row.pts; let acc = row.spacing / 2;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = acc; s <= L; s += row.spacing) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; if (isClear(x, z)) trees.push([x, z, row.mix ? pick(row.mix) : row.type, (row.s || 1) * (0.9 + rnd() * 0.2)]); }
      acc = ((acc - L) % row.spacing + row.spacing) % row.spacing || row.spacing;
    }
  }
  // hileras que siguen el contorno de la plaza a cierta distancia del borde (p. ej. naranjos en cazuelas)
  for (const ir of T.insetRows || []) {
    for (const rp of offset(base, -ir.inset)) {
      const r = fromPath(rp); let acc = ir.spacing / 2;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s2 = acc; s2 <= L; s2 += ir.spacing) {
          const x = a[0] + (b[0] - a[0]) * s2 / L, z = a[1] + (b[1] - a[1]) * s2 / L;
          if (!isClear(x, z)) continue;
          // no plantar sobre senderos que cruzan la hilera (salvo que la hilera vaya en el solado perimetral)
          if (ir.avoidPaths !== false && crossesPath(x, z)) continue;
          trees.push([x, z, ir.mix ? pick(ir.mix) : ir.type, (ir.s || 1) * (0.9 + rnd() * 0.2)]);
        }
        acc = ((acc - L) % ir.spacing + ir.spacing) % ir.spacing || ir.spacing;
      }
    }
  }
  for (const t of T.explicit || []) trees.push([t[0], t[1], t[2], t[3] || 1]);
  if (T.fill) {
    const sp = T.fill.spacing, jit = T.fill.jitter ?? 0.45;
    for (const bd of beds) {
      const r = bd.outer; const inset = offset([toPathPos(r)], -(T.fill.edge ?? 1.2)); if (!inset.length) continue;
      const rs = inset.map(fromPath);
      const bb = r.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
      for (let x = bb[0] + sp / 2; x < bb[2]; x += sp) for (let z = bb[1] + sp / 2; z < bb[3]; z += sp) {
        const px = x + (rnd() - 0.5) * sp * jit * 2, pz = z + (rnd() - 0.5) * sp * jit * 2;
        if (!rs.some(q => pointInRing(px, pz, q)) || bd.holes.some(h => pointInRing(px, pz, h))) continue;
        if (!isClear(px, pz, 1)) continue;
        if (trees.some(t => Math.hypot(t[0] - px, t[1] - pz) < sp * 0.55)) continue;
        const type = pick(T.fill.mix); trees.push([px, pz, type, (T.fill.s || 1) * (0.85 + rnd() * 0.35)]);
      }
    }
  }
  // monumentos, fuentes y equipamiento explícito
  for (const m of def.monuments || []) feats.push({ ...m });
  for (const f of def.fountains || []) feats.push({ k: 'fuente', ...f });
  for (const f of def.features || []) feats.push({ ...f });
  // bancos y faroles a lo largo de senderos (a ambos lados, alternados), evitando cruces
  const furnLines = [...(def.paths || []).filter(p => p.furnish !== false).map(p => ({ pts: p.pts, w: p.w })), ...(def.osmPaths && def.osmPaths.furnish !== false ? ctx.footwaysIn(ring).map(pts => ({ pts, w: def.osmPaths.w })) : [])];
  const benchSp = def.benchSpacing ?? 10, lampSp = def.lampSpacing ?? 17;
  const placed = [];
  const inBase = (x, z) => base.some(b => pointInRing(x, z, fromPath(b)));
  for (const L of furnLines) {
    const pts = L.pts; let sB = benchSp * 0.6, sL = lampSp * 0.4, side = 1, cum = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.5) continue;
      const tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len, nx = -tz, nz = tx;
      while (sB < cum + len) {
        const s = sB - cum; const x = a[0] + tx * s + nx * side * (L.w / 2 + 0.35), z = a[1] + tz * s + nz * side * (L.w / 2 + 0.35);
        if (inBase(x, z) && isClear(x, z, 1.5) && placed.every(p => Math.hypot(p[0] - x, p[1] - z) > 3.5)) { feats.push({ k: 'banco', x, z, rot: Math.atan2(-nx * side, -nz * side) }); placed.push([x, z]); }
        sB += benchSp; side = -side;
      }
      while (sL < cum + len) {
        const s = sL - cum; const sd = (Math.floor(sL / lampSp) % 2) ? 1 : -1; const x = a[0] + tx * s + nx * sd * (L.w / 2 + 0.25), z = a[1] + tz * s + nz * sd * (L.w / 2 + 0.25);
        if (inBase(x, z) && isClear(x, z, 1) && placed.every(p => Math.hypot(p[0] - x, p[1] - z) > 2.5)) { feats.push({ k: 'farol', x, z, rot: 0, style: def.lampStyle || 'colonial' }); placed.push([x, z]); }
        sL += lampSp;
      }
      cum += len;
    }
  }
  // no plantar árboles encima de bancos, faroles o monumentos
  const blockers = feats.map(f => [f.x, f.z, f.k === 'banco' ? 1.4 : f.k === 'farol' ? 1.0 : (f.clear ?? f.r ?? 3)]);
  const treesOut = trees.filter(t => blockers.every(([x, z, r]) => Math.hypot(t[0] - x, t[1] - z) > r));
  return { layers, beds, water, trees: treesOut, feats };
}

// Plaza genérica para las que no tienen trazado ni datos: vereda perimetral, diagonales y círculo central
export function genericPlazaDef(feature) {
  const r = feature.outers[0]; const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);
  // esquinas: los 4 vértices más alejados del centro en cuadrantes distintos
  const quads = [[], [], [], []];
  for (const p of r) { const a = Math.atan2(p[1] - c[1], p[0] - c[0]); const q = Math.floor(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 2)); quads[q].push(p); }
  const corners = quads.map(q => q.sort((a, b) => Math.hypot(b[0] - c[0], b[1] - c[1]) - Math.hypot(a[0] - c[0], a[1] - c[1]))[0]).filter(Boolean);
  const size = Math.sqrt(Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2));
  const rc = Math.max(4, size * 0.1);
  return {
    generic: true, perimeter: { w: 2.6, mat: 'calcareo' }, beds: 'cesped',
    paths: corners.map(p => ({ pts: [p, c], w: 2.8, mat: 'ladrillo' })),
    circles: [{ x: c[0], z: c[1], r: rc, mat: 'ladrillo' }],
    trees: { fill: { spacing: 6.5, mix: { 2: 2, 5: 2, 0: 1, 1: 1, 3: 1, 4: 1 }, s: 1.1 } },
    lampSpacing: 22, benchSpacing: 12,
  };
}
