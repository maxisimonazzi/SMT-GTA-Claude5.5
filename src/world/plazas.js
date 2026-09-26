// Equipamiento y monumentos de las plazas (datos de tools/plazas.mjs vía map.plazaFeats):
// bancos, faroles, fuentes, mástiles, juegos, glorietas, pérgolas, bustos, estatuas, ecuestres y obeliscos.
// Todo procedural: piezas instanciadas (bancos, faroles) y geometrías fusionadas por material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SIDEWALK_Y } from './ground.js';

const Y0 = SIDEWALK_Y;
const V2 = (x, y) => new THREE.Vector2(x, y);
const M4 = () => new THREE.Matrix4();
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RZ = (a) => new THREE.Matrix4().makeRotationZ(a);
const S = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z ?? x);
const ni = (g) => (g.index ? g.toNonIndexed() : g);
const clean = (g) => { g = ni(g); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };

// Acumula geometrías por material y las fusiona al final
class Bag {
  constructor() { this.m = new Map(); }
  add(geo, mat, matrix) { const g = clean(geo.clone()); if (matrix) g.applyMatrix4(matrix); let l = this.m.get(mat); if (!l) { l = []; this.m.set(mat, l); } l.push(g); }
  build(group, shadows = true) { for (const [mat, list] of this.m) { const g = mergeGeometries(list); const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadows; mesh.receiveShadow = true; group.add(mesh); } }
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 16) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
const cap = (r, len, s = 10) => new THREE.CapsuleGeometry(r, len, 4, s);

function mats() {
  const bronze = new THREE.MeshStandardMaterial({ color: 0x4a4a36, roughness: 0.42, metalness: 0.75 });
  const bronzeLight = new THREE.MeshStandardMaterial({ color: 0x6b6242, roughness: 0.4, metalness: 0.75 });
  const granite = new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 0.75 });
  const graniteDark = new THREE.MeshStandardMaterial({ color: 0x5e5c59, roughness: 0.6 });
  const marble = new THREE.MeshStandardMaterial({ color: 0xece9e1, roughness: 0.45 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xcfc6b3, roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.5, metalness: 0.55 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.8 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb9b5ad, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 });
  const water = new THREE.MeshStandardMaterial({ color: 0x4f7f8c, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.88 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.6 }), yellow = new THREE.MeshStandardMaterial({ color: 0xf0c02a, roughness: 0.6 }), blue = new THREE.MeshStandardMaterial({ color: 0x2c68b8, roughness: 0.6 }), green = new THREE.MeshStandardMaterial({ color: 0x2f8a4a, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xfff2d0, roughness: 0.2, emissive: 0x000000 });
  const flag = (() => { const c = document.createElement('canvas'); c.width = 96; c.height = 60; const x = c.getContext('2d'); x.fillStyle = '#74acdf'; x.fillRect(0, 0, 96, 60); x.fillStyle = '#fff'; x.fillRect(0, 20, 96, 20); x.fillStyle = '#f6b40e'; x.beginPath(); x.arc(48, 30, 6, 0, 7); x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }); })();
  const rubber = new THREE.MeshStandardMaterial({ color: 0x3d6b4a, roughness: 0.95 });
  const curtain = new THREE.MeshStandardMaterial({ color: 0xbfe3f0, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const canopy = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.3, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const suit = new THREE.MeshStandardMaterial({ color: 0x2c2d30, roughness: 0.7 }), hat = new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.7 }), skin = new THREE.MeshStandardMaterial({ color: 0xc99b7a, roughness: 0.6 });
  const onyx = new THREE.MeshStandardMaterial({ color: 0xd9a55c, roughness: 0.3 }), steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.8 });
  return { curtain, canopy, suit, hat, skin, onyx, steel, bronze, bronzeLight, granite, graniteDark, marble, stone, iron, wood, concrete, white, water, red, yellow, blue, green, glass, flag, rubber };
}

