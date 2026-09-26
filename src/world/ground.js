// Suelo de la ciudad: calzada, manzanas con vereda y cordón, peatonales, plazas/parques, agua,
// senderos, vías férreas y demarcación vial (líneas de carril, sendas peatonales, líneas de detención).
import * as THREE from 'three';
import { GeoBuilder, addHorizontalPolygon } from '../render/geobuilder.js';
import { ringArea } from '../core/util.js';
import { addBackdropUniform } from '../render/sky.js';

export const SIDEWALK_Y = 0.15;
const CHUNK = 400;

function chunkOf(x, z) { return Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); }
function getGB(map, key, opts) { let g = map.get(key); if (!g) { g = new GeoBuilder(opts); map.set(key, g); } return g; }

function addCurbWalls(gb, rings, y0, y1) {
  for (const ring of rings) {
    const A = ringArea(ring); const sgn = A >= 0 ? 1 : -1; const n = ring.length; let u = 0;
    for (let i = 0; i < n; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) % n]; const dx = p1[0] - p0[0], dz = p1[1] - p0[1]; const L = Math.hypot(dx, dz); if (L < 0.01) continue;
      const nx = dz / L * sgn, nz = -dx / L * sgn;
      const a = gb.vert(p1[0], y0, p1[1], nx, 0, nz, u + L, 0), b = gb.vert(p0[0], y0, p0[1], nx, 0, nz, u, 0);
      const c = gb.vert(p0[0], y1, p0[1], nx, 0, nz, u, 0.3), d = gb.vert(p1[0], y1, p1[1], nx, 0, nz, u + L, 0.3);
      gb.quad(a, b, c, d); u += L;
    }
  }
}

