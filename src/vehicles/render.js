// Render instanciado de vehículos: un InstancedMesh por tipo (carrocería, faros, stops, patentes, calcos),
// ruedas globales, balizas de patrullero. Pintura por instancia sin teñir vidrios/gomas; material por
// vértice (pintura, vidrio, plástico, cromo, luminoso) y reflejos del cielo con un mapa de entorno.
import * as THREE from 'three';
import { buildModels, makeDecalAtlas, makePlateAtlas } from './models.js';
import { SPECS } from './specs.js';
import { addBackdropUniform } from '../render/sky.js';

const MAX = { sedan: 80, hatch: 64, pickup: 40, suv: 36, taxi: 40, classic: 20, van: 30, truck: 12, police: 16, bus: 14, moto: 48 };

function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2, envMapIntensity: 1.0 });
  m.onBeforeCompile = (sh) => {
    addBackdropUniform(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPaint; attribute float aMat; attribute vec2 aNrm; attribute vec4 aDmg; varying float vMat; varying float vDent;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          // abolladuras: empuja la chapa hacia adentro en la zona golpeada, con arrugas
          float dn = fract(sin(dot(position.xz * 6.3 + position.y * 2.1, vec2(12.9898, 78.233))) * 43758.5453);
          float df = aDmg.x * smoothstep(0.55, 1.0, aNrm.x), dr = aDmg.y * smoothstep(0.55, 1.0, -aNrm.x);
          float dl = aDmg.z * smoothstep(0.55, 1.0, aNrm.y), dR = aDmg.w * smoothstep(0.55, 1.0, -aNrm.y);
          transformed.z += (dr - df) * (0.26 + 0.22 * dn);
          transformed.x += (dR - dl) * (0.12 + 0.12 * dn);
          transformed.y -= (df + dr) * 0.07 * dn + (dl + dR) * 0.04 * dn;
          vDent = clamp(max(max(df, dr), max(dl, dR)) * (0.35 + 0.65 * dn), 0.0, 1.0);
        }`)
      .replace('#include <color_vertex>', `
        vColor = vec4(1.0);
        #ifdef USE_COLOR
          vColor.rgb *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aPaint);
        #endif
        vMat = aMat;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMat; varying float vDent;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n        diffuseColor.rgb *= 1.0 - vDent * 0.45;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float cm = floor(vMat + 0.5);
        roughnessFactor = cm < 0.5 ? 0.28 : (cm < 1.5 ? 0.05 : (cm < 2.5 ? 0.8 : (cm < 3.5 ? 0.18 : 0.45)));
        roughnessFactor = mix(roughnessFactor, 0.9, vDent);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = cm < 0.5 ? 0.32 : ((cm > 2.5 && cm < 3.5) ? 1.0 : 0.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (cm > 4.5) totalEmissiveRadiance += diffuseColor.rgb * 0.9;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular )
          radiance *= cm > 0.5 && cm < 1.5 ? 2.2 : (cm < 0.5 ? 1.35 : 1.0);
        #endif`);
  };
  m.customProgramCacheKey = () => 'carpaint2';
  return m;
}
function plateMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: makePlateAtlas(), roughness: 0.5, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = (sh) => {
    addBackdropUniform(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPlate;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = vec2((mod(aPlate, 4.0) + uv.x) / 4.0, 1.0 - (floor(aPlate / 4.0) + 1.0 - uv.y) / 4.0);
        #endif`);
  };
  m.customProgramCacheKey = () => 'plate';
  return m;
}

