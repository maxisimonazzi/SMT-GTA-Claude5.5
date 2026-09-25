// Dibujo de cartografía (minimapa y mapa completo) a partir de los datos reales.
export const MAPCOL = {
  bg: '#3a3f45', road: '#8d949b', block: '#23272c', park: '#2f5a33', water: '#2d5f8a', rail: '#4b4640', plaza: '#6b6255', ped: '#5c5448', path: '#5f6f55', building: '#2c3137',
};

export class MapIndex {
  constructor(map) {
    this.map = map; this.cell = 120; this.grid = new Map();
    const add = (kind, obj, ring) => {
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of ring) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      obj.bb = [x0, z0, x1, z1];
      for (let i = Math.floor(x0 / this.cell); i <= Math.floor(x1 / this.cell); i++) for (let j = Math.floor(z0 / this.cell); j <= Math.floor(z1 / this.cell); j++) { const k = i + ',' + j; let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push({ kind, obj }); }
    };
    map.blocks.forEach(r => add('block', { rings: r }, r[0]));
    map.areas.forEach(a => add('area', a, a.rings[0]));
    map.ped.forEach(r => add('ped', { rings: r }, r[0]));
  }
  query(x0, z0, x1, z1) {
    const out = new Set();
    for (let i = Math.floor(x0 / this.cell); i <= Math.floor(x1 / this.cell); i++) for (let j = Math.floor(z0 / this.cell); j <= Math.floor(z1 / this.cell); j++) { const a = this.grid.get(i + ',' + j); if (a) for (const it of a) out.add(it); }
    return out;
  }
}
function path(ctx, rings, T) {
  ctx.beginPath();
  for (const r of rings) { for (let i = 0; i < r.length; i++) { const [x, y] = T(r[i][0], r[i][1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath(); }
}
const AREA_FILL = { park: MAPCOL.park, grass: MAPCOL.park, pitch: '#3a6b3c', stadium: '#35613a', cemetery: '#3f5040', water: MAPCOL.water, rail: MAPCOL.rail, parking: '#30353a', plaza: MAPCOL.plaza, plazaVerde: MAPCOL.park };

// Dibuja la zona [x0,z0,x1,z1] con la transformación T(x,z)->[px,py]
export function drawMapArea(ctx, idx, x0, z0, x1, z1, T, opts = {}) {
  const items = idx.query(x0, z0, x1, z1);
  ctx.fillStyle = MAPCOL.road; ctx.fillRect(-10000, -10000, 20000, 20000);
  for (const it of items) if (it.kind === 'block') { path(ctx, it.obj.rings, T); ctx.fillStyle = MAPCOL.block; ctx.fill('evenodd'); }
  for (const it of items) if (it.kind === 'ped') { path(ctx, it.obj.rings, T); ctx.fillStyle = MAPCOL.ped; ctx.fill('evenodd'); }
  for (const it of items) if (it.kind === 'area') { const f = AREA_FILL[it.obj.kind]; if (!f) continue; path(ctx, it.obj.rings, T); ctx.fillStyle = f; ctx.fill('evenodd'); }
  if (opts.buildings) {
    ctx.fillStyle = MAPCOL.building;
    for (const b of opts.buildings) { if (b.rings[0][0][0] < x0 || b.rings[0][0][0] > x1 || b.rings[0][0][1] < z0 || b.rings[0][0][1] > z1) continue; path(ctx, [b.rings[0]], T); ctx.fill(); }
  }
}