export function buildGround(map, tex, opts = {}) {
  const group = new THREE.Group(); group.name = 'ground';
  const W = map.world;
  // --- calzada: plano de asfalto
  const pad = 80;
  const asphaltMat = new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 0.93, metalness: 0, color: 0xffffff });
  tex.asphalt.repeat.set(1, 1);
  {
    const gb = new GeoBuilder();
    const x0 = W.minX - pad, x1 = W.maxX + pad, z0 = W.minZ - pad, z1 = W.maxZ + pad; const s = 1 / 9;
    const a = gb.vert(x0, 0, z0, 0, 1, 0, x0 * s, z0 * s), b = gb.vert(x1, 0, z0, 0, 1, 0, x1 * s, z0 * s), c = gb.vert(x1, 0, z1, 0, 1, 0, x1 * s, z1 * s), d = gb.vert(x0, 0, z1, 0, 1, 0, x0 * s, z1 * s);
    gb.tri(a, c, b); gb.tri(a, d, c);
    const m = new THREE.Mesh(gb.build(), asphaltMat); m.receiveShadow = true; m.name = 'asphalt'; group.add(m);
  }
  // --- anillo exterior (fuera del mapa): terreno urbano difuso
  {
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4f5249 }));
    outer.position.set((W.minX + W.maxX) / 2, -0.08, (W.minZ + W.maxZ) / 2); outer.name = 'outerGround'; group.add(outer);
  }
  // --- manzanas (vereda + cordón)
  const sideMat = new THREE.MeshStandardMaterial({ map: tex.sidewalkAtlas || tex.sidewalk, roughness: 0.9 });
  if (tex.sidewalkAtlas) {
    // tipo de baldosa según tramos de ~9 m (cada frentista hace su vereda)
    sideMat.onBeforeCompile = (sh) => {
      addBackdropUniform(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        {
          vec2 wuv = vMapUv; vec2 cell = floor(wuv / 5.6 + vec2(0.37, 0.61));
          float hh = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 q = vec2(step(0.5, fract(hh * 2.0)), step(0.5, hh));
          vec2 auv = (fract(wuv) * 0.97 + 0.015 + q) * 0.5;
          vec4 sampledDiffuseColor = textureGrad(map, auv, dFdx(wuv) * 0.485, dFdy(wuv) * 0.485);
          diffuseColor *= sampledDiffuseColor;
        }`);
    };
    sideMat.customProgramCacheKey = () => 'sidewalkPatch';
  }
  const curbMat = new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.85, color: 0xd8d6d0 });
  const blockGB = new Map(), curbGB = new Map();
  for (const rings of map.blocks) {
    const c = rings[0][0]; const k = chunkOf(c[0], c[1]);
    addHorizontalPolygon(getGB(blockGB, k), rings, SIDEWALK_Y, 1 / 1.6);
    addCurbWalls(getGB(curbGB, k), rings, -0.02, SIDEWALK_Y);
  }
  for (const [k, gb] of blockGB) { const m = new THREE.Mesh(gb.build(), sideMat); m.receiveShadow = true; m.name = 'blocks' + k; group.add(m); }
  for (const [k, gb] of curbGB) { const m = new THREE.Mesh(gb.build(), curbMat); m.receiveShadow = true; m.name = 'curbs' + k; group.add(m); }

  // --- capas superiores (offset de polígono para evitar z-fighting)
  const layer = (map2, rings, y, uvs, k) => addHorizontalPolygon(getGB(map2, k), rings, y, uvs);
  const mkLayerMat = (params, off) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.95, ...params }); m.polygonOffset = true; m.polygonOffsetFactor = -off; m.polygonOffsetUnits = -off * 2; return m; };
  const pavingMat = mkLayerMat({ map: tex.paving }, 1);
  const grassMat = mkLayerMat({ map: tex.grass, color: 0xffffff }, 2);
  // variación a gran escala del césped (manchas más claras/oscuras y zonas gastadas), para que no se vea plano de lejos
  grassMat.onBeforeCompile = (sh) => {
    addBackdropUniform(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        float n1 = smoothstep(0.22, 0.78, gN(vMapUv * 0.6) * 0.6 + gN(vMapUv * 2.1 + 7.1) * 0.4);
        diffuseColor.rgb *= mix(0.7, 1.2, n1);
        float wn = smoothstep(0.5, 0.74, gN(vMapUv * 0.16 + 3.7));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.9, 0.6) * 1.12, wn * 0.65);
      }`);
  };
  grassMat.customProgramCacheKey = () => 'grassMacro';
  const pitchMat = mkLayerMat({ map: tex.grass, color: 0xb7d99a }, 2);
  const cemMat = mkLayerMat({ map: tex.grass, color: 0xa3a894 }, 2);
  const gravelMat = mkLayerMat({ map: tex.gravel }, 2);
  const parkingMat = mkLayerMat({ map: tex.asphalt, color: 0xbdbdbd }, 2);
  const pathMat = mkLayerMat({ map: tex.paving, color: 0xe8dccb }, 3);
  const patioMat = mkLayerMat({ map: tex.paving, color: 0xc9c4ba }, 1);
  const waterMat = new THREE.MeshStandardMaterial({ map: tex.water, color: 0x9ab7c0, roughness: 0.08, metalness: 0.1 });
  waterMat.polygonOffset = true; waterMat.polygonOffsetFactor = -4; waterMat.polygonOffsetUnits = -8;
  const sets = { patio: new Map(), paving: new Map(), grass: new Map(), pitch: new Map(), cem: new Map(), gravel: new Map(), parking: new Map(), path: new Map(), water: new Map() };
  for (const rings of map.inner) { const c = rings[0][0]; layer(sets.patio, rings, SIDEWALK_Y + 0.002, 1 / 2.4, chunkOf(c[0], c[1])); }
  for (const rings of map.ped) { const c = rings[0][0]; layer(sets.paving, rings, SIDEWALK_Y + 0.004, 1 / 2.0, chunkOf(c[0], c[1])); }
  for (const a of map.areas) {
    const c = a.rings[0][0]; const k = chunkOf(c[0], c[1]);
    switch (a.kind) {
      case 'park': case 'grass': case 'stadium': layer(sets.grass, a.rings, SIDEWALK_Y + 0.01, 1 / 5, k); break;
      case 'pitch': layer(sets.pitch, a.rings, SIDEWALK_Y + 0.012, 1 / 5, k); break;
      case 'cemetery': layer(sets.cem, a.rings, SIDEWALK_Y + 0.01, 1 / 5, k); break;
      case 'rail': layer(sets.gravel, a.rings, SIDEWALK_Y + 0.008, 1 / 3, k); break;
      case 'parking': layer(sets.parking, a.rings, SIDEWALK_Y + 0.008, 1 / 9, k); break;
      case 'plaza': layer(sets.paving, a.rings, SIDEWALK_Y + 0.006, 1 / 2, k); break;
      case 'water': layer(sets.water, a.rings, SIDEWALK_Y + 0.02, 1 / 12, k); break;
    }
  }
  for (const rings of map.parkPaths) { const c = rings[0][0]; layer(sets.path, rings, SIDEWALK_Y + 0.016, 1 / 2.2, chunkOf(c[0], c[1])); }
  const matOf = { patio: patioMat, paving: pavingMat, grass: grassMat, pitch: pitchMat, cem: cemMat, gravel: gravelMat, parking: parkingMat, path: pathMat, water: waterMat };
  for (const [name, m2] of Object.entries(sets)) for (const [k, gb] of m2) {
    if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), matOf[name]); m.receiveShadow = true; m.name = name + k; group.add(m);
  }
  // --- plazas: solados por material (orden = capas), canteros elevados con cordón de hormigón
  if (map.plazaLayers && map.plazaLayers.length) {
    const PV = tex.plazaPave || {};
    const pvMat = {
      ladrillo: [PV.ladrillo, 0xffffff, 1 / 2.5], baldosa: [PV.baldosa, 0xffffff, 1 / 2], granito: [PV.granito, 0xffffff, 1 / 2.4], porfido: [PV.porfido, 0xffffff, 1 / 2.2],
      calcareo: [tex.sidewalk, 0xe9e4da, 1 / 1.6], tierra: [PV.tierra, 0xffffff, 1 / 3], cesped: [tex.grass, 0xffffff, 1 / 5],
    };
    const layerSets = new Map(); // clave mat|orden -> Map(chunk -> GeoBuilder)
    for (const L of map.plazaLayers) {
      const key = L.mat + '|' + L.order; let m2 = layerSets.get(key); if (!m2) { m2 = new Map(); layerSets.set(key, m2); }
      const c = L.rings[0][0]; const cfg = pvMat[L.mat] || pvMat.calcareo;
      addHorizontalPolygon(getGB(m2, chunkOf(c[0], c[1])), L.rings, SIDEWALK_Y + 0.006 + (L.order + 1) * 0.003, cfg[2]);
    }
    for (const [key, m2] of layerSets) {
      const [mat, ord] = key.split('|'); const cfg = pvMat[mat] || pvMat.calcareo; const o = +ord;
      const material = mat === 'cesped' ? grassMat : mkLayerMat({ map: cfg[0], color: cfg[1], roughness: mat === 'granito' ? 0.7 : 0.93 }, 2 + o);
      for (const [k, gb] of m2) { if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), material); m.receiveShadow = true; m.name = 'plz-' + mat + k; group.add(m); }
    }
    const bedGB = new Map(), tierraGB = new Map(), bedCurb = new Map(); const BED_Y = SIDEWALK_Y + 0.11;
    for (const B of map.plazaBeds) {
      const c = B.rings[0][0]; const k = chunkOf(c[0], c[1]);
      addHorizontalPolygon(getGB(B.mat === 'tierra' ? tierraGB : bedGB, k), B.rings, BED_Y, B.mat === 'tierra' ? 1 / 3 : 1 / 5);
      addCurbWalls(getGB(bedCurb, k), B.rings, SIDEWALK_Y - 0.01, BED_Y + 0.03);
    }
    const tierraMat = new THREE.MeshStandardMaterial({ map: PV.tierra || tex.grass, roughness: 0.98, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const bedGrass = grassMat.clone(); bedGrass.polygonOffset = true; bedGrass.polygonOffsetFactor = -3; bedGrass.polygonOffsetUnits = -6; bedGrass.onBeforeCompile = grassMat.onBeforeCompile; bedGrass.customProgramCacheKey = grassMat.customProgramCacheKey;
    for (const [k, gb] of bedGB) { if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), bedGrass); m.receiveShadow = true; m.name = 'plzBed' + k; group.add(m); }
    for (const [k, gb] of tierraGB) { if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), tierraMat); m.receiveShadow = true; m.name = 'plzTierra' + k; group.add(m); }
    for (const [k, gb] of bedCurb) { if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), curbMat); m.receiveShadow = true; m.castShadow = false; m.name = 'plzCurb' + k; group.add(m); }
  }
  // --- vías férreas (balasto + rieles)
  {
    const gb = new GeoBuilder({ color: true });
    const strip = (pts, off, w, y, col) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]; const dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz); if (L < 0.1) continue;
        const rx = -dz / L, rz = dx / L; const o1 = off - w / 2, o2 = off + w / 2;
        const v0 = gb.vert(a[0] + rx * o1, y, a[1] + rz * o1, 0, 1, 0, 0, 0, col), v1 = gb.vert(a[0] + rx * o2, y, a[1] + rz * o2, 0, 1, 0, 0, 0, col);
        const v2 = gb.vert(b[0] + rx * o2, y, b[1] + rz * o2, 0, 1, 0, 0, 0, col), v3 = gb.vert(b[0] + rx * o1, y, b[1] + rz * o1, 0, 1, 0, 0, 0, col);
        gb.tri(v0, v1, v2); gb.tri(v0, v2, v3);
      }
    };
    for (const r of map.rails) { strip(r, 0, 3.0, SIDEWALK_Y + 0.03, [0.33, 0.3, 0.27]); strip(r, -0.72, 0.1, SIDEWALK_Y + 0.07, [0.55, 0.55, 0.58]); strip(r, 0.72, 0.1, SIDEWALK_Y + 0.07, [0.55, 0.55, 0.58]); }
    if (!gb.empty) { const m = new THREE.Mesh(gb.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 })); m.receiveShadow = true; m.name = 'rails'; group.add(m); }
  }
  return { group, waterMat };
}

