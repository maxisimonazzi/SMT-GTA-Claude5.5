// Edificios: extrusión de huellas reales (OSM + Microsoft ML) con atlas de fachadas procedural,
// ventanas iluminadas de noche y techos típicos (membrana, hormigón). Geometría agrupada en chunks.
import * as THREE from 'three';
import { GeoBuilder } from '../render/geobuilder.js';
import { ATLAS_COLS, ATLAS_ROWS, FACADE_PALETTES } from '../render/facades.js';
import { ringArea, ringCentroid, mulberry32, hash2, pointInRing } from '../core/util.js';
import { addBackdropUniform } from '../render/sky.js';

const CHUNK = 250;
const BASE_Y = 0.14;
const BAY = [3.6, 3.8, 4.2, 3.4, 3.8, 4.4, 3.8, 4.2];

// Distancia al borde de la calzada (o peatonal) más cercana: sirve para saber qué muros dan a la calle.
// Los locales con vidriera y cartel sólo van en los frentes; los muros que dan a patios, playones o fondos
// de manzana se dibujan como vivienda común (estilo 4) aunque el edificio sea comercial.
export function makeRoadGap(map) {
  const RG = 50, grid = new Map();
  const add = (a, c, w) => { const x0 = Math.floor(Math.min(a[0], c[0]) / RG), x1 = Math.floor(Math.max(a[0], c[0]) / RG), z0 = Math.floor(Math.min(a[1], c[1]) / RG), z1 = Math.floor(Math.max(a[1], c[1]) / RG);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const k = gx + ',' + gz; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(a[0], a[1], c[0], c[1], w); } };
  for (const e of map.edges || []) for (let k = 0; k + 1 < e.pts.length; k++) add(e.pts[k], e.pts[k + 1], e.width || 7);
  for (const poly of map.ped || []) for (const r of poly) for (let k = 0; k < r.length; k++) add(r[k], r[(k + 1) % r.length], 0);
  return (x, z) => {
    let best = 1e9; const gx = Math.floor(x / RG), gz = Math.floor(z / RG);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = grid.get((gx + i) + ',' + (gz + j)); if (!l) continue;
      for (let q = 0; q < l.length; q += 5) { const ax = l[q], az = l[q + 1], dx = l[q + 2] - ax, dz = l[q + 3] - az; const L2 = dx * dx + dz * dz || 1e-9; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz) - l[q + 4] / 2; if (d < best) best = d; } }
    return best;
  };
}

