// Personas (peatones, pasajeros, motociclistas y jugador) — v2: humanoide articulado e instanciado
// (pelvis, torso masculino/femenino, cabeza con rasgos, 5 peinados/gorra/casco, brazo y antebrazo con
// codo, muslo y pierna con rodilla, pollera). La ropa se resuelve por instancia en el shader:
// color de prenda, color de piel y "corte" a lo largo del miembro (manga corta/larga, short/pantalón).
import * as THREE from 'three';
import { addBackdropUniform } from '../render/sky.js';

const lin = (hex) => { const c = new THREE.Color(hex).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// aPaint: 0 = color fijo del vértice, 1 = prenda (hasta aCut a lo largo de aT; después piel), 2 = piel
function tag(g, paint, len = 0, fixed = [1, 1, 1]) {
  g = g.index ? g.toNonIndexed() : g; const pos = g.attributes.position, n = pos.count;
  const col = new Float32Array(n * 3), pa = new Float32Array(n), t = new Float32Array(n);
  for (let i = 0; i < n; i++) { col.set(fixed, i * 3); pa[i] = paint; t[i] = len ? Math.max(0, -pos.getY(i) / len) : 0; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aPaint', new THREE.BufferAttribute(pa, 1)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
function merge(list) {
  const out = new THREE.BufferGeometry(); const names = ['position', 'normal', 'color', 'aPaint', 'aT'];
  for (const nm of names) { const size = list[0].attributes[nm].itemSize; let L = 0; for (const g of list) L += g.attributes[nm].array.length; const arr = new Float32Array(L); let o = 0; for (const g of list) { arr.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; } out.setAttribute(nm, new THREE.BufferAttribute(arr, size)); }
  return out;
}
const tr = (g, x, y, z) => { g.translate(x, y, z); return g; };
const EYE = lin('#15110e'), SHOE = lin('#242220'), SOLE = lin('#d9d6cf');

function geoms() {
  const G = {};
  // pelvis / cadera (prenda de abajo)
  G.pelvis = tag(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 12, 1).scale(1, 1, 0.64), 1);
  // torso: perfil de revolución aplastado en profundidad; masculino con pecho ancho, femenino con cintura y busto
  const torso = (prof, bust) => {
    const g = new THREE.LatheGeometry(prof.map(([y, r]) => new THREE.Vector2(r, y)), 14); g.scale(1, 1, 0.6);
    const parts = [tag(g, 1)];
    if (bust) parts.push(tag(new THREE.SphereGeometry(0.075, 10, 8).scale(1.75, 0.85, 0.75).translate(0, 0.285, 0.055), 1));
    parts.push(tag(new THREE.CylinderGeometry(0.048, 0.054, 0.12, 8).translate(0, 0.47, 0.0), 2)); // cuello
    return merge(parts);
  };
  G.torsoM = torso([[0, 0], [0, 0.152], [0.12, 0.162], [0.25, 0.186], [0.33, 0.196], [0.385, 0.19], [0.42, 0.14], [0.445, 0.06], [0.45, 0]], false);
  G.torsoF = torso([[0, 0], [0, 0.15], [0.1, 0.132], [0.22, 0.152], [0.32, 0.163], [0.375, 0.16], [0.41, 0.115], [0.435, 0.05], [0.44, 0]], true);
  // cabeza: óvalo con nariz, orejas y ojos
  G.head = merge([
    tag(new THREE.SphereGeometry(0.1, 16, 12).scale(0.82, 1.08, 0.94).translate(0, 0.11, 0), 2),
    tag(new THREE.BoxGeometry(0.024, 0.04, 0.03).translate(0, 0.1, 0.094), 2),
    tag(new THREE.SphereGeometry(0.022, 6, 5).scale(0.5, 1, 0.8).translate(0.083, 0.105, -0.004), 2),
    tag(new THREE.SphereGeometry(0.022, 6, 5).scale(0.5, 1, 0.8).translate(-0.083, 0.105, -0.004), 2),
    tag(new THREE.SphereGeometry(0.0115, 6, 5).translate(0.031, 0.125, 0.083), 0, 0, EYE),
    tag(new THREE.SphereGeometry(0.0115, 6, 5).translate(-0.031, 0.125, 0.083), 0, 0, EYE),
  ]);
  // peinados (misma articulación que la cabeza)
  const cap = (r, a, tilt, y = 0.118) => new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, a).scale(0.86, 1.08, 0.98).rotateX(tilt).translate(0, y, -0.006);
  G.hairShort = tag(cap(0.106, Math.PI * 0.56, -0.5), 1);
  G.hairLong = merge([tag(cap(0.108, Math.PI * 0.58, -0.45), 1), tag(new THREE.CylinderGeometry(0.098, 0.12, 0.3, 12, 1, true, Math.PI / 2, Math.PI).translate(0, -0.005, -0.012), 1)]);
  G.hairBun = merge([tag(cap(0.107, Math.PI * 0.56, -0.5), 1), tag(new THREE.SphereGeometry(0.046, 8, 6).translate(0, 0.15, -0.1), 1)]);
  G.hairCap = merge([tag(cap(0.109, Math.PI * 0.5, -0.12, 0.13), 1), tag(new THREE.BoxGeometry(0.15, 0.014, 0.11).translate(0, 0.135, 0.1), 1)]);
  G.helmet = merge([tag(new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(0.9, 1, 1.02).rotateX(-0.25).translate(0, 0.1, -0.005), 1), tag(new THREE.BoxGeometry(0.17, 0.05, 0.02).translate(0, 0.14, 0.125), 0, 0, lin('#1c2024'))]);
  // pollera (desde la cintura hasta arriba de la rodilla)
  G.skirt = tag(new THREE.CylinderGeometry(0.162, 0.25, 0.47, 14, 1, true).translate(0, -0.13, 0).scale(1, 1, 0.72), 1);
  // miembros: aT = 0 en la articulación → 1 en el extremo
  G.uarm = merge([tag(new THREE.CylinderGeometry(0.046, 0.04, 0.29, 8, 2).translate(0, -0.145, 0), 1, 0.29), tag(new THREE.SphereGeometry(0.049, 8, 6).scale(1, 0.9, 1).translate(0, -0.01, 0), 1, 0.29)]);
  G.larm = merge([
    tag(new THREE.SphereGeometry(0.041, 8, 6), 1, 0.3), tag(new THREE.CylinderGeometry(0.039, 0.031, 0.23, 8, 2).translate(0, -0.115, 0), 1, 0.3),
    tag(new THREE.BoxGeometry(0.035, 0.085, 0.07).translate(0, -0.27, 0.005), 2, 0.3),
  ]);
  G.thigh = tag(new THREE.CylinderGeometry(0.086, 0.062, 0.45, 9, 2).translate(0, -0.225, 0), 1, 0.45);
  G.shin = merge([
    tag(new THREE.SphereGeometry(0.061, 8, 6), 1, 0.42), tag(new THREE.CylinderGeometry(0.06, 0.043, 0.4, 9, 2).translate(0, -0.2, 0), 1, 0.42),
    tag(new THREE.BoxGeometry(0.095, 0.07, 0.235).translate(0, -0.435, 0.045), 0, 0, SHOE), tag(new THREE.BoxGeometry(0.1, 0.018, 0.24).translate(0, -0.475, 0.045), 0, 0, SOLE),
  ]);
  for (const k of ['head', 'hairShort', 'hairLong', 'hairBun', 'hairCap', 'helmet']) G[k].scale(1.07, 1.07, 1.07);
  return G;
}

function mat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  m.onBeforeCompile = (sh) => {
    addBackdropUniform(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPaint; attribute float aT; attribute vec3 aSkin; attribute float aCut;')
      .replace('#include <color_vertex>', `
        vec3 pedBase = vec3(1.0), pedCloth = vec3(1.0);
        #ifdef USE_COLOR
          pedBase = color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          pedCloth = instanceColor.rgb;
        #endif
        vColor = vec4(aPaint < 0.5 ? pedBase : (aPaint > 1.5 ? aSkin : (aT <= aCut ? pedCloth * pedBase : aSkin)), 1.0);`);
  };
  m.customProgramCacheKey = () => 'ped2';
  return m;
}

export const SKIN = ['#8d5a3b', '#a8704c', '#b98260', '#c9936c', '#d7a57f', '#e0b894', '#7a4b31'];
export const HAIR = ['#1b1714', '#231b16', '#2e2119', '#3b2a1e', '#5a4030', '#16120f', '#8a8580'];
export const SHIRTS = ['#e8e8e4', '#1d2b4a', '#b3261e', '#2f6d3a', '#f0c419', '#6b6f75', '#0f0f10', '#7a3e8e', '#1f7fc0', '#e37a2f', '#f2f2f2', '#8fb8de', '#a33b5b', '#3b5b3b', '#d9c3a5', '#5b7fa6'];
export const PANTS = ['#26344f', '#1c2436', '#2b2b2e', '#4a4f55', '#6d5a44', '#1f1f22', '#3a4a6a', '#8a7d68'];
const SKIRTS = ['#1f1f22', '#26344f', '#7a2b3b', '#8a7d68', '#3b5b3b', '#b58aa5', '#d8d2c4'];
const CAPS = ['#1d2b4a', '#b3261e', '#0f0f10', '#e8e8e4', '#2f6d3a', '#1f7fc0'];

// Aspecto al azar (ropa liviana de clima cálido; algunos chicos con guardapolvo blanco de escuela)
export function randomLook() {
  const female = Math.random() < 0.5, gray = Math.random() < 0.1;
  const L = { female, skin: pick(SKIN), hair: gray ? pick(['#6d6862', '#a19c96']) : pick(HAIR), shirt: pick(SHIRTS), pants: pick(PANTS) };
  const r = Math.random();
  L.hairStyle = female ? (r < 0.5 ? 'long' : r < 0.8 ? 'bun' : 'short') : (r < 0.68 ? 'short' : r < 0.84 ? 'cap' : 'bald');
  L.capColor = pick(CAPS);
  L.sleeve = Math.random() < 0.68 ? 'short' : Math.random() < 0.8 ? 'long' : 'none';
  const l = Math.random();
  L.legs = female ? (l < 0.3 ? 'skirt' : l < 0.45 ? 'shorts' : 'long') : (l < 0.2 ? 'shorts' : 'long');
  if (L.legs === 'skirt') L.skirt = pick(SKIRTS);
  if (Math.random() < 0.035) { L.coat = true; L.kid = true; L.hair = pick(HAIR); }
  return L;
}

const PART_NAMES = ['pelvis', 'torsoM', 'torsoF', 'head', 'hairShort', 'hairLong', 'hairBun', 'hairCap', 'helmet', 'skirt'];
const LIMBS = ['uarm', 'larm', 'thigh', 'shin'];
const HAIR_MESH = { short: 'hairShort', long: 'hairLong', bun: 'hairBun', cap: 'hairCap', helmet: 'helmet' };

export class PedRenderer {
  constructor(scene, max = 320) {
    this.max = max; const G = geoms(); const m = mat();
    this.parts = {};
    const mk = (name, n) => {
      const im = new THREE.InstancedMesh(G[name], m, n); im.count = 0; im.frustumCulled = false; im.castShadow = true;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      im.skin = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(0.7), 3); im.cut = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(2), 1);
      im.geometry.setAttribute('aSkin', im.skin); im.geometry.setAttribute('aCut', im.cut);
      scene.add(im); this.parts[name] = im;
    };
    for (const n of PART_NAMES) mk(n, max);
    for (const n of LIMBS) mk(n, max * 2);
    this.slots = new Array(max).fill(null); this.free = []; for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this._R = new THREE.Matrix4(); this._P = new THREE.Matrix4(); this._T = new THREE.Matrix4(); this._A = new THREE.Matrix4(); this._B = new THREE.Matrix4(); this._L = new THREE.Matrix4();
    this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
    this.hidden = new THREE.Matrix4().makeScale(0, 0, 0); this.t0 = performance.now();
  }
  add(p) {
    if (!this.free.length) return false; p.slot = this.free.pop(); this.slots[p.slot] = p; this.refresh(p); return true;
  }
  // vuelca el aspecto (p.look) a los atributos por instancia
  refresh(p) {
    if (p.slot < 0) return; const i = p.slot, L = p.look || {}, P = this.parts, c = this._c;
    const skin = c.set(L.skin || '#b98260').convertSRGBToLinear().toArray();
    const set = (name, idx, cloth, cut) => { const im = P[name]; im.setColorAt(idx, c.set(cloth).convertSRGBToLinear()); im.skin.setXYZ(idx, skin[0], skin[1], skin[2]); im.cut.setX(idx, cut); };
    const shirt = L.coat ? '#f4f4f2' : (L.shirt || '#e8e8e4'), pants = L.pants || '#26344f';
    const sleeve = L.coat ? 'long' : (L.sleeve || 'short'), legs = L.legs || 'long';
    set('pelvis', i, legs === 'skirt' ? L.skirt : pants, 2);
    set('torsoM', i, shirt, 2); set('torsoF', i, shirt, 2); set('head', i, '#ffffff', 2);
    const hc = L.hairStyle === 'cap' || L.hairStyle === 'helmet' ? (L.capColor || '#1d2b4a') : (L.hair || '#1b1714');
    for (const h of Object.values(HAIR_MESH)) set(h, i, hc, 2);
    set('skirt', i, L.coat ? '#f4f4f2' : (L.skirt || '#1f1f22'), 2);
    for (let k = 0; k < 2; k++) {
      const j = i * 2 + k;
      set('uarm', j, shirt, sleeve === 'none' ? -1 : sleeve === 'short' ? 0.5 : 2);
      set('larm', j, shirt, sleeve === 'long' ? 0.74 : -1);
      set('thigh', j, pants, legs === 'long' ? 2 : legs === 'shorts' ? 0.42 : -1);
      set('shin', j, pants, legs === 'long' ? 0.97 : -1);
    }
    for (const im of Object.values(P)) { im.instanceColor.needsUpdate = true; im.skin.needsUpdate = true; im.cut.needsUpdate = true; }
  }
  remove(p) { if (p.slot < 0) return; this.slots[p.slot] = null; this.free.push(p.slot); p.slot = -1; }
  update() {
    const P = this.parts, H = this.hidden; let maxUsed = 0;
    const R = this._R, PV = this._P, T = this._T, A = this._A, B = this._B, L = this._L, q = this._q, e = this._e, v = this._v, s = this._s;
    const time = (performance.now() - this.t0) / 1000;
    for (let i = 0; i < this.max; i++) {
      const p = this.slots[i];
      if (!p || p.hidden) { for (const n of PART_NAMES) P[n].setMatrixAt(i, H); for (const n of LIMBS) { P[n].setMatrixAt(i * 2, H); P[n].setMatrixAt(i * 2 + 1, H); } continue; }
      maxUsed = i + 1;
      const a = p.anim || {}, look = p.look || {}; const amp = a.amp || 0, ph = a.phase || 0; const id = (p.id || i) * 1.37;
      const run = Math.min(1, Math.max(0, (amp - 0.45) / 0.25)); const GA = Math.min(0.62, amp * 2.1); /* amplitud real del paso */ const idle = amp < 0.05 && !a.sit && !a.fall ? 1 : 0;
      const sc = (p.scale || 1) * (look.kid ? 0.74 : 1);
      // raíz (pies), rumbo e inclinación
      e.set(a.lean || 0, p.h, 0); q.setFromEuler(e); v.set(p.x, p.y, p.z); s.set(sc, sc, sc); R.compose(v, q, s);
      if (a.fall) { R.multiply(L.makeTranslation(0, 0.15 * a.fall, 0)).multiply(A.makeRotationX(-a.fall * Math.PI / 2 * (a.fallDir || 1))); }
      const sn = Math.sin(ph), cs = Math.cos(ph);
      const bob = a.sit ? 0 : -0.05 * GA * Math.abs(sn);
      const hipY = a.sit ? 0.68 : 0.95 + bob;
      // pelvis y torso (contra-rotación al caminar, respiración en reposo)
      e.set(0, 0.12 * GA * sn, 0); q.setFromEuler(e); v.set(0, hipY, 0); s.set(1, 1, 1); PV.compose(v, q, s); PV.premultiply(R);
      if (look.female) { A.copy(PV).multiply(L.makeScale(1.07, 1, 1)); P.pelvis.setMatrixAt(i, A); } else P.pelvis.setMatrixAt(i, PV);
      const breath = 1 + idle * 0.012 * Math.sin(time * 2.1 + id);
      e.set(0.1 * run + (a.sit ? 0.12 : 0), -0.26 * GA * sn, 0); q.setFromEuler(e); v.set(0, 0.08, 0); s.set(1, breath, 1); T.compose(v, q, s); T.premultiply(PV);
      P.torsoM.setMatrixAt(i, look.female ? H : T); P.torsoF.setMatrixAt(i, look.female ? T : H);
      // cabeza: en reposo mira alrededor
      e.set(-0.05 * run, idle * 0.35 * Math.sin(time * 0.23 + id), 0); q.setFromEuler(e); v.set(0, 0.5, 0); s.set(1, 1, 1); A.compose(v, q, s); A.premultiply(T);
      P.head.setMatrixAt(i, A);
      const hm = look.hairStyle === 'bald' ? null : HAIR_MESH[look.hairStyle || 'short'];
      for (const h of Object.values(HAIR_MESH)) P[h].setMatrixAt(i, h === hm ? A : H);
      P.skirt.setMatrixAt(i, look.coat || look.legs === 'skirt' ? PV : H);
      // brazos (hombro → codo)
      const sho = look.female ? 0.168 : 0.186;
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? 1 : -1, j = i * 2 + k; const phs = k === 0 ? sn : -sn;
        let shX, elX; const spread = 0.07 + (a.spread || 0) + idle * 0.02 * Math.sin(time * 1.3 + id + k);
        if (a.armPose != null) { shX = a.armPose; elX = -0.35; }
        else if (a.wave && k === 1 && !a.fall && amp < 0.2) { shX = -2.7; elX = -0.4 - 0.35 * (1 + Math.sin(time * 9)); }
        else { const sw = (a.arms != null ? a.arms : 1) * GA * (0.75 + run * 0.4) * phs; shX = sw; elX = -(0.14 + 0.25 * GA + run * 1.05) - 0.35 * GA * Math.max(0, -phs); }
        e.set(shX, 0, sd * spread, 'XYZ'); q.setFromEuler(e); v.set(sd * sho, 0.378, 0); B.compose(v, q, this._s.set(1, 1, 1)); B.premultiply(T);
        P.uarm.setMatrixAt(j, B);
        L.makeRotationX(elX).setPosition(0, -0.29, 0); B.multiply(L); P.larm.setMatrixAt(j, B);
        this._e.order = 'YXZ';
      }
      // piernas (cadera → rodilla)
      for (let k = 0; k < 2; k++) {
        const sd = k === 0 ? 1 : -1, j = i * 2 + k; const phs = k === 0 ? sn : -sn, pcs = k === 0 ? cs : -cs;
        let hx, kx;
        if (a.sit) { hx = -1.45; kx = 1.45; }
        else { hx = -GA * (1 + run * 0.2) * phs; kx = 0.04 + GA * (0.18 + 1.25 * Math.max(0, pcs)) * (1 + run * 0.6); }
        const spr = (a.spread ? a.spread * 0.5 : 0) + (a.sit ? 0.12 : 0.02);
        e.set(hx, 0, sd * spr, 'XYZ'); q.setFromEuler(e); v.set(sd * 0.093, -0.02, 0); B.compose(v, q, this._s.set(1, 1, 1)); B.premultiply(PV);
        P.thigh.setMatrixAt(j, B);
        L.makeRotationX(kx).setPosition(0, -0.45, 0); B.multiply(L); P.shin.setMatrixAt(j, B);
        this._e.order = 'YXZ';
      }
    }
    for (const n of PART_NAMES) { P[n].count = maxUsed; P[n].instanceMatrix.needsUpdate = true; }
    for (const n of LIMBS) { P[n].count = maxUsed * 2; P[n].instanceMatrix.needsUpdate = true; }
  }
}