// ---------------------------------------------------------------------------------------------
// Demarcación vial
// ---------------------------------------------------------------------------------------------
function offsetPolyline(pts, d) {
  const out = []; const n = pts.length;
  for (let i = 0; i < n; i++) {
    let nx = 0, nz = 0;
    if (i > 0) { const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1], L = Math.hypot(dx, dz) || 1; nx += -dz / L; nz += dx / L; }
    if (i < n - 1) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz) || 1; nx += -dz / L; nz += dx / L; }
    const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L;
    // compensación de miter
    let k = 1;
    if (i > 0 && i < n - 1) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], LL = Math.hypot(dx, dz) || 1; const c = nx * (-dz / LL) + nz * (dx / LL); k = 1 / Math.max(0.5, c); }
    out.push([pts[i][0] + nx * d * k, pts[i][1] + nz * d * k]);
  }
  return out;
}
function cumLen(pts) { const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return c; }
function sampleAt(pts, cum, s) {
  let i = 1; while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i]; const L = cum[i] - cum[i - 1] || 1e-6; const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / L));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
}
function lineQuads(gb, pts, s0, s1, w, y, col, dash = 0, gap = 0) {
  const cum = cumLen(pts);
  const addSeg = (sa, sb) => {
    // subdividir en tramos que sigan la polilínea
    let s = sa;
    while (s < sb - 0.01) {
      const e = Math.min(sb, s + 4);
      const A = sampleAt(pts, cum, s), B = sampleAt(pts, cum, e);
      const rx = -A[3], rz = A[2], rx2 = -B[3], rz2 = B[2];
      const v0 = gb.vert(A[0] - rx * w / 2, y, A[1] - rz * w / 2, 0, 1, 0, 0, 0, col), v1 = gb.vert(A[0] + rx * w / 2, y, A[1] + rz * w / 2, 0, 1, 0, 1, 0, col);
      const v2 = gb.vert(B[0] + rx2 * w / 2, y, B[1] + rz2 * w / 2, 0, 1, 0, 1, (e - s) / 2, col), v3 = gb.vert(B[0] - rx2 * w / 2, y, B[1] - rz2 * w / 2, 0, 1, 0, 0, (e - s) / 2, col);
      gb.tri(v0, v1, v2); gb.tri(v0, v2, v3);
      s = e;
    }
  };
  if (!dash) { if (s1 > s0) addSeg(s0, s1); return; }
  for (let s = s0; s < s1; s += dash + gap) addSeg(s, Math.min(s1, s + dash));
}