// ------------------------------------------------------------------------------------------ figuras
// Figura humana de bronce (de pie). pose: 'recto' | 'brazo' (brazo derecho en alto) | 'sentado'
function human(bag, mat, m, pose = 'recto', o = {}) {
  const k = o.scale || 1; const M = (mm) => m.clone().multiply(S(k, k, k)).multiply(mm);
  const sit = pose === 'sentado';
  const hip = sit ? 0.5 : 0.95;
  // piernas
  for (const sd of [1, -1]) {
    if (sit) { bag.add(cap(0.075, 0.38), mat, M(T(sd * 0.1, hip, 0.2).multiply(RX(Math.PI / 2)))); bag.add(cap(0.065, 0.36), mat, M(T(sd * 0.1, 0.25, 0.42))); bag.add(box(0.1, 0.07, 0.24), mat, M(T(sd * 0.1, 0.03, 0.5))); }
    else { bag.add(cap(0.08, 0.72), mat, M(T(sd * 0.1, 0.5, 0))); bag.add(box(0.1, 0.08, 0.25), mat, M(T(sd * 0.1, 0.04, 0.05))); }
  }
  // saco / levita (torso ensanchado hacia abajo)
  bag.add(new THREE.LatheGeometry([V2(0, 0), V2(0.2, 0), V2(0.19, 0.15), V2(0.17, 0.35), V2(0.2, 0.5), V2(0.19, 0.58), V2(0.08, 0.64), V2(0, 0.64)], 14).scale(1, 1, 0.65), mat, M(T(0, hip - (sit ? 0 : 0.12), 0)));
  if (o.coat) bag.add(new THREE.CylinderGeometry(0.22, 0.3, 0.55, 14, 1, true).scale(1, 1, 0.7), mat, M(T(0, hip - 0.35, -0.02)));
  const shY = hip + 0.47 - (sit ? 0 : 0.12);
  bag.add(cyl(0.05, 0.055, 0.1, 10), mat, M(T(0, shY + 0.07, 0)));
  bag.add(sph(0.105).scale(0.85, 1.08, 0.95), mat, M(T(0, shY + 0.21, 0.005)));
  // brazos
  for (const sd of [1, -1]) {
    const up = pose === 'brazo' && sd < 0;
    let a;
    if (up) a = T(sd * 0.21, shY, 0).multiply(RX(-2.6)).multiply(RZ(sd * 0.15));
    else if (pose === 'cruzados') a = T(sd * 0.21, shY, 0).multiply(RZ(-sd * 0.55)).multiply(RX(-1.05));
    else a = T(sd * 0.21, shY, 0).multiply(RZ(sd * (o.armOut || 0.12))).multiply(RX(o.armFwd || 0));
    bag.add(cap(0.055, 0.5).translate(0, -0.3, 0), o.armMat || mat, M(a));
  }
  if (pose === 'capa') bag.add(new THREE.CylinderGeometry(0.24, 0.46, 1.25, 14, 1, true, Math.PI / 2, Math.PI).translate(0, -0.55, -0.06), mat, M(T(0, shY, -0.02)));
  if (o.hat === 'bicornio') bag.add(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.5, 0.7, 0.55), mat, M(T(0, shY + 0.3, 0)));
  if (o.hat === 'ala') { bag.add(cyl(0.2, 0.2, 0.02, 16), o.hatMat || mat, M(T(0, shY + 0.3, 0.01))); bag.add(cyl(0.1, 0.12, 0.14, 12), o.hatMat || mat, M(T(0, shY + 0.37, 0.01))); }
}

// Caballo de bronce: pose 'paso' (una mano en alto) o 'encabritado'
function horse(bag, mat, m, pose = 'paso') {
  const rear = pose === 'encabritado';
  const base = rear ? m.clone().multiply(T(0, 0.35, -0.3)).multiply(RX(-0.55)) : m.clone();
  const B = (mm) => base.clone().multiply(mm);
  // cuerpo, pecho y grupa
  bag.add(sph(0.5, 18, 12).scale(0.72, 0.78, 1.55), mat, B(T(0, 1.45, 0)));
  bag.add(sph(0.42, 14, 10).scale(0.95, 1.05, 0.9), mat, B(T(0, 1.5, 0.58)));
  bag.add(sph(0.42, 14, 10).scale(1.0, 1.0, 0.95), mat, B(T(0, 1.5, -0.62)));
  // cuello y cabeza
  bag.add(cap(0.22, 0.62, 12).scale(0.8, 1, 1), mat, B(T(0, 1.95, 0.82).multiply(RX(0.62))));
  bag.add(cap(0.13, 0.42, 10).scale(0.85, 1, 1.15), mat, B(T(0, 2.28, 1.18).multiply(RX(1.75))));
  for (const sd of [1, -1]) bag.add(new THREE.ConeGeometry(0.045, 0.14, 6), mat, B(T(sd * 0.07, 2.52, 1.02)));
  bag.add(box(0.06, 0.34, 0.5), mat, B(T(0, 2.1, 0.72).multiply(RX(0.62)))); // crin
  // cola
  bag.add(cap(0.07, 0.6, 8), mat, B(T(0, 1.25, -1.2).multiply(RX(-0.45))));
  // patas: [x, z, flexión superior, flexión inferior]
  const legs = rear ? [[0.2, 0.62, -1.3, 1.6], [-0.2, 0.62, -1.0, 1.9], [0.2, -0.62, 0.35, -0.2], [-0.2, -0.62, 0.2, -0.1]] : [[0.2, 0.62, -0.55, 1.5], [-0.2, 0.62, 0.05, 0], [0.2, -0.62, 0.12, -0.05], [-0.2, -0.62, -0.08, 0.02]];
  for (const [x, z, a1, a2] of legs) {
    const hipM = B(T(x, 1.25, z)).multiply(RX(a1));
    bag.add(cap(0.1, 0.42, 8).translate(0, -0.28, 0), mat, hipM);
    const knee = hipM.clone().multiply(T(0, -0.56, 0)).multiply(RX(a2));
    bag.add(cap(0.065, 0.46, 8).translate(0, -0.26, 0), mat, knee);
    bag.add(cyl(0.085, 0.09, 0.1, 8), mat, knee.clone().multiply(T(0, -0.56, 0)));
  }
  // montura y jinete (sentado a horcajadas)
  bag.add(box(0.5, 0.08, 0.55), mat, B(T(0, 1.83, 0.05)));
  return B(T(0, 1.85, 0.05));
}