export class VehicleRenderer {
  constructor(scene) {
    this.models = buildModels();
    this.group = new THREE.Group(); this.group.name = 'vehicles'; scene.add(this.group);
    this.paintMat = paintMaterial();
    this.plateMat = plateMaterial();
    this.hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
    this.tlMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.types = {};
    this.decalMat = new THREE.MeshStandardMaterial({ map: makeDecalAtlas(), transparent: true, alphaTest: 0.05, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    let wheelCount = 0;
    for (const [type, n] of Object.entries(MAX)) {
      const mdl = this.models[type];
      const body = new THREE.InstancedMesh(mdl.body, this.paintMat, n); body.castShadow = true; body.receiveShadow = true; body.count = 0; body.frustumCulled = false;
      body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      const dmgAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); mdl.body.setAttribute('aDmg', dmgAttr);
      const hl = new THREE.InstancedMesh(mdl.hl, this.hlMat, n); hl.count = 0; hl.frustumCulled = false; hl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      const tl = new THREE.InstancedMesh(mdl.tl, this.tlMat, n); tl.count = 0; tl.frustumCulled = false; tl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      this.group.add(body, hl, tl);
      const t = { body, hl, tl, n, free: [], used: 0, list: new Array(n).fill(null), dmgAttr };
      for (let i = n - 1; i >= 0; i--) t.free.push(i);
      if (mdl.plate && mdl.plate.attributes.position.count) {
        const g = mdl.plate; t.plateAttr = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('aPlate', t.plateAttr);
        t.plate = new THREE.InstancedMesh(g, this.plateMat, n); t.plate.count = 0; t.plate.frustumCulled = false; this.group.add(t.plate);
      }
      if (mdl.siren) { t.siren = new THREE.InstancedMesh(mdl.siren, new THREE.MeshBasicMaterial({ color: 0xffffff }), n); t.siren.count = 0; t.siren.frustumCulled = false; t.siren.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); this.group.add(t.siren); }
      if (mdl.decal) { t.decal = new THREE.InstancedMesh(mdl.decal, this.decalMat, n); t.decal.count = 0; t.decal.frustumCulled = false; this.group.add(t.decal); }
      if (mdl.deliveryBox) { mdl.deliveryBox.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); t.box = new THREE.InstancedMesh(mdl.deliveryBox, this.paintMat, n); t.box.count = 0; t.box.frustumCulled = false; this.group.add(t.box); }
      this.types[type] = t; wheelCount += n * mdl.wheels.pos.length;
    }
    this.models.wheel.setAttribute('aDmg', new THREE.InstancedBufferAttribute(new Float32Array(wheelCount * 4), 4));
    this.wheels = new THREE.InstancedMesh(this.models.wheel, this.paintMat, wheelCount);
    this.wheels.count = 0; this.wheels.frustumCulled = false; this.wheels.castShadow = true; this.group.add(this.wheels);
    this.vehicles = new Set();
    this._m = new THREE.Matrix4(); this._m2 = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
    this.night = 0; this.time = 0; this.plateSeq = 0;
  }
  setEnv(tex) { if (tex && this.paintMat.envMap !== tex) { this.paintMat.envMap = tex; this.paintMat.needsUpdate = true; } }
  add(v) {
    const t = this.types[v.type]; if (!t || !t.free.length) return false;
    v.slot = t.free.pop(); t.list[v.slot] = v; this.vehicles.add(v);
    const c = this._c.set(v.color || '#dddddd').convertSRGBToLinear();
    t.body.setColorAt(v.slot, c); t.body.instanceColor.needsUpdate = true;
    if (t.plateAttr) { t.plateAttr.setX(v.slot, (this.plateSeq = (this.plateSeq * 7 + 5) % 16)); t.plateAttr.needsUpdate = true; }
    const d = v.dmg || [0, 0, 0, 0]; t.dmgAttr.setXYZW(v.slot, d[0], d[1], d[2], d[3]); t.dmgAttr.needsUpdate = true;
    return true;
  }
  remove(v) {
    const t = this.types[v.type]; if (!t || v.slot < 0) return;
    t.list[v.slot] = null; t.free.push(v.slot); v.slot = -1; this.vehicles.delete(v);
  }
  setColor(v, hex) { const t = this.types[v.type]; if (v.slot < 0) return; v.color = hex; t.body.setColorAt(v.slot, this._c.set(hex).convertSRGBToLinear()); t.body.instanceColor.needsUpdate = true; }
  update(dt, camPos) {
    this.time += dt;
    const m = this._m, q = this._q, e = this._e, p = this._p, s = this._s;
    let wi = 0; const hidden = this._hidden || (this._hidden = new THREE.Matrix4().makeScale(0, 0, 0)); const wm = this._wm || (this._wm = new THREE.Matrix4());
    for (const [type, t] of Object.entries(this.types)) {
      let maxUsed = 0;
      for (let i = 0; i < t.n; i++) {
        const v = t.list[i];
        if (!v || v.hidden) { t.body.setMatrixAt(i, hidden); t.hl.setMatrixAt(i, hidden); t.tl.setMatrixAt(i, hidden); if (t.decal) t.decal.setMatrixAt(i, hidden); if (t.siren) t.siren.setMatrixAt(i, hidden); if (t.box) t.box.setMatrixAt(i, hidden); if (t.plate) t.plate.setMatrixAt(i, hidden); continue; }
        maxUsed = i + 1;
        e.set(v.pitch, v.h, v.roll); q.setFromEuler(e); p.set(v.x, v.y + (v.flipOffset || 0), v.z);
        m.compose(p, q, s);
        if (v.flip) { this._m2.makeRotationZ(v.flip); m.multiply(this._m2); }
        const dm = v.dmg || [0, 0, 0, 0];
        t.body.setMatrixAt(i, m); t.hl.setMatrixAt(i, dm[0] > 0.25 ? hidden : m); t.tl.setMatrixAt(i, dm[1] > 0.25 ? hidden : m); if (t.decal) t.decal.setMatrixAt(i, m); if (t.plate) t.plate.setMatrixAt(i, dm[0] > 0.45 || dm[1] > 0.45 ? hidden : m);
        // faros: lente clara de día, encendidos de noche
        if (v.dmgDirty) { const d = v.dmg; t.dmgAttr.setXYZW(i, d[0], d[1], d[2], d[3]); t.dmgAttr.needsUpdate = true; v.dmgDirty = false; }
        const on = (this.night > 0.3 || v.lights) && !v.dead; const brokenF = v.dmg && v.dmg[0] > 0.55, brokenR = v.dmg && v.dmg[1] > 0.55;
        if (brokenF) t.hl.setColorAt(i, this._c.setRGB(0.08, 0.08, 0.09)); else t.hl.setColorAt(i, this._c.setRGB(on ? 3.2 : 0.5, on ? 3.0 : 0.54, on ? 2.6 : 0.6));
        const br = brokenR ? 0.05 : v.brakeLight ? 3.5 : (on ? 1.4 : 0.42);
        t.tl.setColorAt(i, this._c.setRGB(br, br * 0.06, br * 0.05));
        if (t.siren) {
          t.siren.setMatrixAt(i, m);
          const ph = Math.floor(this.time * 7 + i) % 2;
          if (v.siren) t.siren.setColorAt(i, ph ? this._c.setRGB(0.2, 0.5, 6) : this._c.setRGB(0.05, 0.1, 0.9)); else t.siren.setColorAt(i, this._c.setRGB(0.18, 0.22, 0.4));
        }
        if (t.box) t.box.setMatrixAt(i, v.delivery ? m : hidden);
        // ruedas
        const mdl = this.models[type]; const W = mdl.wheels;
        for (let k = 0; k < W.pos.length; k++) {
          const [lx, lz] = W.pos[k];
          const steer = lz > 0 ? v.steerAngle : 0;
          this._m2.compose(this._p.set(lx, W.r, lz), this._q.setFromEuler(this._e.set(v.wheelSpin, steer, 0, 'YXZ')), this._s.set(W.w, W.r, W.r));
          wm.multiplyMatrices(m, this._m2);
          this.wheels.setMatrixAt(wi++, wm);
          this._s.set(1, 1, 1);
        }
        void camPos;
      }
      t.body.count = maxUsed; t.hl.count = maxUsed; t.tl.count = maxUsed; if (t.siren) t.siren.count = maxUsed; if (t.box) t.box.count = maxUsed;
      t.body.instanceMatrix.needsUpdate = true; t.hl.instanceMatrix.needsUpdate = true; t.tl.instanceMatrix.needsUpdate = true;
      t.hl.instanceColor.needsUpdate = true; t.tl.instanceColor.needsUpdate = true;
      if (t.siren) { t.siren.instanceMatrix.needsUpdate = true; t.siren.instanceColor.needsUpdate = true; }
      if (t.box) t.box.instanceMatrix.needsUpdate = true;
      if (t.decal) { t.decal.count = maxUsed; t.decal.instanceMatrix.needsUpdate = true; }
      if (t.plate) { t.plate.count = maxUsed; t.plate.instanceMatrix.needsUpdate = true; }
    }
    this.wheels.count = wi; this.wheels.instanceMatrix.needsUpdate = true;
  }
}
export { SPECS };