// Texturas de detalle reales (Poly Haven, CC0): atlas 2×2 de revoque pintado, revoque gris y dos hormigones
function detailTextures() {
  const T = (typeof window !== 'undefined' && window.TUC_TEX) || null; if (!T || !T.detail) return null;
  const mk = (url) => { const img = new Image(); const t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = url; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; return t; };
  return { albedo: mk(T.detail), normal: T.detailN ? mk(T.detailN) : null };
}
export function createBuildingMaterial(atlas, roofTex, lowQuality) {
  const DT = lowQuality ? null : detailTextures();
  const Base = lowQuality ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
  const mat = new Base(lowQuality ? {} : { roughness: 0.88, metalness: 0.0 });
  mat.userData.uniforms = {
    facadeMap: { value: atlas.albedo }, facadeMask: { value: atlas.mask }, facadeNormal: { value: atlas.normal }, roofMap: { value: roofTex }, signMap: { value: atlas.signs || atlas.albedo },
    uNight: { value: 0 }, uLitProb: { value: 0.45 }, uSkyRefl: { value: new THREE.Color(0x9fb6c8) },
    detailMap: { value: DT ? DT.albedo : atlas.albedo }, detailNormal: { value: DT && DT.normal ? DT.normal : atlas.normal },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mat.userData.uniforms); addBackdropUniform(sh);
    if (DT) sh.fragmentShader = '#define USE_DETAIL\n' + sh.fragmentShader;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFac; attribute vec3 aTint;
        varying vec4 vFac; varying vec3 vTint; varying vec2 vFUV;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vFac = aFac; vTint = aTint; vFUV = uv;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D facadeMap, facadeMask, facadeNormal, roofMap, signMap, detailMap, detailNormal;
        uniform float uNight, uLitProb; uniform vec3 uSkyRefl;
        varying vec4 vFac; varying vec3 vTint; varying vec2 vFUV;
        float fh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
        float fGlass = 0.0, fSign = 0.0, fLit = 0.0, fWall = 0.0; vec3 fLitCol = vec3(1.0, 0.8, 0.5); vec2 fAuv = vec2(0.0), fGx = vec2(0.0), fGy = vec2(0.0);
        vec2 fDuv = vec2(0.0), fDgx = vec2(0.0), fDgy = vec2(0.0);
        {
          // semilla cuantizada: los varyings 'constantes' varían en los últimos bits y el hash los amplifica (ruido)
          vec2 fuv = vFUV; float style = floor(vFac.x + 0.5), floors = floor(vFac.y + 0.5), seed = floor(vFac.z * 997.0 + 0.5), kind = vFac.w;
          vec3 albedo;
          if (kind > 1.5) {
            // medianera: revoque gris con juntas de losa, manchas y chorreaduras de humedad
            float fl = fract(fuv.y);
            float band = smoothstep(0.0, 0.035, fl) * smoothstep(1.0, 0.965, fl);
            float n = fh(vec3(floor(fuv.x * 0.7), floor(fuv.y * 0.35), seed));
            float streak = smoothstep(0.72, 1.0, fh(vec3(floor(fuv.x * 2.6), 0.0, seed * 0.3))) * (0.35 + 0.65 * fract(-fuv.y * 0.13));
            albedo = vec3(0.66, 0.64, 0.6) * (0.88 + 0.14 * n) * mix(0.82, 1.0, band) * (1.0 - 0.2 * streak);
            albedo = mix(albedo, albedo * vTint * 1.25, 0.3);
            #ifdef USE_DETAIL
            { vec2 dUV = vec2(fuv.x * 1.9, fuv.y * 1.45); fDuv = fract(dUV) * 0.49 + 0.005 + vec2(0.5, 0.5 * step(0.5, fract(seed * 0.017))); fDgx = dFdx(dUV) * 0.49; fDgy = dFdy(dUV) * 0.49; albedo *= mix(0.74, 1.22, textureGrad(detailMap, fDuv, fDgx, fDgy).r); }
            #endif
          } else if (kind > 0.5) {
            float variant = floor(vFac.z * 3.999);
            vec2 ruv = vec2(fract(fuv.x), (variant + 0.02 + fract(fuv.y) * 0.96) / 4.0);
            albedo = textureGrad(roofMap, ruv, dFdx(fuv) * vec2(1.0, 0.24), dFdy(fuv) * vec2(1.0, 0.24)).rgb * vTint;
          } else {
            float cx = floor(fuv.x), cy = floor(fuv.y);
            float r = fh(vec3(cx, cy, seed * 0.917));
            float variant = step(0.55, r);
            float row = (fuv.y < 1.0) ? variant : 2.0 + variant;
            vec2 l = fract(fuv);
            vec2 auv = vec2((style + 0.012 + l.x * 0.976) / ${ATLAS_COLS}.0, 1.0 - (row + 1.0 - (0.012 + l.y * 0.976)) / ${ATLAS_ROWS}.0);
            vec2 gx = dFdx(fuv) * vec2(0.976 / ${ATLAS_COLS}.0, 0.976 / ${ATLAS_ROWS}.0), gy = dFdy(fuv) * vec2(0.976 / ${ATLAS_COLS}.0, 0.976 / ${ATLAS_ROWS}.0);
            vec3 a = textureGrad(facadeMap, auv, gx, gy).rgb;
            vec3 m = textureGrad(facadeMask, auv, gx, gy).rgb;
            // cartel del comercio (planta baja comercial): texto genérico elegido por local
            if (style == 1.0 && fuv.y < 1.0 && m.b > 0.5) {
              vec2 sl = vec2((l.x - 0.0184) / 0.9632, (l.y - 0.869) / 0.1105);
              if (sl.x > 0.0 && sl.x < 1.0 && sl.y > 0.0 && sl.y < 1.0) {
                float si = floor(fh(vec3(cx * 1.31, 5.3, seed * 0.77)) * 63.999);
                vec2 suv = vec2((mod(si, 2.0) + sl.x) / 2.0, 1.0 - (floor(si / 2.0) + 1.0 - sl.y) / 32.0);
                vec2 sk = vec2(0.5 / 0.9632, 1.0 / (32.0 * 0.1105)); a = textureGrad(signMap, suv, dFdx(fuv) * sk, dFdy(fuv) * sk).rgb;
              }
            }
            if (fuv.y >= floors) { a = vec3(0.80); m = vec3(0.0, 1.0, 0.0); } else { fWall = 1.0; fAuv = auv; fGx = gx; fGy = gy; }
            albedo = mix(a, a * vTint * 1.2, m.g);
            fGlass = m.r; fSign = m.b;
            #ifdef USE_DETAIL
            {
              // grano real del material (revoque u hormigón según el estilo), en paños de ~2 m
              vec2 dUV = vec2(fuv.x * 1.9, fuv.y * 1.45);
              float dq = (style == 2.0 || style == 3.0) ? 2.0 + step(0.5, fract(seed * 0.013)) : step(0.5, fract(seed * 0.021));
              vec2 qo = vec2(mod(dq, 2.0), floor(dq / 2.0)) * 0.5;
              fDuv = fract(dUV) * 0.49 + 0.005 + qo; fDgx = dFdx(dUV) * 0.49; fDgy = dFdy(dUV) * 0.49;
              float dg = textureGrad(detailMap, fDuv, fDgx, fDgy).r;
              albedo *= mix(1.0, mix(0.78, 1.2, dg), (1.0 - fGlass) * m.g);
            }
            #endif
            float lr = fh(vec3(cx * 1.7 + 3.1, cy * 2.3, seed * 0.133));
            fLit = step(lr, (fuv.y < 1.0) ? uLitProb * 0.55 : uLitProb);
            float lc = fh(vec3(cy + 0.37, cx + 0.71, seed * 0.051));
            fLitCol = (lc < 0.62 ? vec3(1.0, 0.7, 0.36) : (lc < 0.9 ? vec3(0.95, 0.92, 0.82) : vec3(0.55, 0.7, 1.0))) * (0.45 + 0.75 * fract(lc * 7.13));
            // gradiente interior (techo más iluminado)
            fLitCol *= 0.75 + 0.35 * smoothstep(0.1, 0.9, fract(fuv.y));
          }
          diffuseColor.rgb *= albedo;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (fWall > 0.5) {
          vec3 fn = textureGrad(facadeNormal, fAuv, fGx, fGy).xyz * 2.0 - 1.0;
          #ifdef USE_DETAIL
          { vec3 dn = textureGrad(detailNormal, fDuv, fDgx, fDgy).xyz * 2.0 - 1.0; fn.xy += dn.xy * 0.55 * (1.0 - fGlass); }
          #endif
          vec3 fB = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          vec3 fT = normalize(cross(fB, normal));
          normal = normalize(fT * fn.x + fB * fn.y + normal * max(fn.z, 0.2));
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uSkyRefl * fGlass * (0.12 + 0.55 * fres) * (1.0 - uNight * 0.85);
          totalEmissiveRadiance += uNight * fGlass * fLit * fLitCol * 0.95;
          totalEmissiveRadiance += uNight * fSign * diffuseColor.rgb * 1.3;
        }`);
    if (!lowQuality) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.18, fGlass);`);
    }
  };
  mat.customProgramCacheKey = () => 'facade' + (lowQuality ? 'L' : 'S') + (DT ? 'D' : '');
  return mat;
}