// ------------------------------------------------------------------------------------------ builder
export function buildPlazaFeatures(map, settings) {
  const group = new THREE.Group(); group.name = 'plazas';
  const feats = map.plazaFeats || []; if (!feats.length) return { group, colliders: [], setNight() {} };
  const MT = mats(); const bag = new Bag(); const colliders = [];
  const benches = [], lamps = [];
  for (const f of feats) {
    const m = T(f.x, Y0, f.z).multiply(RY(f.rot || 0));
    switch (f.k) {
      case 'banco': benches.push(f); break;
      case 'farol': lamps.push(f); break;
      case 'fuente': fountain(bag, MT, f, colliders); break;
      case 'mastil': {
        if (f.plataforma) for (let k = 0; k < 3; k++) bag.add(box(8 - k * 2, 0.18, 8 - k * 2), MT.concrete, m.clone().multiply(T(0, 0.09 + k * 0.18, 0)));
        bag.add(cyl(0.9, 1.0, 0.5, 16), MT.granite, m.clone().multiply(T(0, 0.25 + (f.plataforma ? 0.54 : 0), 0)));
        bag.add(cyl(0.06, 0.11, f.h || 14, 10), MT.white, m.clone().multiply(T(0, (f.h || 14) / 2, 0)));
        bag.add(sph(0.12, 8, 6), MT.bronzeLight, m.clone().multiply(T(0, (f.h || 14) + 0.1, 0)));
        const fl = new THREE.PlaneGeometry(2.4, 1.5, 6, 1); const p = fl.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.2) * 0.12);
        bag.add(fl, MT.flag, m.clone().multiply(T(1.25, (f.h || 14) - 0.9, 0)));
        colliders.push([f.x, f.z, 1.0]); break;
      }
      case 'ecuestre': {
        const h = f.ped || 4.2, w = f.pw || 3.2, d = f.pd || 5.2;
        bag.add(box(w + 2.4, 0.35, d + 2.4), MT.granite, m.clone().multiply(T(0, 0.17, 0)));
        bag.add(box(w + 1.2, 0.35, d + 1.2), MT.granite, m.clone().multiply(T(0, 0.52, 0)));
        { const sh = h - 1.1, pm = f.stone === 'marmol' ? MT.marble : MT.granite; const g = new THREE.CylinderGeometry(0.62, 0.7, sh, 4, 6); g.rotateY(Math.PI / 4);
          const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) { const t = pp.getY(i) / sh + 0.5, k = 1 - 0.07 * Math.sin(t * Math.PI); pp.setX(i, pp.getX(i) * k * w); pp.setZ(i, pp.getZ(i) * k * d); }
          g.computeVertexNormals(); bag.add(g, pm, m.clone().multiply(T(0, 0.7 + sh / 2, 0))); }
        bag.add(box(w + 0.3, 0.4, d + 0.3), MT.graniteDark, m.clone().multiply(T(0, h - 0.2, 0)));
        for (const sd of [1, -1]) bag.add(box(1.4, 0.8, 0.05), MT.bronzeLight, m.clone().multiply(T(0, h * 0.55, sd * (d / 2 + 0.03))));
        const sc = f.scale || 1.6; const top = m.clone().multiply(T(0, h, 0)).multiply(S(sc, sc, sc));
        const seat = horse(bag, MT.bronze, top, f.pose || 'paso');
        human(bag, MT.bronze, seat.clone().multiply(T(0, -0.42, 0)), 'sentado', { hat: 'bicornio', armFwd: -0.9 });
        if (f.brazo) bag.add(cap(0.055, 0.5).translate(0, -0.3, 0), MT.bronze, seat.clone().multiply(T(-0.21, 0.05, 0)).multiply(RX(-2.3)));
        colliders.push([f.x, f.z, Math.max(w, d) / 2 + 1.4]); break;
      }
      case 'estatua': {
        const h = f.ped || 3.2, w = f.pw || 1.6;
        bag.add(box(w + 1.4, 0.3, w + 1.4), MT.granite, m.clone().multiply(T(0, 0.15, 0)));
        bag.add(box(w, h - 0.3, w), f.stone === 'marmol' ? MT.marble : MT.granite, m.clone().multiply(T(0, 0.3 + (h - 0.3) / 2, 0)));
        bag.add(box(w + 0.25, 0.25, w + 0.25), MT.graniteDark, m.clone().multiply(T(0, h - 0.12, 0)));
        const sc = f.scale || 1.5; human(bag, f.mat === 'marmol' ? MT.marble : MT.bronze, m.clone().multiply(T(0, h, 0)).multiply(S(sc, sc, sc)), f.pose || 'recto', { coat: true, armFwd: f.pose === 'sentado' ? -0.9 : 0 });
        if (f.cortina) { // fuente de cortina de agua alrededor del monumento
          const R = f.cortina; bag.add(new THREE.RingGeometry(R - 0.5, R + 0.5, 48).rotateX(-Math.PI / 2), MT.water, m.clone().multiply(T(0, 0.06, 0)));
          bag.add(new THREE.TorusGeometry(R + 0.55, 0.12, 6, 48).rotateX(Math.PI / 2), MT.stone, m.clone().multiply(T(0, 0.1, 0)));
          bag.add(new THREE.CylinderGeometry(R, R, 1.3, 48, 1, true), MT.curtain, m.clone().multiply(T(0, 0.7, 0)));
        }
        colliders.push([f.x, f.z, f.cortina ? f.cortina + 0.4 : w / 2 + 0.9]); break;
      }
      case 'busto': {
        const h = f.ped || 1.6;
        bag.add(box(0.7, h, 0.55), MT.granite, m.clone().multiply(T(0, h / 2, 0)));
        bag.add(new THREE.LatheGeometry([V2(0, 0), V2(0.3, 0), V2(0.28, 0.12), V2(0.2, 0.3), V2(0.08, 0.34), V2(0, 0.34)], 12).scale(1, 1, 0.65), MT.bronze, m.clone().multiply(T(0, h, 0)));
        bag.add(sph(0.14).scale(0.85, 1.1, 0.95), MT.bronze, m.clone().multiply(T(0, h + 0.5, 0)));
        colliders.push([f.x, f.z, 0.6]); break;
      }
      case 'obelisco': case 'monolito': {
        const h = f.h || (f.k === 'obelisco' ? 9 : 2.2), w = f.w || (f.k === 'obelisco' ? 1.3 : 0.8);
        bag.add(box(w * 1.9, 0.4, w * 1.9), MT.granite, m.clone().multiply(T(0, 0.2, 0)));
        const g = new THREE.CylinderGeometry(w * 0.5 * 0.72, w * 0.5, h, 4, 1); g.rotateY(Math.PI / 4); bag.add(g, f.stone === 'marmol' ? MT.marble : MT.stone, m.clone().multiply(T(0, 0.4 + h / 2, 0)));
        if (f.k === 'obelisco') { const t = new THREE.ConeGeometry(w * 0.36 * 1.414 / 1.414 * 0.72, w * 0.6, 4); t.rotateY(Math.PI / 4); bag.add(t, MT.stone, m.clone().multiply(T(0, 0.4 + h + w * 0.3, 0))); }
        for (let k = 0; k < (f.placas || 0); k++) { const a = k / (f.placas || 1) * Math.PI * 2; bag.add(box(0.7, 0.45, 0.03), MT.bronzeLight, m.clone().multiply(RY(a)).multiply(T(0, 0.4 + h * 0.45, w * 0.5 * 0.86 + 0.03))); }
        colliders.push([f.x, f.z, w]); break;
      }
      case 'placa': bag.add(box(0.8, 1.0, 0.3), MT.graniteDark, m.clone().multiply(T(0, 0.5, 0))); bag.add(box(0.5, 0.35, 0.02), MT.bronzeLight, m.clone().multiply(T(0, 0.65, 0.16))); break;
      case 'glorieta': {
        const r = f.r || 4; const n = 8;
        bag.add(cyl(r + 0.4, r + 0.5, 0.6, n), MT.stone, m.clone().multiply(T(0, 0.3, 0)));
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; bag.add(cyl(0.09, 0.09, 3.2, 8), MT.iron, m.clone().multiply(T(Math.cos(a) * r, 2.2, Math.sin(a) * r))); }
        bag.add(new THREE.ConeGeometry(r + 0.8, 1.8, n), MT.iron, m.clone().multiply(T(0, 4.7, 0)));
        colliders.push([f.x, f.z, r + 0.5]); break;
      }
      case 'pergola': {
        const L = f.len || 12, W = f.w || 3; const n = Math.max(2, Math.round(L / 3));
        for (let i = 0; i <= n; i++) for (const sd of [1, -1]) bag.add(box(0.25, 2.6, 0.25), MT.concrete, m.clone().multiply(T(sd * W / 2, 1.3, -L / 2 + i * L / n)));
        for (const sd of [1, -1]) bag.add(box(0.2, 0.25, L + 0.4), MT.concrete, m.clone().multiply(T(sd * W / 2, 2.7, 0)));
        for (let i = 0; i <= n * 2; i++) bag.add(box(W + 0.8, 0.12, 0.14), MT.wood, m.clone().multiply(T(0, 2.88, -L / 2 + i * L / (n * 2))));
        break;
      }
      case 'juegos': playground(bag, MT, m, f, colliders); break;
      case 'calesita': {
        bag.add(cyl(4.2, 4.2, 0.35, 24), MT.wood, m.clone().multiply(T(0, 0.18, 0)));
        bag.add(cyl(0.25, 0.25, 3.4, 10), MT.yellow, m.clone().multiply(T(0, 1.9, 0)));
        bag.add(new THREE.ConeGeometry(4.6, 1.6, 24), MT.red, m.clone().multiply(T(0, 4.3, 0)));
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; bag.add(cyl(0.04, 0.04, 3.2, 6), MT.bronzeLight, m.clone().multiply(T(Math.cos(a) * 3.4, 1.9, Math.sin(a) * 3.4))); bag.add(box(0.35, 0.5, 0.9), [MT.red, MT.blue, MT.yellow, MT.green][i % 4], m.clone().multiply(T(Math.cos(a) * 3.4, 1.0, Math.sin(a) * 3.4)).multiply(RY(-a))); }
        colliders.push([f.x, f.z, 4.6]); break;
      }
      case 'kiosco': bag.add(box(2.4, 2.4, 1.8), MT.green, m.clone().multiply(T(0, 1.2, 0))); bag.add(box(2.8, 0.15, 2.3), MT.iron, m.clone().multiply(T(0, 2.5, 0))); colliders.push([f.x, f.z, 1.6]); break;
      case 'escultura': {
        if (f.style === 'borges') { // sentado en una roca, con bastón; piedra clara, zócalo bajo y baranda baja
          bag.add(box(2.2, 0.3, 2.2), MT.granite, m.clone().multiply(T(0, 0.15, 0)));
          bag.add(sph(0.55, 9, 7).scale(1.1, 0.8, 0.9), MT.stone, m.clone().multiply(T(0, 0.62, -0.1)));
          human(bag, MT.stone, m.clone().multiply(T(0, 0.35, -0.1)).multiply(S(1.05, 1.05, 1.05)), 'sentado', { armFwd: -0.7 });
          bag.add(cyl(0.02, 0.02, 1.0, 6), MT.stone, m.clone().multiply(T(0.18, 0.75, 0.55)).multiply(RX(0.2)));
          for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; bag.add(cyl(0.025, 0.025, 0.6, 6), MT.iron, m.clone().multiply(T(Math.cos(a) * 1.6, 0.3, Math.sin(a) * 1.6))); }
          bag.add(new THREE.TorusGeometry(1.6, 0.02, 4, 32).rotateX(Math.PI / 2), MT.iron, m.clone().multiply(T(0, 0.58, 0)));
          colliders.push([f.x, f.z, 1.7]); break;
        }
        if (f.style === 'gardel') { // cemento policromado, 1,76 m, traje oscuro y sombrero
          bag.add(box(0.9, 0.35, 0.9), MT.granite, m.clone().multiply(T(0, 0.17, 0)));
          human(bag, MT.suit, m.clone().multiply(T(0, 0.35, 0)).multiply(S(1.02, 1.02, 1.02)), 'recto', { hat: 'ala', hatMat: MT.hat, armMat: MT.suit });
          bag.add(sph(0.114, 12, 10).scale(0.86, 1.06, 0.96), MT.skin, m.clone().multiply(T(0, 0.35 + 1.5 * 1.02, 0.01)));
          colliders.push([f.x, f.z, 0.7]); break;
        }
        const h = f.ped || 0.6; bag.add(box(1.2, h, 1.2), MT.granite, m.clone().multiply(T(0, h / 2, 0)));
        human(bag, MT.bronze, m.clone().multiply(T(0, h, 0)).multiply(S(f.scale || 1, f.scale || 1, f.scale || 1)), f.pose || 'recto', { coat: true });
        colliders.push([f.x, f.z, 0.9]); break;
      }
      case 'lolamora': lolaMoraAlberdi(bag, MT, m, colliders, f); break;
      case 'piramide': piramide(bag, MT, m, colliders, f); break;
      case 'tunel': {
        const L = f.len || 10, n = 6;
        for (let i = 0; i < n; i++) { const z = -L / 2 + i * L / (n - 1); bag.add(new THREE.TorusGeometry(1.6, 0.06, 6, 20, Math.PI), MT.iron, m.clone().multiply(T(0, 0, z))); }
        for (const sd of [1, -1]) bag.add(new THREE.PlaneGeometry(L, 2.2).rotateY(Math.PI / 2), MT.curtain, m.clone().multiply(T(sd * 1.55, 1.1, 0)));
        bag.add(box(3.6, 0.05, L + 0.6), MT.water, m.clone().multiply(T(0, 0.03, 0)));
        colliders.push([f.x, f.z, 0.6]); break;
      }
    }
  }
  bag.build(group, settings.shadows > 0);
  // bancos (instanciados): patas de hormigón, asiento y respaldo de listones de madera
  if (benches.length) {
    const g1 = mergeGeometries([box(0.12, 0.42, 0.5).translate(-0.75, 0.21, 0), box(0.12, 0.42, 0.5).translate(0.75, 0.21, 0), box(0.12, 0.45, 0.12).translate(-0.75, 0.65, -0.2), box(0.12, 0.45, 0.12).translate(0.75, 0.65, -0.2)].map(ni));
    const g2 = mergeGeometries([0, 1, 2, 3].map(i => box(1.8, 0.04, 0.1).translate(0, 0.44, -0.18 + i * 0.12)).concat([0, 1].map(i => box(1.8, 0.1, 0.035).translate(0, 0.62 + i * 0.16, -0.23))).map(ni));
    const legs = new THREE.InstancedMesh(g1, MT.concrete, benches.length), seat = new THREE.InstancedMesh(g2, MT.wood, benches.length);
    benches.forEach((b, i) => { const mm = T(b.x, Y0, b.z).multiply(RY(b.rot || 0)); legs.setMatrixAt(i, mm); seat.setMatrixAt(i, mm); });
    for (const im of [legs, seat]) { im.castShadow = settings.shadows > 1; im.receiveShadow = true; group.add(im); }
  }
  // faroles (instanciados): columna de fundición con farol de 4 caras; de noche se encienden
  // faroles (instanciados por estilo): 'colonial' = columna de fundición con farol de 4 caras; 'globo' = poste con globo blanco
  const lampSets = [];
  const STY = {
    colonial: { pole: [cyl(0.14, 0.18, 0.5, 10).translate(0, 0.25, 0), cyl(0.05, 0.07, 3.3, 8).translate(0, 2.1, 0), cyl(0.1, 0.07, 0.25, 8).translate(0, 3.8, 0), new THREE.ConeGeometry(0.3, 0.3, 4).rotateY(Math.PI / 4).translate(0, 4.55, 0), sph(0.06, 6, 4).translate(0, 4.74, 0)], glass: new THREE.CylinderGeometry(0.22, 0.15, 0.5, 4, 1).rotateY(Math.PI / 4).translate(0, 4.15, 0) },
    globo: { pole: [cyl(0.13, 0.17, 0.6, 10).translate(0, 0.3, 0), cyl(0.05, 0.075, 3.0, 8).translate(0, 2.0, 0), cyl(0.09, 0.06, 0.18, 8).translate(0, 3.55, 0)], glass: sph(0.26, 14, 10).translate(0, 3.85, 0) },
  };
  for (const [sty, def] of Object.entries(STY)) {
    const L = lamps.filter(l => (l.style === 'globo' ? 'globo' : 'colonial') === sty); if (!L.length) continue;
    const pm = new THREE.InstancedMesh(mergeGeometries(def.pole.map(ni)), MT.iron, L.length), gm = new THREE.InstancedMesh(def.glass, MT.glass, L.length);
    L.forEach((l, i) => { const mm = T(l.x, Y0, l.z); pm.setMatrixAt(i, mm); gm.setMatrixAt(i, mm); colliders.push([l.x, l.z, 0.18, 'farol', l]); });
    pm.castShadow = settings.shadows > 1; group.add(pm, gm); lampSets.push({ L, pm, gm, idx: new Map(L.map((l, i) => [l, i])) });
  }
  return {
    group, colliders, lamps,
    breakLamp(l) { const z = new THREE.Matrix4().makeScale(0, 0, 0); for (const st of lampSets) { const i = st.idx.get(l); if (i == null) continue; for (const im of [st.pm, st.gm]) { im.setMatrixAt(i, z); im.instanceMatrix.needsUpdate = true; } } },
    setNight(n) { MT.glass.emissive.setHex(n > 0.3 ? 0xffc27a : 0x000000); MT.glass.emissiveIntensity = n > 0.3 ? 2.2 : 0; },
  };
}

