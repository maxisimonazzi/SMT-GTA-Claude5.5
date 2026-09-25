// Lugares reales (de OpenStreetMap) usados por las misiones, con puntos de vereda sobre la calle más cercana.
const NICE = [
  [/Casa Hist[oó]rica/i, 'Casa Histórica de la Independencia'],
  [/Terminal de Omnibus/i, 'Terminal de Ómnibus'],
  [/^Mercado del Norte$/i, 'Mercado del Norte'],
  [/^Mercado Dorrego$/i, 'Mercado Dorrego'],
  [/^Plaza Urquiza$/i, 'Plaza Urquiza'], [/^Plaza Belgrano$/i, 'Plaza Belgrano'], [/^Plaza Independencia$/i, 'Plaza Independencia'],
  [/^Plaza Alberdi$/i, 'Plaza Alberdi'], [/^Plaza San Mart[ií]n$/i, 'Plaza San Martín'], [/^Plaza Hip[oó]lito Yrigoyen$/i, 'Plaza Hipólito Yrigoyen'],
  [/^Plaza Libertad$/i, 'Plaza Libertad'], [/^Plaza San Miguel$/i, 'Plaza San Miguel'], [/^Parque 9 de Julio$/i, 'Parque 9 de Julio'],
  [/Hospital [ÁA]ngel Cruz Padilla/i, 'Hospital Padilla'], [/Hospital del Ni[ñn]o Jes[uú]s/i, 'Hospital del Niño Jesús'],
  [/^Teatro Alberdi$/i, 'Teatro Alberdi'], [/^Teatro Mercedes Sosa$/i, 'Teatro Mercedes Sosa'], [/^Teatro de La Paz$/i, 'Teatro de La Paz'],
  [/^Casa de Gobierno$/i, 'Casa de Gobierno'], [/Museo Casa de los Padilla/i, 'Museo Casa de los Padilla'],
  [/Universidad del Norte Santo Tom[aá]s/i, 'UNSTA'], [/Tucum[aá]n CC \(Belgrano\)/i, 'Estación Belgrano'],
  [/^Virgen de La Merced$/i, 'Basílica de La Merced'], [/^San Francisco$/i, 'Iglesia San Francisco'],
  [/Museo Provincial de Bellas Artes/i, 'Museo Timoteo Navarro'], [/^Club Belgrano$/i, 'Club Belgrano'],
  [/Centro Cultural Virla/i, 'Centro Cultural Virla'], [/Hotel del Sol/i, 'Hotel del Sol'], [/Swiss Hotel Metropol/i, 'Hotel Metropol'],
];

export function realPlaces(game) {
  const out = []; const seen = new Set(); const P = game.map.play;
  const push = (name, x, z) => { if (seen.has(name)) return; if (x < P.minX + 60 || x > P.maxX - 60 || z < P.minZ + 60 || z > P.maxZ - 60) return; seen.add(name); out.push({ name, x, z }); };
  for (const p of game.map.pois) for (const [re, nice] of NICE) if (re.test(p.name)) { push(nice, p.x, p.z); break; }
  // hitos sin POI con nombre
  for (const b of game.map.buildings) {
    if (b.lm === 'catedral') { const r = b.rings[0]; push('Catedral', r.reduce((a, q) => a + q[0], 0) / r.length, r.reduce((a, q) => a + q[1], 0) / r.length); }
    if (b.name === 'Teatro San Martín') { const r = b.rings[0]; push('Teatro San Martín', r[0][0], r[0][1]); }
    if (b.name === 'Honorable Legislatura de Tucumán') { const r = b.rings[0]; push('Legislatura', r[0][0], r[0][1]); }
  }
  return out;
}
// Punto de vereda (cordón) de la calle más cercana a un lugar, del lado del lugar
export function curbPoint(game, x, z, extra = 1.3) {
  const hit = game.net.nearestEdge(x, z, 90, e => e.type !== 'motorway' && e.width >= 6);
  if (!hit) return { x, z, road: null };
  const e = hit.e; const T = [0, 0, 0, 0]; const side = hit.side || 1; const s = Math.max(4, Math.min(e.len - 4, hit.s));
  game.net.sample(e, 1, s, side * (e.width / 2 + extra), T);
  const R = [0, 0, 0, 0]; game.net.sample(e, 1, s, side * (e.width / 2 - 1.6), R);
  return { x: T[0], z: T[1], rx: R[0], rz: R[1], road: e, face: Math.atan2(-side * -T[3], -side * T[2]) };
}
// Esquina real (nombres de las dos calles) para direcciones de entrega
export function randomCorner(game, near, rMin, rMax) {
  const net = game.net;
  for (let tries = 0; tries < 60; tries++) {
    const n = net.nodes[Math.floor(Math.random() * net.nodes.length)]; if (n.deg < 3) continue;
    const d = Math.hypot(n.x - near.x, n.z - near.z); if (d < rMin || d > rMax) continue;
    const P = game.map.play; if (n.x < P.minX + 80 || n.x > P.maxX - 80 || n.z < P.minZ + 80 || n.z > P.maxZ - 80) continue;
    const names = [...new Set(n.out.concat(n.inc).map(o => o.e.name).filter(Boolean))];
    if (names.length < 2) continue;
    return { x: n.x, z: n.z, label: `${names[0]} y ${names[1]}`, node: n };
  }
  return null;
}