export function buildMarkings(map, network, tex) {
  const WHITE = [0.92, 0.92, 0.9], YELLOW = [0.95, 0.75, 0.15];
  const gbs = new Map(); const Y = 0.012;
  const core = (x, z) => Math.hypot(x, z) < 2600;
  for (const e of map.edges) {
    const pts = e.pts; const L = network.edgeLen(e); if (L < 6) continue;
    const ra = network.junctionRadius(e.a), rb = network.junctionRadius(e.b);
    const c0 = pts[Math.floor(pts.length / 2)]; const gb = getGB(gbs, chunkOf(c0[0], c0[1]), { color: true });
    const W = e.width, s0 = ra + 4.2, s1 = L - rb - 4.2;
    if (s1 > s0 + 2) {
      if (e.oneway) {
        const n = e.lanesF; const lw = (W - e.parkL) / n;
        for (let k = 1; k < n; k++) lineQuads(gb, offsetPolyline(pts, -W / 2 + e.parkL + k * lw), s0, s1, 0.12, Y, WHITE, 3, 5);
      } else {
        const big = e.type === 'primary' || e.type === 'secondary' || e.type === 'trunk';
        if (big) { lineQuads(gb, offsetPolyline(pts, -0.12), s0, s1, 0.1, Y, YELLOW); lineQuads(gb, offsetPolyline(pts, 0.12), s0, s1, 0.1, Y, YELLOW); }
        else lineQuads(gb, pts, s0, s1, 0.12, Y, YELLOW, 3, 4);
        const nf = e.lanesF, nb = e.lanesB;
        for (let k = 1; k < nf; k++) lineQuads(gb, offsetPolyline(pts, k * (W / 2) / nf), s0, s1, 0.12, Y, WHITE, 3, 5);
        for (let k = 1; k < nb; k++) lineQuads(gb, offsetPolyline(pts, -k * (W / 2) / nb), s0, s1, 0.12, Y, WHITE, 3, 5);
      }
    }
    // sendas peatonales y líneas de detención en cruces
    for (const end of [0, 1]) {
      const node = end === 0 ? e.a : e.b; const nd = map.nodes[node];
      const deg = network.degree(node); if (deg < 3) continue;
      if (!nd.signal && !core(nd.x, nd.z)) continue;
      const r = network.junctionRadius(node);
      if (L < r * 2 + 6) continue;
      const sa = end === 0 ? r + 0.6 : L - r - 3.6, sb = sa + 3.0;
      // cebra: franjas paralelas al eje de la calle
      for (let d = -W / 2 + 0.6; d < W / 2 - 0.4; d += 1.0) lineQuads(gb, offsetPolyline(pts, d + 0.25), sa, sb, 0.5, Y + 0.001, WHITE);
      // línea de detención para el tránsito que llega al nodo
      if (nd.signal) {
        const incoming = end === 1 ? (e.oneway ? [-W / 2 + e.parkL, W / 2] : [0, W / 2]) : (e.oneway ? null : [-W / 2, 0]);
        if (incoming) {
          const sl = end === 1 ? L - r - 4.2 : r + 4.2;
          const P1 = offsetPolyline(pts, (incoming[0] + incoming[1]) / 2); const cum = cumLen(P1);
          const A = sampleAt(P1, cum, sl); const half = (incoming[1] - incoming[0]) / 2 - 0.2;
          const rx = -A[3], rz = A[2];
          const dx = A[2] * 0.2, dz = A[3] * 0.2;
          const v0 = gb.vert(A[0] - rx * half - dx, Y, A[1] - rz * half - dz, 0, 1, 0, 0, 0, WHITE), v1 = gb.vert(A[0] + rx * half - dx, Y, A[1] + rz * half - dz, 0, 1, 0, 1, 0, WHITE);
          const v2 = gb.vert(A[0] + rx * half + dx, Y, A[1] + rz * half + dz, 0, 1, 0, 1, 0.2, WHITE), v3 = gb.vert(A[0] - rx * half + dx, Y, A[1] - rz * half + dz, 0, 1, 0, 0, 0.2, WHITE);
          gb.tri(v0, v1, v2); gb.tri(v0, v2, v3);
        }
      }
    }
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, alphaMap: tex.markings, transparent: true, depthWrite: false });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -4;
  const group = new THREE.Group(); group.name = 'markings';
  for (const [k, gb] of gbs) { if (gb.empty) continue; const m = new THREE.Mesh(gb.build(), mat); m.receiveShadow = true; m.renderOrder = 1; m.name = 'mk' + k; group.add(m); }
  return group;
}
