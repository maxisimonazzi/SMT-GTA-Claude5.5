// Relieve de fondo a partir del DEM real (Terrarium/SRTM): Sierra de San Javier al oeste,
// Aconquija al sudoeste, llanura hacia el este. Se dibuja en una pasada de fondo con su propia cámara.
import * as THREE from 'three';
import { aerialFogMaterial } from '../render/sky.js';

const R_EARTH = 6371000;
const lin = (hex) => new THREE.Color(hex).convertSRGBToLinear();
const C_PLAIN = lin('#7a8a58'), C_CANE = lin('#6f8c48'), C_FOREST = lin('#4a6e3a'), C_FOREST2 = lin('#3c5e32'),
  C_GRASS = lin('#8b8656'), C_ROCK = lin('#7d7266'), C_SNOW = lin('#f1f3f6');

function colorFor(h, slope, rnd) {
  const c = new THREE.Color();
  if (h < 120) c.copy(rnd < 0.5 ? C_PLAIN : C_CANE);
  else if (h < 1500) c.copy(C_FOREST).lerp(C_FOREST2, Math.min(1, slope * 1.5));
  else if (h < 2400) c.copy(C_FOREST2).lerp(C_GRASS, (h - 1500) / 900);
  else if (h < 4000) c.copy(C_GRASS).lerp(C_ROCK, (h - 2400) / 1600);
  else if (h < 4600) c.copy(C_ROCK);
  else c.copy(C_ROCK).lerp(C_SNOW, Math.min(1, (h - 4600) / 300));
  return c;
}

function gridMesh(dem, material, exclude) {
  const { nx, nz, x0, z0, step, h } = dem;
  const pos = new Float32Array(nx * nz * 3); const col = new Float32Array(nx * nz * 3);
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; const x = x0 + i * step, z = z0 + j * step;
    let y = h[k];
    const hx = h[j * nx + Math.min(nx - 1, i + 1)] - h[j * nx + Math.max(0, i - 1)], hz = h[Math.min(nz - 1, j + 1) * nx + i] - h[Math.max(0, j - 1) * nx + i];
    const slope = Math.hypot(hx, hz) / (2 * step);
    const c = colorFor(y, slope, rnd());
    const d = Math.hypot(x, z); y -= d * d / (2 * R_EARTH); // curvatura terrestre
    if (exclude && x > exclude.x0 + step && x < exclude.x1 - step && z > exclude.z0 + step && z < exclude.z1 - step) y -= 60;
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx + 1, d = a + nx;
    idx.push(a, c, b, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
}

export function buildTerrain(map) {
  const group = new THREE.Group(); group.name = 'terrain';
  const mat = aerialFogMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const near = map.demNear, far = map.demFar;
  group.add(gridMesh(near, mat, null));
  group.add(gridMesh(far, mat, { x0: near.x0, x1: near.x0 + (near.nx - 1) * near.step, z0: near.z0, z1: near.z0 + (near.nz - 1) * near.step }));
  return group;
}