function fountain(bag, MT, f, colliders) {
  const r = f.r || 4, m = T(f.x, Y0, f.z).multiply(RY(f.rot || 0));
  const rim = new THREE.LatheGeometry([V2(r - 0.35, 0), V2(r, 0), V2(r + 0.08, 0.5), V2(r + 0.08, 0.62), V2(r - 0.3, 0.62), V2(r - 0.35, 0.1)], 48);
  bag.add(rim, f.stone === 'marmol' ? MT.marble : MT.stone, m);
  bag.add(new THREE.CircleGeometry(r - 0.3, 40).rotateX(-Math.PI / 2), MT.water, m.clone().multiply(T(0, 0.45, 0)));
  if (f.tiers !== 0) {
    const n = f.tiers || 2; let y = 0.45, rr = r * 0.32;
    bag.add(cyl(0.35, 0.5, 1.0, 16), MT.stone, m.clone().multiply(T(0, y + 0.5, 0)));
    for (let i = 0; i < n; i++) {
      y += i === 0 ? 1.0 : 0.9;
      bag.add(new THREE.LatheGeometry([V2(0, -0.25), V2(0.2, -0.25), V2(rr, 0), V2(rr + 0.05, 0.12), V2(rr - 0.1, 0.12), V2(0, 0.02)], 32), MT.stone, m.clone().multiply(T(0, y, 0)));
      bag.add(new THREE.CircleGeometry(rr - 0.1, 24).rotateX(-Math.PI / 2), MT.water, m.clone().multiply(T(0, y + 0.1, 0)));
      bag.add(cyl(0.12, 0.2, 0.9, 12), MT.stone, m.clone().multiply(T(0, y + 0.45, 0)));
      rr *= 0.6;
    }
    bag.add(sph(0.18, 10, 8), MT.stone, m.clone().multiply(T(0, y + 0.95, 0)));
  }
  colliders.push([f.x, f.z, r + 0.1]);
}