const tmpColor = new THREE.Color();
function tintFor(b, rnd) {
  const s = b.style; let pal;
  if (s === 3) pal = FACADE_PALETTES.glass; else if (s === 6) pal = FACADE_PALETTES.brick;
  else if (s === 2) pal = FACADE_PALETTES.modern; else if (s === 7) pal = FACADE_PALETTES.stone;
  else pal = FACADE_PALETTES.plaster;
  tmpColor.set(pal[(b.color + Math.floor(rnd() * 3)) % pal.length]).convertSRGBToLinear();
  return [tmpColor.r, tmpColor.g, tmpColor.b];
}
const ROOF_TINTS = [[1, 1, 1], [0.95, 0.95, 0.95], [1, 1, 1], [0.98, 0.98, 0.98]];

export function addBuildingGeometry(gb, b, opts = {}) {
  const rnd = mulberry32(hash2(b.rings[0][0][0], b.rings[0][0][1]));
  const style = b.style;
  const tint = opts.tint || tintFor(b, rnd);
  const floors = Math.max(1, b.floors || Math.round(b.h / 3.1));
  const parapet = floors >= 3 ? 1.0 : 0.6;
  const floorH = Math.max(2.6, (b.h - parapet) / floors);
  const y0 = BASE_Y + (b.minH || 0), y1 = BASE_Y + b.h;
  const seed = rnd();
  const bay = BAY[style] || 3.8;
  const exWall = { aFac: [style, floors, seed, 0], aTint: tint }, exParty = { aFac: [style, floors, seed, 2], aTint: tint };
  const exRear = style === 1 ? { aFac: [4, floors, seed, 0], aTint: tint } : exWall; // contrafrente de un comercio: vivienda común
  for (let ri = 0; ri < b.rings.length; ri++) { const ring = b.rings[ri];
    const A = ringArea(ring); const sgn = A >= 0 ? 1 : -1; const n = ring.length;
    for (let i = 0; i < n; i++) {
      const p0 = ring[i], p1 = ring[(i + 1) % n];
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1]; const L = Math.hypot(dx, dz); if (L < 0.05) continue;
      const nx = dz / L * sgn, nz = -dx / L * sgn; // normal exterior
      const bays = L < bay * 0.6 ? L / bay : Math.max(1, Math.round(L / bay));
      const v0 = (y0 - BASE_Y) / floorH, v1 = (y1 - BASE_Y) / floorH;
      // desde afuera: p1 a la izquierda (u=0), p0 a la derecha (u=bays)
      let ex = ri === 0 && b.party && b.party[i] === '1' ? exParty : exWall; // medianera ciega
      if (ex === exWall && exRear !== exWall && opts.roadGap && L > 1.5 && opts.roadGap((p0[0] + p1[0]) / 2 + nx * 1.2, (p0[1] + p1[1]) / 2 + nz * 1.2) > 9) ex = exRear;
      const a = gb.vert(p1[0], y0, p1[1], nx, 0, nz, 0, v0, null, ex);
      const bb = gb.vert(p0[0], y0, p0[1], nx, 0, nz, bays, v0, null, ex);
      const c = gb.vert(p0[0], y1, p0[1], nx, 0, nz, bays, v1, null, ex);
      const d = gb.vert(p1[0], y1, p1[1], nx, 0, nz, 0, v1, null, ex);
      gb.quad(a, bb, c, d);
    }
  }
  // balcones corridos 3D en torres de departamentos (solo en los frentes a la calle)
  if (!opts.noRoofBox && b.party && floors >= 5 && (style === 2 || style === 5) && opts.balconies !== false) {
    const ring = b.rings[0], n = ring.length; const railGlass = rnd() < 0.6;
    for (let i = 0; i < n; i++) {
      if (b.party[i] !== '2') continue;
      const p0 = ring[i], p1 = ring[(i + 1) % n]; const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz); if (L < 6) continue;
      const nx = dz / L, nz = -dx / L, tx = dx / L, tz = dz / L; const m0 = L * 0.12, m1 = L * 0.88;
      for (let k = 1; k < floors; k++) addBalcony(gb, p0[0] + tx * m0, p0[1] + tz * m0, p0[0] + tx * m1, p0[1] + tz * m1, nx, nz, y0 + k * floorH, 1.05, railGlass);
    }
  }
  // techo
  // techos: membrana aluminizada y hormigón predominan; membrana roja y blanca en menor medida
  const ru = rnd(); const roofVar = ru < 0.38 ? 0 : ru < 0.52 ? 1 : ru < 0.86 ? 2 : 3;
  const exRoof = { aFac: [style, floors, (roofVar + 0.5) / 4, 1], aTint: ROOF_TINTS[roofVar] };
  const contour = b.rings[0].map(p => new THREE.Vector2(p[0], p[1]));
  const holes = b.rings.slice(1).map(r => r.map(p => new THREE.Vector2(p[0], p[1])));
  let tris = null; try { tris = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { tris = null; }
  if (tris) {
    const all = contour.concat(...holes); const base = gb.n;
    for (const p of all) gb.vert(p.x, y1, p.y, 0, 1, 0, p.x / 7, p.y / 7, null, exRoof);
    for (const t of tris) {
      const a = all[t[0]], bq = all[t[1]], c = all[t[2]];
      const cross = (bq.x - a.x) * (c.y - a.y) - (bq.y - a.y) * (c.x - a.x);
      if (cross < 0) gb.tri(base + t[0], base + t[1], base + t[2]); else gb.tri(base + t[0], base + t[2], base + t[1]);
    }
  }
  // tanque de agua en la azotea (muy típico en Tucumán): plástico negro/beige sobre base de ladrillo o fibrocemento gris
  if (opts.tanks && !opts.noRoofBox && floors <= 14 && rnd() < 0.42) {
    const c = ringCentroid(b.rings[0]); const area = Math.abs(ringArea(b.rings[0]));
    if (area > 40) {
      const k = rnd(); const plastic = k < 0.7; const r = plastic ? 0.6 : 0.85, th = plastic ? 1.15 : 1.05;
      const tx = c[0] + (rnd() - 0.5) * 2.5, tz = c[1] + (rnd() - 0.5) * 2.5;
      if (pointInRing(tx, tz, b.rings[0]) && pointInRing(tx + 1.1, tz, b.rings[0]) && pointInRing(tx - 1.1, tz, b.rings[0]) && pointInRing(tx, tz + 1.1, b.rings[0]) && pointInRing(tx, tz - 1.1, b.rings[0])) {
        const col = plastic ? (k < 0.52 ? [0.045, 0.045, 0.05] : [0.62, 0.55, 0.42]) : [0.52, 0.52, 0.5];
        const baseH = plastic ? 0.35 + rnd() * 0.5 : 0.25;
        addBox(gb, tx, tz, y1, y1 + baseH, r * 0.95, plastic ? [0.62, 0.36, 0.26] : [0.6, 0.59, 0.56]);
        addTank(gb, tx, tz, y1 + baseH, r, th, col);
      }
    }
  }
  // sala de máquinas en edificios altos
  if (floors >= 6 && !opts.noRoofBox) {
    const c = ringCentroid(b.rings[0]); const area = Math.abs(ringArea(b.rings[0]));
    if (pointInRing(c[0], c[1], b.rings[0]) && area > 120) {
      const s = Math.min(7, Math.sqrt(area) * 0.28), h = 3.2;
      const box = { rings: [[[c[0] - s, c[1] - s], [c[0] + s, c[1] - s], [c[0] + s, c[1] + s], [c[0] - s, c[1] + s]]], h: b.h + h, minH: b.h, floors: 1, style: 5, color: 0 };
      addBuildingGeometry(gb, box, { tint: [0.75, 0.74, 0.72], noRoofBox: true });
      if (opts.tanks) { addBox(gb, c[0] + s * 0.4, c[1], y1 + h, y1 + h + 0.4, 1.3, [0.6, 0.59, 0.56]); addTank(gb, c[0] + s * 0.4, c[1], y1 + h + 0.4, 1.2, 1.6, [0.5, 0.5, 0.49]); }
    }
  }
}

