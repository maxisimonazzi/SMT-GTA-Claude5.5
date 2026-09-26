// Árboles (tipas, lapachos rosados, naranjos, jacarandás, palmeras) y luminarias, instanciados con
// conjunto cercano dinámico (se recalcula periódicamente según la cámara).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/util.js';
import { addBackdropUniform } from '../render/sky.js';

// Textura de follaje (racimos de hojas en escala de grises) para mapear en triplanar sobre las copas
function leafTexture() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const r = mulberry32(31);
  x.fillStyle = 'rgb(70,70,70)'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < 1400; i++) {
    const px = r() * N, py = r() * N, s = 3 + r() * 7, a = r() * Math.PI, v = Math.floor(90 + r() * 165);
    for (const [dx, dy] of [[0, 0], [-N, 0], [N, 0], [0, -N], [0, N]]) { x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.ellipse(px + dx, py + dy, s, s * 0.45, a, 0, Math.PI * 2); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
function leafMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const tex = leafTexture();
  m.onBeforeCompile = (sh) => {
    addBackdropUniform(sh); sh.uniforms.leafMap = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + String.fromCharCode(10) + 'attribute float aLeaf; varying float vLeaf; varying vec3 vLeafP; varying vec3 vLeafN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = aLeaf;
        #ifdef USE_INSTANCING
          vLeafP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vLeafN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        #else
          vLeafP = (modelMatrix * vec4(transformed, 1.0)).xyz; vLeafN = normalize(mat3(modelMatrix) * normal);
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + String.fromCharCode(10) + 'uniform sampler2D leafMap; varying float vLeaf; varying vec3 vLeafP; varying vec3 vLeafN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float leafT = 1.0;
        if (vLeaf > 0.5) {
          vec3 bw = pow(abs(vLeafN), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
          vec3 lp = vLeafP * 0.85;
          leafT = texture2D(leafMap, lp.zy).r * bw.x + texture2D(leafMap, lp.xz).r * bw.y + texture2D(leafMap, lp.xy).r * bw.z;
          diffuseColor.rgb *= mix(0.5, 1.28, leafT);
        }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (vLeaf > 0.5) { float ndv = abs(dot(normal, normalize(vViewPosition))); if (ndv < 0.42 && leafT < (0.42 - ndv) * 2.4) discard; }`);
  };
  m.customProgramCacheKey = () => 'leafy';
  return m;
}
// Agrega el atributo aLeaf (0 = tronco / palmera, 1 = copa) y fusiona
function finish(parts, leafy = true) {
  return mergeGeometries(parts.map((g, i) => { g = ni(g); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(leafy && i > 0 ? 1 : 0), 1)); return g; }));
}

function colorize(geo, fn) {
  const pos = geo.attributes.position; const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { const c = fn(pos.getX(i), pos.getY(i), pos.getZ(i), i); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
  // manchas (flores/frutos) por triángulo completo, no por vértice
  if (geo.userData.speck && !geo.index) { const [sc, sp] = geo.userData.speck; for (let t = 0; t + 2 < pos.count; t += 3) if (Math.random() < sp) for (let k = 0; k < 3; k++) col.set(sc, (t + k) * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
function blob(radius, detail, sx, sy, sz, cx, cy, cz, rnd, jitter = 0.18) {
  // icosaedro indexado (normales suaves) con desplazamiento coherente por vértice
  let g = new THREE.IcosahedronGeometry(radius, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position; const off = rnd() * 100;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + off) * 43758.5453; const k = 1 + ((h - Math.floor(h)) - 0.5) * jitter * 2;
    p.setXYZ(i, x * sx * k + cx, y * sy * k + cy, z * sz * k + cz);
  }
  g.computeVertexNormals();
  const ng = g.toNonIndexed(); ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
  return ng;
}
const ni = (g) => (g.index ? g.toNonIndexed() : g);
const lin = (hex) => { const c = new THREE.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
function canopyColor(base, dark, rnd) {
  const b = lin(base), d = lin(dark);
  return (x, y, z) => { const t = Math.min(1, Math.max(0, y)); const c = [d[0] + (b[0] - d[0]) * t, d[1] + (b[1] - d[1]) * t, d[2] + (b[2] - d[2]) * t]; const v = 0.92 + rnd() * 0.16; return [c[0] * v, c[1] * v, c[2] * v]; };
}
const speck = (g, hex, p) => { g.userData.speck = [lin(hex), p]; return g; };
function trunkGeo(h, r0, r1, col) { const g = new THREE.CylinderGeometry(r1, r0, h, 6, 1); g.translate(0, h / 2, 0); return colorize(g, () => lin(col)); }

export function makeTreeGeometries(detail = 1) {
  const rnd = mulberry32(99); const D = detail >= 2 ? 2 : 1;
  const list = [];
  // 0 tipa: copa ancha y aplanada
  {
    const t = trunkGeo(5.5, 0.38, 0.25, '#8a7560');
    const parts = [t];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; parts.push(blob(2.6, D, 1.25, 0.6, 1.25, Math.cos(a) * 2.2, 6.4 + rnd() * 0.8, Math.sin(a) * 2.2, rnd)); }
    parts.push(blob(3.0, D, 1.2, 0.7, 1.2, 0, 7.4, 0, rnd));
    for (let i = 1; i < parts.length; i++) { const y0 = 5.4, y1 = 9.2; colorize(parts[i], (x, y) => canopyColor('#7ea653', '#3a6230', rnd)(0, (y - y0) / (y1 - y0), 0)); }
    list.push(finish(parts));
  }
  // 1 lapacho rosado (florecido: fines de invierno / inicio de primavera)
  {
    const parts = [trunkGeo(4.2, 0.28, 0.18, '#7d6b5a')];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; parts.push(blob(1.9, D, 1.1, 0.8, 1.1, Math.cos(a) * 1.4, 5.0 + rnd(), Math.sin(a) * 1.4, rnd, 0.25)); }
    parts.push(blob(2.2, D, 1, 0.85, 1, 0, 6.0, 0, rnd, 0.25));
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#f59ccb', '#c2548a', rnd)(0, (y - 3.8) / 4, 0));
    list.push(finish(parts));
  }
  // 2 naranjo: chico, copa redonda densa con frutos
  {
    const parts = [trunkGeo(1.6, 0.14, 0.1, '#806c58'), blob(1.7, D, 1, 0.95, 1, 0, 2.9, 0, rnd, 0.12)];
    colorize(parts[1], (x, y) => canopyColor('#55913f', '#2b5a27', rnd)(0, (y - 1.4) / 3.2, 0));
    list.push(finish(parts));
  }
  // 3 jacarandá: copa irregular, verde con toques lilas
  {
    const parts = [trunkGeo(4.5, 0.3, 0.2, '#7f6c5a')];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; parts.push(blob(2.1, D, 1.2, 0.7, 1.2, Math.cos(a) * 1.8, 5.4 + rnd() * 0.7, Math.sin(a) * 1.8, rnd, 0.28)); }
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#86a562', '#46683a', rnd)(0, (y - 4) / 3.5, 0));
    list.push(finish(parts));
  }
  // 4 palmera
  {
    const parts = [trunkGeo(9, 0.3, 0.22, '#7a6a55')];
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2; const f = new THREE.ConeGeometry(0.45, 3.4, 4, 1);
      f.translate(0, 1.7, 0); f.scale(1, 1, 0.25); f.rotateZ(-1.25 - rnd() * 0.3); f.rotateY(a); f.translate(0, 8.9, 0);
      colorize(f, () => lin(rnd() < 0.5 ? '#4f7a32' : '#3d6428')); parts.push(f);
    }
    list.push(finish(parts, false));
  }
  // 5 genérico
  {
    const parts = [trunkGeo(3.6, 0.25, 0.16, '#836f5c'), blob(2.4, D, 1, 0.9, 1, 0, 5.0, 0, rnd, 0.2), blob(1.6, D, 1, 0.9, 1, 0.9, 6.3, 0.3, rnd, 0.2)];
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#6c9c48', '#37602b', rnd)(0, (y - 3) / 4.5, 0));
    list.push(finish(parts));
  }
  // 6 lapacho amarillo
  {
    const parts = [trunkGeo(4.0, 0.27, 0.17, '#7d6b5a')];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.2; parts.push(blob(1.8, D, 1.1, 0.8, 1.1, Math.cos(a) * 1.3, 4.8 + rnd(), Math.sin(a) * 1.3, rnd, 0.25)); }
    parts.push(blob(2.0, D, 1, 0.85, 1, 0, 5.8, 0, rnd, 0.25));
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#f7d84a', '#d0a21e', rnd)(0, (y - 3.6) / 4, 0));
    list.push(finish(parts));
  }
  // 7 fresno americano: copa ovalada verde
  {
    const parts = [trunkGeo(4.2, 0.24, 0.16, '#857260'), blob(2.2, D, 0.95, 1.2, 0.95, 0, 6.2, 0, rnd, 0.16), blob(1.6, D, 1, 1, 1, 0.6, 7.6, -0.3, rnd, 0.16)];
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#78a352', '#3e6531', rnd)(0, (y - 3.8) / 5.5, 0));
    list.push(finish(parts));
  }
  // 8 grevillea: alta y estrecha
  {
    const parts = [trunkGeo(6.5, 0.24, 0.14, '#7b6a5a')]; for (let k = 0; k < 4; k++) { const a = k * 1.7; parts.push(blob(1.3, D, 1, 0.9, 1, Math.cos(a) * 0.9, 6.5 + k * 1.3, Math.sin(a) * 0.9, rnd, 0.3)); }
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#9aa886', '#5b6b4c', rnd)(0, (y - 5) / 6, 0));
    list.push(finish(parts));
  }
  // 9 palo borracho: tronco verde abombado (botella) y copa rala verde claro
  {
    const tr = new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.55, 0.8], [0.5, 1.8], [0.3, 3.0], [0.2, 4.4], [0.14, 5.2], [0, 5.25]].map(p => new THREE.Vector2(p[0], p[1])), 9);
    colorize(tr, (x, y) => lin(y < 0.3 ? '#6f7a52' : '#7f9160'));
    const parts = [tr];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; parts.push(blob(1.5, D, 1.2, 0.7, 1.2, Math.cos(a) * 1.9, 5.6 + rnd() * 0.6, Math.sin(a) * 1.9, rnd, 0.3)); }
    parts.push(blob(1.7, D, 1.1, 0.75, 1.1, 0, 6.5, 0, rnd, 0.3));
    for (let i = 1; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#9cbf62', '#5f8a3c', rnd)(0, (y - 4.6) / 3, 0));
    list.push(finish(parts));
  }
  // 10 ficus / gomero: tronco grueso múltiple y copa enorme, densa y oscura
  {
    const parts = [trunkGeo(3.2, 0.6, 0.45, '#6e6358')];
    for (const [dx, dz] of [[0.5, 0.3], [-0.45, 0.2], [0.1, -0.5]]) { const g = new THREE.CylinderGeometry(0.18, 0.28, 3.4, 6); g.translate(dx, 1.7, dz); parts.push(colorize(ni(g), () => lin('#6e6358'))); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push(blob(2.9, D, 1.2, 0.7, 1.2, Math.cos(a) * 3.4, 5.6 + rnd() * 1.0, Math.sin(a) * 3.4, rnd)); }
    parts.push(blob(3.4, D, 1.2, 0.75, 1.2, 0, 7.2, 0, rnd));
    for (let i = 4; i < parts.length; i++) colorize(parts[i], (x, y) => canopyColor('#4f7a3a', '#22401f', rnd)(0, (y - 3.8) / 6, 0));
    const m = parts.map(ni); list.push(mergeGeometries(m.map((g, i) => { g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i >= 4 ? 1 : 0), 1)); return g; })));
  }
  return list;
}

// Impostor lejano barato (octaedro alargado)
function farGeo() {
  const g = new THREE.OctahedronGeometry(2.6, 0); g.scale(1, 1.2, 1); g.translate(0, 5.2, 0);
  return colorize(ni(g), (x, y) => lin(y > 5 ? '#557a3a' : '#35522a'));
}

export class Vegetation {
  constructor(map, settings, scene) {
    this.trees = map.trees; this.lamps = map.lamps; this.settings = settings;
    this.group = new THREE.Group(); this.group.name = 'vegetation'; scene.add(this.group);
    const geos = makeTreeGeometries(settings.detail);
    const mat = settings.detail > 0 ? leafMaterial() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    const density = settings.treeDensity;
    // filtrar según densidad (determinístico)
    const rnd = mulberry32(5);
    this.active = this.trees.filter(t => { const on = rnd() < density; t.inactive = !on; return on; }); // los no dibujados no chocan
    const maxNear = Math.round(1800 + 5200 * density);
    // árboles y postes derribados (se animan aparte, cada cuadro)
    this.fallen = []; this.fallTrees = geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, 24); m.count = 0; m.frustumCulled = false; m.castShadow = settings.shadows >= 2; this.group.add(m); return m; });
    this.near = geos.map((g, i) => { const m = new THREE.InstancedMesh(g, mat, maxNear); m.count = 0; m.castShadow = settings.shadows >= 2; m.receiveShadow = false; m.frustumCulled = false; m.name = 'trees' + i; this.group.add(m); return m; });
    this.far = new THREE.InstancedMesh(farGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), this.active.length);
    this.far.count = 0; this.far.frustumCulled = false; this.group.add(this.far);
    this.nearR = 150 + 200 * density; this.farR = Math.min(settings.drawDistance, 900);
    // luminarias: columna + brazo + artefacto
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 7.5, 6); pole.translate(0, 3.75, 0);
    const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6); arm.translate(0, 7.4, 0.75);
    const head = new THREE.BoxGeometry(0.34, 0.14, 0.7); head.translate(0, 7.36, 1.55);
    const lampGeo = mergeGeometries([ni(pole), ni(arm), ni(head)]);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x4d5357, roughness: 0.6, metalness: 0.4 });
    this.lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, 2500); this.lampMesh.count = 0; this.lampMesh.frustumCulled = false; this.lampMesh.castShadow = settings.shadows >= 2; this.group.add(this.lampMesh);
    this.fallLamps = new THREE.InstancedMesh(lampGeo, lampMat, 24); this.fallLamps.count = 0; this.fallLamps.frustumCulled = false; this.group.add(this.fallLamps);
    const bulbGeo = new THREE.BoxGeometry(0.3, 0.05, 0.62); bulbGeo.translate(0, 7.28, 1.55);
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
    this.bulbMesh = new THREE.InstancedMesh(bulbGeo, this.bulbMat, 2500); this.bulbMesh.count = 0; this.bulbMesh.frustumCulled = false; this.group.add(this.bulbMesh);
    this.lastUpdate = -1; this.lastPos = new THREE.Vector3(1e9, 0, 0);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._e = new THREE.Euler();
    this.nearLamps = [];
  }
  setNight(lampsOn, glowTex, scene) {
    this.bulbMat.color.set(lampsOn ? 0xffd9a0 : 0x3a3a3a);
    if (lampsOn && !this.pools) {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const m = new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb25e, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      m.polygonOffset = true; m.polygonOffsetFactor = -6; m.polygonOffsetUnits = -12;
      this.pools = new THREE.InstancedMesh(g, m, 1200); this.pools.count = 0; this.pools.frustumCulled = false; this.pools.renderOrder = 2;
      scene.add(this.pools);
    } else if (!lampsOn && this.pools) { this.pools.parent.remove(this.pools); this.pools = null; }
  }
  update(camPos, force = false) {
    if (!force && this.lastPos.distanceToSquared(camPos) < 20 * 20) return;
    this.lastPos.copy(camPos);
    const nr2 = this.nearR * this.nearR, fr2 = this.farR * this.farR;
    const counts = new Array(this.near.length).fill(0); let fc = 0;
    const m = this._m, q = this._q, s = this._s, p = this._p;
    for (const t of this.active) {
      if (t.broken) continue;
      const dx = t.x - camPos.x, dz = t.z - camPos.z; const d2 = dx * dx + dz * dz;
      if (d2 > fr2) continue;
      const rot = ((t.x * 12.9898 + t.z * 78.233) % 6.283);
      q.setFromAxisAngle(Y_AXIS, rot); s.setScalar(t.s); p.set(t.x, 0.15, t.z); m.compose(p, q, s);
      if (d2 < nr2) { const mesh = this.near[t.type]; if (counts[t.type] < mesh.instanceMatrix.count) mesh.setMatrixAt(counts[t.type]++, m); }
      else { this.far.setMatrixAt(fc++, m); }
    }
    this.near.forEach((mesh, i) => { mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; });
    this.far.count = fc; this.far.instanceMatrix.needsUpdate = true;
    // luminarias cercanas
    const lr2 = 260 * 260; let lc = 0, pc = 0; this.nearLamps.length = 0;
    for (const l of this.lamps) {
      if (l.broken) continue;
      const dx = l.x - camPos.x, dz = l.z - camPos.z; const d2 = dx * dx + dz * dz; if (d2 > lr2 || lc >= 2500) continue;
      q.setFromAxisAngle(Y_AXIS, l.a); s.setScalar(1); p.set(l.x, 0.15, l.z); m.compose(p, q, s);
      this.lampMesh.setMatrixAt(lc, m); this.bulbMesh.setMatrixAt(lc, m); lc++;
      this.nearLamps.push(l);
      if (this.pools && d2 < 200 * 200 && pc < 1200) {
        const hx = l.x + Math.sin(l.a) * 1.55, hz = l.z + Math.cos(l.a) * 1.55;
        q.identity(); s.set(17, 1, 17); p.set(hx, 0.17, hz); m.compose(p, q, s); this.pools.setMatrixAt(pc++, m);
      }
    }
    this.lampMesh.count = lc; this.bulbMesh.count = lc; this.lampMesh.instanceMatrix.needsUpdate = true; this.bulbMesh.instanceMatrix.needsUpdate = true;
    if (this.pools) { this.pools.count = pc; this.pools.instanceMatrix.needsUpdate = true; }
  }
}
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const AX = new THREE.Vector3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
// Derribos: el objeto cae hacia donde iba el vehículo, pivotando en la base, con un pequeño rebote
Vegetation.prototype.breakTree = function (t, dx, dz) { if (t.broken) return; t.broken = true; this.fallen.push({ o: t, kind: 'tree', t0: performance.now() / 1000, dx, dz }); this.update(this.lastPos, true); };
Vegetation.prototype.breakLamp = function (l, dx, dz) { if (l.broken) return; l.broken = true; this.fallen.push({ o: l, kind: 'lamp', t0: performance.now() / 1000, dx, dz }); this.update(this.lastPos, true); };
Vegetation.prototype.animate = function (camPos) {
  if (!this.fallen.length) return;
  const now = performance.now() / 1000; const counts = new Array(this.fallTrees.length).fill(0); let lc = 0;
  const m = this._m, s = this._s, p = this._p;
  this.fallen = this.fallen.filter(f => now - f.t0 < 90 && (f.o.x - camPos.x) ** 2 + (f.o.z - camPos.z) ** 2 < 260 * 260);
  for (const f of this.fallen) {
    const o = f.o, tau = now - f.t0, maxA = f.kind === 'lamp' ? 1.52 : 1.36, acc = f.kind === 'lamp' ? 5 : 3.0;
    const tHit = Math.sqrt(2 * maxA / acc); let ang = 0.5 * acc * tau * tau;
    if (tau > tHit) { const b = tau - tHit; ang = maxA - 0.1 * Math.exp(-b * 5) * Math.abs(Math.sin(b * 14)); }
    const L = Math.hypot(f.dx, f.dz) || 1; AX.set(f.dz / L, 0, -f.dx / L);
    Q1.setFromAxisAngle(AX, ang);
    if (f.kind === 'tree') {
      const t = o, mesh = this.fallTrees[t.type]; if (counts[t.type] >= 24) continue;
      Q2.setFromAxisAngle(Y_AXIS, ((t.x * 12.9898 + t.z * 78.233) % 6.283)); Q1.multiply(Q2);
      s.setScalar(t.s); p.set(t.x + f.dx / L * ang * 0.25, 0.15, t.z + f.dz / L * ang * 0.25); m.compose(p, Q1, s); mesh.setMatrixAt(counts[t.type]++, m);
    } else if (lc < 24) {
      Q2.setFromAxisAngle(Y_AXIS, o.a); Q1.multiply(Q2); s.setScalar(1); p.set(o.x, 0.15, o.z); m.compose(p, Q1, s); this.fallLamps.setMatrixAt(lc++, m);
    }
  }
  this.fallTrees.forEach((mesh, i) => { mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; });
  this.fallLamps.count = lc; this.fallLamps.instanceMatrix.needsUpdate = true;
};