function playground(bag, MT, m, f, colliders) {
  const w = f.w || 12, d = f.d || 9;
  bag.add(box(w, 0.04, d), MT.rubber, m.clone().multiply(T(0, 0.02, 0)));
  // hamacas
  for (const sd of [-1, 1]) bag.add(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), MT.red, m.clone().multiply(T(-w / 4 + sd * 1.2, 1.25, -d / 4)).multiply(RZ(sd * 0.25)));
  bag.add(cyl(0.05, 0.05, 2.8, 6), MT.red, m.clone().multiply(T(-w / 4, 2.45, -d / 4)).multiply(RZ(Math.PI / 2)));
  for (const sd of [-0.6, 0.6]) { bag.add(box(0.5, 0.05, 0.2), MT.iron, m.clone().multiply(T(-w / 4 + sd, 0.5, -d / 4))); bag.add(cyl(0.01, 0.01, 1.9, 4), MT.iron, m.clone().multiply(T(-w / 4 + sd, 1.45, -d / 4))); }
  // tobogán
  bag.add(box(0.8, 1.6, 0.8), MT.blue, m.clone().multiply(T(w / 4, 0.8, -d / 4)));
  bag.add(box(0.6, 0.05, 2.6), MT.yellow, m.clone().multiply(T(w / 4, 0.85, -d / 4 + 1.6)).multiply(RX(0.55)));
  // sube y baja y trepador
  bag.add(box(0.2, 0.08, 2.6), MT.yellow, m.clone().multiply(T(-w / 4, 0.45, d / 4)).multiply(RX(0.18)));
  bag.add(cyl(0.12, 0.15, 0.4, 8), MT.red, m.clone().multiply(T(-w / 4, 0.2, d / 4)));
  bag.add(new THREE.SphereGeometry(1.1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), MT.green, m.clone().multiply(T(w / 4, 0, d / 4)));
  colliders.push([f.x, f.z, Math.min(w, d) * 0.3]);
}