export function buildBuildings(map, material, skip = new Set(), opts = {}) {
  const chunks = new Map();
  if (!opts.roadGap) opts = { ...opts, roadGap: makeRoadGap(map) };
  const group = new THREE.Group(); group.name = 'buildings';
  map.buildings.forEach((b, i) => {
    if (b.lm && skip.has(b.lm)) return;
    const c = b.rings[0][0]; const k = Math.floor(c[0] / CHUNK) + ',' + Math.floor(c[1] / CHUNK);
    let gb = chunks.get(k); if (!gb) { gb = new GeoBuilder({ extra: { aFac: 4, aTint: 3 } }); chunks.set(k, gb); }
    addBuildingGeometry(gb, b, opts);
    void i;
  });
  const meshes = [];
  for (const [k, gb] of chunks) {
    if (gb.empty) continue;
    const mesh = new THREE.Mesh(gb.build(), material);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'bchunk' + k;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    group.add(mesh); meshes.push(mesh);
  }
  return { group, meshes };
}

// Primitivas de azotea con el material de fachadas: floors = 0 → color liso teñido (sin atlas)
// Balcón: losa de 14 cm que sobresale `d` m y baranda (vidrio oscuro o metálica clara)
function addBalcony(gb, ax, az, bx, bz, nx, nz, y, d, glass) {
  const slab = { aFac: [5, 0, 0.5, 0], aTint: [0.78, 0.77, 0.74] }, rail = { aFac: [5, 0, 0.5, 0], aTint: glass ? [0.16, 0.2, 0.23] : [0.85, 0.85, 0.83] };
  const quad = (p, nrm, ex) => { const v = p.map(q => gb.vert(q[0], q[1], q[2], nrm[0], nrm[1], nrm[2], 0, 0, null, ex)); gb.quad(v[0], v[1], v[2], v[3]); };
  const ox = nx * d, oz = nz * d, t = 0.14, yb = y - t;
  // cara superior, inferior, frente y laterales de la losa
  quad([[ax, y, az], [ax + ox, y, az + oz], [bx + ox, y, bz + oz], [bx, y, bz]].reverse(), [0, 1, 0], slab);
  quad([[ax, yb, az], [ax + ox, yb, az + oz], [bx + ox, yb, bz + oz], [bx, yb, bz]], [0, -1, 0], slab);
  quad([[bx + ox, yb, bz + oz], [ax + ox, yb, az + oz], [ax + ox, y, az + oz], [bx + ox, y, bz + oz]], [nx, 0, nz], slab);
  // baranda (1 m) en el borde
  const h = 0.95, ri = 0.04;
  quad([[bx + ox - nx * ri, y, bz + oz - nz * ri], [ax + ox - nx * ri, y, az + oz - nz * ri], [ax + ox - nx * ri, y + h, az + oz - nz * ri], [bx + ox - nx * ri, y + h, bz + oz - nz * ri]], [nx, 0, nz], rail);
  quad([[ax + ox - nx * ri, y, az + oz - nz * ri], [bx + ox - nx * ri, y, bz + oz - nz * ri], [bx + ox - nx * ri, y + h, bz + oz - nz * ri], [ax + ox - nx * ri, y + h, az + oz - nz * ri]], [-nx, 0, -nz], rail);
}
function addBox(gb, x, z, ya, yb, hw, tint) {
  const ex = { aFac: [5, 0, 0.5, 0], aTint: tint };
  const P = [[x - hw, z - hw], [x + hw, z - hw], [x + hw, z + hw], [x - hw, z + hw]];
  for (let i = 0; i < 4; i++) {
    const p0 = P[i], p1 = P[(i + 1) % 4]; const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz);
    const nx = dz / L, nz = -dx / L; // área positiva (misma convención que las paredes) → normal exterior
    const a = gb.vert(p1[0], ya, p1[1], nx, 0, nz, 0, 0, null, ex), b = gb.vert(p0[0], ya, p0[1], nx, 0, nz, 0, 0, null, ex);
    const c = gb.vert(p0[0], yb, p0[1], nx, 0, nz, 0, 0, null, ex), d = gb.vert(p1[0], yb, p1[1], nx, 0, nz, 0, 0, null, ex);
    gb.quad(a, b, c, d);
  }
  const t = P.map(p => gb.vert(p[0], yb, p[1], 0, 1, 0, 0, 0, null, ex)); gb.quad(t[3], t[2], t[1], t[0]);
}
function addTank(gb, x, z, y, r, h, tint) {
  const ex = { aFac: [5, 0, 0.5, 0], aTint: tint }; const n = 8;
  const top = [];
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const v0 = gb.vert(x + c1 * r, y, z + s1 * r, c1, 0, s1, 0, 0, null, ex), v1 = gb.vert(x + c0 * r, y, z + s0 * r, c0, 0, s0, 0, 0, null, ex);
    const v2 = gb.vert(x + c0 * r, y + h, z + s0 * r, c0, 0, s0, 0, 0, null, ex), v3 = gb.vert(x + c1 * r, y + h, z + s1 * r, c1, 0, s1, 0, 0, null, ex);
    gb.quad(v0, v1, v2, v3);
    top.push([x + c0 * r * 0.97, z + s0 * r * 0.97]);
  }
  const ctr = gb.vert(x, y + h + 0.12, z, 0, 1, 0, 0, 0, null, ex); const ids = top.map(p => gb.vert(p[0], y + h, p[1], 0, 1, 0, 0, 0, null, ex));
  for (let i = 0; i < n; i++) gb.tri(ctr, ids[(i + 1) % n], ids[i]);
}
