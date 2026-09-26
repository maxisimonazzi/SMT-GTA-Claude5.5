// Ensambla la ciudad: suelo, demarcación, edificios, hitos, vegetación, relieve de fondo, cielo y luces.
import * as THREE from 'three';
import * as TX from '../render/textures.js';
import { buildFacadeAtlas, buildSignAtlas, applyPhotoModules } from '../render/facades.js';
import { buildGround, buildMarkings } from './ground.js';
import { buildBuildings, createBuildingMaterial } from './buildings.js';
import { Vegetation } from './vegetation.js';
import { buildTerrain } from './terrain.js';
import { createSkyDome, applySkyPreset, patchFog, TIME_PRESETS, sunDirection, applyAerial } from '../render/sky.js';
import { buildLandmarks } from './landmarks.js';
import { buildPlazaFeatures } from './plazas.js';
import { buildNamedSigns } from './signs.js';
import { NAMED_PLACES, HEALTH_PLACES } from './places.js';
import { makeEnvMap } from '../render/envmap.js';

export class World {
  constructor(map, network, renderer, settings, progress = () => { }) {
    this.map = map; this.net = network; this.settings = settings; this.r = renderer;
    this.scene = new THREE.Scene();
    this.preset = TIME_PRESETS[settings.timeOfDay] || TIME_PRESETS.dia;
    patchFog(); // antes de compilar cualquier material
    progress('Texturas');
    this.tex = {
      asphalt: TX.makeAsphalt(), sidewalk: TX.makeSidewalk(), sidewalkAtlas: TX.makeSidewalkAtlas(), plazaPave: TX.makePlazaPavings(), paving: TX.makePaving(), grass: TX.makeGrass(), dirt: TX.makeDirt(),
      gravel: TX.makeGravel(), roof: TX.makeRoof(), water: TX.makeWater(), concrete: TX.makeConcrete(), markings: TX.makeMarkings(),
      glow: TX.makeGlow(128, 2.0), smoke: TX.makeSmoke(),
    };
    this.atlas = buildFacadeAtlas(); this.atlas.signs = buildSignAtlas();
    this.facadeMods = applyPhotoModules(this.atlas); // módulos fotográficos reales (si están empaquetados), asincrónico
    progress('Calles y veredas');
    const g = buildGround(map, this.tex); this.scene.add(g.group); this.waterMat = g.waterMat;
    this.scene.add(buildMarkings(map, network, this.tex));
    progress('Edificios');
    this.buildingMat = createBuildingMaterial(this.atlas, this.tex.roof, settings.detail === 0);
    const lm = buildLandmarks(map, this.atlas, this.buildingMat, this.tex);
    this.scene.add(lm.group); this.landmarks = lm;
    this.plazas = buildPlazaFeatures(map, settings); this.scene.add(this.plazas.group);
    this.signs = buildNamedSigns(map, NAMED_PLACES.concat((typeof window !== 'undefined' && window.TUC_NAMED_PLACES) || []), HEALTH_PLACES); this.scene.add(this.signs.group);
    const b = buildBuildings(map, this.buildingMat, lm.replaced, { tanks: settings.detail > 0 });
    this.scene.add(b.group); this.buildingChunks = b.meshes;
    progress('Vegetación');
    this.veg = new Vegetation(map, settings, this.scene);
    progress('Relieve');
    this.terrain = buildTerrain(map);
    renderer.bgScene.add(this.terrain);
    this.sky = createSkyDome(); renderer.bgScene.add(this.sky);
    // luces
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = settings.shadows > 0;
    const sz = [0, 1024, 2048, 4096][settings.shadows] || 1024; const ext = [0, 70, 95, 130][settings.shadows] || 70;
    this.sun.shadow.mapSize.set(sz, sz);
    const sc = this.sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 900;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.scene.add(this.hemi);
    this.bgSun = new THREE.DirectionalLight(0xffffff, 2); renderer.bgScene.add(this.bgSun);
    this.bgHemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); renderer.bgScene.add(this.bgHemi);
    // luces dinámicas nocturnas: faroles cercanos a la cámara + faros del vehículo del jugador
    const nL = [0, 4, 6, 8][settings.detail] ?? 4;
    this.lampLights = []; for (let i = 0; i < nL; i++) { const l = new THREE.PointLight(0xffb46a, 0, 26, 1.6); this.scene.add(l); this.lampLights.push(l); }
    this.headlight = new THREE.SpotLight(0xfff2d8, 0, 70, 0.52, 0.55, 1.4); this.scene.add(this.headlight); this.scene.add(this.headlight.target);
    this.lightAcc = 0;
    this.time = 0;
    this.applyTimeOfDay(settings.timeOfDay, true);
  }
  applyTimeOfDay(id, initial = false) {
    const p = TIME_PRESETS[id] || TIME_PRESETS.dia; this.preset = p; this.night = p.night;
    void initial;
    const dir = sunDirection(p);
    this.sunDir = dir;
    this.sun.color.set(p.sunColor); this.sun.intensity = p.sunI;
    this.hemi.color.set(p.hemiSky); this.hemi.groundColor.set(p.hemiGround); this.hemi.intensity = p.hemiI;
    this.bgSun.color.set(p.sunColor); this.bgSun.intensity = p.sunI * 0.9; this.bgSun.position.copy(dir).multiplyScalar(1000);
    this.bgHemi.color.set(p.hemiSky); this.bgHemi.groundColor.set(p.hemiGround); this.bgHemi.intensity = p.hemiI;
    const dd = this.settings.drawDistance;
    this.scene.fog = new THREE.FogExp2(p.fogColor, Math.max(p.fogDensity, 1.8 / dd));
    this.r.bgScene.fog = new THREE.FogExp2(p.fogColor, 0.000078);
    applyAerial(p);
    applySkyPreset(this.sky, p);
    this.r.renderer.toneMappingExposure = p.exposure; this.r.setBloomLevel?.(p.night);
    try { const rt = makeEnvMap(this.r.renderer, p, dir); if (this._envRT) this._envRT.dispose(); this._envRT = rt; this.envMap = rt.texture; } catch (e) { console.warn('envmap', e); }
    const u = this.buildingMat.userData.uniforms; u.uNight.value = p.night; u.uLitProb.value = p.night >= 1 ? 0.5 : 0.35;
    u.uSkyRefl.value.set(p.horizon).lerp(new THREE.Color(p.zenith), 0.4);
    this.veg.setNight(p.lampsOn, this.tex.glow, this.scene);
    if (this.landmarks.setNight) this.landmarks.setNight(p.night);
    this.plazas?.setNight(p.night); this.signs?.setNight(p.night);
    this.veg.update(new THREE.Vector3(), true);
  }
  recompileAll() {
    const fix = (o) => { const m = o.material; if (!m) return; (Array.isArray(m) ? m : [m]).forEach(mm => { mm.needsUpdate = true; }); };
    this.scene.traverse(fix); this.r.bgScene.traverse(fix);
  }
  update(dt, camera, focus) {
    this.time += dt;
    this.sky.material.uniforms.uTime.value = this.time;
    this.sky.position.copy(camera.position); this.sky.scale.setScalar(200000);
    // sombra siguiendo al foco (jugador)
    const f = focus || camera.position;
    const snap = 2; const fx = Math.round(f.x / snap) * snap, fz = Math.round(f.z / snap) * snap;
    this.sun.target.position.set(fx, 0, fz); this.sun.position.set(fx + this.sunDir.x * 400, this.sunDir.y * 400, fz + this.sunDir.z * 400);
    this.veg.update(camera.position); this.veg.animate(camera.position);
    // asignar luces a los faroles más cercanos
    this.lightAcc -= dt;
    if (this.lightAcc <= 0 && this.lampLights.length) {
      this.lightAcc = 0.25; const on = this.preset.lampsOn; const cp = camera.position;
      const near = this.veg.nearLamps.map(l => [l, (l.x - cp.x) ** 2 + (l.z - cp.z) ** 2]).sort((a, b) => a[1] - b[1]);
      this.lampLights.forEach((L, i) => { const it = near[i]; if (!on || !it) { L.intensity = 0; return; } const l = it[0]; L.position.set(l.x + Math.sin(l.a) * 1.55, 7.0, l.z + Math.cos(l.a) * 1.55); L.intensity = this.preset.night >= 1 ? 42 : 18; });
    }
    if (this.tex.water) { this.tex.water.offset.x = this.time * 0.01; this.tex.water.offset.y = this.time * 0.006; }
    // cull de chunks lejanos
    const dd2 = (this.settings.drawDistance + 150) ** 2;
    for (const m of this.buildingChunks) { const s = m.geometry.boundingSphere; const dx = s.center.x - camera.position.x, dz = s.center.z - camera.position.z; m.visible = dx * dx + dz * dz < dd2 + s.radius * s.radius * 2; }
  }
}