// Monumento a Juan Bautista Alberdi (Lola Mora, 1904): base barroca escalonada de mármol, grupo piramidal con Alberdi de pie
// (brazos cruzados) en la cima, la República subiendo con un libro, la Música sentada atrás y un putto; hoy bajo una
// cubierta poligonal translúcida sobre postes y costillas metálicas.
function lolaMoraAlberdi(bag, MT, m, colliders, f) {
  for (let k = 0; k < 3; k++) bag.add(box(7.4 - k * 1.2, 0.3, 7.4 - k * 1.2), MT.marble, m.clone().multiply(T(0, 0.15 + k * 0.3, 0)));
  bag.add(box(3.6, 2.2, 3.6), MT.marble, m.clone().multiply(T(0, 2.0, 0)));
  for (const sd of [1, -1]) bag.add(box(3.62, 1.2, 0.05), MT.onyx, m.clone().multiply(T(0, 2.0, sd * 1.8)));
  bag.add(box(4.0, 0.35, 4.0), MT.marble, m.clone().multiply(T(0, 3.25, 0)));
  // roca / pirámide del grupo
  const rock = new THREE.ConeGeometry(1.8, 2.6, 7, 3); const rp = rock.attributes.position; for (let i = 0; i < rp.count; i++) { const n = Math.sin(i * 12.9898) * 0.12; rp.setX(i, rp.getX(i) * (1 + n)); rp.setZ(i, rp.getZ(i) * (1 - n)); } rock.computeVertexNormals();
  bag.add(rock, MT.marble, m.clone().multiply(T(0, 4.7, 0)));
  human(bag, MT.marble, m.clone().multiply(T(0, 5.9, 0)).multiply(S(1.25, 1.25, 1.25)), 'cruzados', { coat: true });
  human(bag, MT.marble, m.clone().multiply(T(0.3, 3.6, 1.35)).multiply(RX(0.35)).multiply(S(1.15, 1.15, 1.15)), 'brazo', {});           // la República que sube con el libro
  bag.add(box(0.28, 0.06, 0.2), MT.marble, m.clone().multiply(T(0.0, 5.55, 1.3)));
  human(bag, MT.marble, m.clone().multiply(T(-0.4, 3.45, -1.45)).multiply(RY(Math.PI)).multiply(S(1.1, 1.1, 1.1)), 'sentado', { armFwd: -0.6 }); // la Música
  human(bag, MT.marble, m.clone().multiply(T(1.3, 3.45, 0.7)).multiply(S(0.55, 0.55, 0.55)), 'sentado', { armFwd: -1.2 });           // putto
  // cubierta octogonal translúcida sobre 8 postes
  const R = 6.2, H = 10.5;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; bag.add(cyl(0.11, 0.13, H, 8), MT.steel, m.clone().multiply(T(Math.cos(a) * R, H / 2, Math.sin(a) * R))); bag.add(box(0.12, 0.14, R + 0.4).translate(0, 0, -(R + 0.4) / 2), MT.steel, m.clone().multiply(T(Math.cos(a) * R, H + 0.9, Math.sin(a) * R)).multiply(RY(Math.PI / 2 - a)).multiply(RX(0.16))); }
  const roof = new THREE.ConeGeometry(R + 0.6, 2.0, 8, 1, true); roof.rotateY(Math.PI / 8); bag.add(roof, MT.canopy, m.clone().multiply(T(0, H + 1.0, 0)));
  colliders.push([m.elements[12], m.elements[14], 3.9]);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; colliders.push([m.elements[12] + Math.cos(a) * R, m.elements[14] + Math.sin(a) * R, 0.2]); }
  void f;
}
// Pirámide de 1818 (Plaza Belgrano): obelisco de ladrillo revestido en mármol blanco, pedestal cuadrado con cornisa sobre
// zócalo escalonado, fuste que se afina y esfera metálica; rodeado por una reja de acero y vidrio.
function piramide(bag, MT, m, colliders, f) {
  const H = f.h || 9;
  for (let k = 0; k < 3; k++) bag.add(box(3.4 - k * 0.5, 0.3, 3.4 - k * 0.5), MT.marble, m.clone().multiply(T(0, 0.15 + k * 0.3, 0)));
  bag.add(box(1.9, 1.6, 1.9), MT.marble, m.clone().multiply(T(0, 1.7, 0))); bag.add(box(2.2, 0.25, 2.2), MT.marble, m.clone().multiply(T(0, 2.6, 0)));
  const sh = new THREE.CylinderGeometry(0.42, 0.78, H - 3.6, 4, 1); sh.rotateY(Math.PI / 4); bag.add(sh, MT.marble, m.clone().multiply(T(0, 2.72 + (H - 3.6) / 2, 0)));
  const tip = new THREE.ConeGeometry(0.42, 0.5, 4); tip.rotateY(Math.PI / 4); bag.add(tip, MT.marble, m.clone().multiply(T(0, 2.72 + H - 3.6 + 0.25, 0)));
  bag.add(sph(0.3, 12, 10), MT.bronzeLight, m.clone().multiply(T(0, 2.72 + H - 3.6 + 0.75, 0)));
  // reja de acero y vidrio (cuadrado de 7 m)
  const Rr = 3.5;
  for (let sd = 0; sd < 4; sd++) { const mm = m.clone().multiply(RY(sd * Math.PI / 2)); bag.add(new THREE.PlaneGeometry(2 * Rr, 1.1), MT.curtain, mm.clone().multiply(T(0, 0.6, Rr))); bag.add(box(2 * Rr, 0.06, 0.06), MT.steel, mm.clone().multiply(T(0, 1.17, Rr))); for (let i = 0; i <= 4; i++) bag.add(box(0.06, 1.2, 0.06), MT.steel, mm.clone().multiply(T(-Rr + i * Rr / 2, 0.6, Rr))); }
  colliders.push([m.elements[12], m.elements[14], Rr + 0.2]);
}
