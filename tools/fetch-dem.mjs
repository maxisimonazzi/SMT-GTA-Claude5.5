// Descarga tiles de elevación (Terrarium, AWS Open Data / Mapzen) para el fondo de montañas.
import fs from 'fs';
const tiles = [];
function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * (1 << z)); }
function lat2y(lat, z) { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * (1 << z)); }
function range(z, lonA, lonB, latN, latS) {
  for (let x = lon2x(lonA, z); x <= lon2x(lonB, z); x++)
    for (let y = lat2y(latN, z); y <= lat2y(latS, z); y++) tiles.push([z, x, y]);
}
range(11, -65.62, -65.10, -26.50, -27.12);
range(9, -66.40, -64.95, -26.15, -27.75);
console.log('tiles', tiles.length);
for (const [z, x, y] of tiles) {
  const f = `raw/dem/${z}_${x}_${y}.png`;
  if (fs.existsSync(f)) continue;
  const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
  if (!r.ok) { console.log('fail', z, x, y, r.status); continue; }
  fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  console.log('ok', z, x, y);
}
