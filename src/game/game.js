// Núcleo del juego: integra jugador, vehículos, tránsito, peatones, semáforos, misiones y cámara.
import * as THREE from 'three';
import { CollisionWorld } from '../world/collision.js';
import { Vehicle, collideVehicles } from '../vehicles/vehicle.js';
import { VehicleRenderer } from '../vehicles/render.js';
import { PedRenderer } from '../peds/pedRender.js';
import { Player } from './player.js';
import { CameraRig } from './camera.js';
import { Traffic } from './traffic.js';
import { Peds } from './peds.js';
import { TrafficLights, buildBusStops } from '../world/props.js';
import { SpatialHash, clamp, pick } from '../core/util.js';
import { Particles } from '../render/particles.js';
import { records, saveRecords } from '../core/settings.js';

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // map, net, signals, world, renderer, settings, audio, ui, input
    this.scene = this.world.scene;
    this.col = new CollisionWorld(this.map);
    this.liveries = { taxi: '#f3f3f0', bus: ['#2e8b3e', '#f0f0ee', '#1f7a3a', '#c9d3cf', '#b3261e'] };
    this.addStaticColliders();
    this.vrender = new VehicleRenderer(this.scene);
    this.prender = new PedRenderer(this.scene, 340);
    this.lights = new TrafficLights(this);
    buildBusStops(this);
    this.vehicles = []; this.dyn = new SpatialHash(10); this._q = [];
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.25, this.settings.drawDistance + 250);
    this.renderer.camera = this.camera; this.renderer.resize();
    this.rig = new CameraRig(this.camera, this);
    // jugador: vereda de San Martín frente a la Plaza Independencia
    this.player = new Player(this, 18, -64.5); this.player.h = Math.PI;
    this.prender.add(this.player);
    this.traffic = new Traffic(this);
    this.peds = new Peds(this);
    this.pedSpeedMul = 1;
    this.money = records.money || 0; this.wanted = 0; this.wantedHeat = 0;
    this.fx = new Particles(this.scene, this.world.tex.smoke);
    this.time = 0; this.paused = false; this.controlsLocked = false;
    this.events = [];
    this.spawnPlayerCar();
    this.rig.yaw = Math.PI * 0.9; this.rig.update(0.016, { lookX: 0, lookY: 0 }, this.settings);
  }
  addStaticColliders() {
    const col = this.col;
    // árboles y columnas de alumbrado: se pueden derribar con un vehículo (umbral según porte, en m/s para 1300 kg)
    const BIG = new Set([0, 9, 10]); // tipa, palo borracho, ficus
    for (const t of this.map.trees) {
      if (t.inactive) continue; // árbol no dibujado (densidad de árboles): sin colisión
      const c = col.addCircle(t.x, t.z, t.type === 2 ? 0.16 : t.type === 4 ? 0.28 : 0.3 * t.s, 1); c.breakable = true; c.tree = t;
      c.breakSpeed = BIG.has(t.type) && t.s > 0.8 ? 65 / 3.6 : 45 / 3.6; c.breakLoss = BIG.has(t.type) ? 0.4 : 0.22;
    }
    for (const l of this.map.lamps) { const c = col.addCircle(l.x, l.z, 0.14, 2); c.breakable = true; c.lamp = l; c.breakSpeed = 85 / 3.6; c.breakLoss = 0.18; }
    col.onBreak = (k, v) => this.breakProp(k, v);
    for (const c of this.world.plazas?.colliders || []) { const cc = col.addCircle(c[0], c[1], c[2], 3); if (c[3] === 'farol') { cc.breakable = true; cc.plazaLamp = c[4]; cc.breakSpeed = 85 / 3.6; cc.breakLoss = 0.15; } }
    const s = this.map.statue; col.addCircle(s.x, s.z, 3.6, 3);
    if (this.map.fountain) col.addCircle(this.map.fountain.x, this.map.fountain.z, this.map.fountain.r + 0.2, 3);
  }
  breakProp(k, v) {
    const sp = Math.max(1, v.speed), dx = v.vx / sp, dz = v.vz / sp;
    if (k.tree) {
      this.world.veg.breakTree(k.tree, dx, dz); const leaf = [[0.25, 0.42, 0.14], [0.35, 0.5, 0.18], [0.9, 0.5, 0.7], [0.95, 0.8, 0.25]][k.tree.type === 1 ? 2 : k.tree.type === 6 ? 3 : Math.random() < 0.5 ? 0 : 1];
      for (let i = 0; i < 34; i++) this.fx.emit(k.x + (Math.random() - 0.5) * 3, 2 + Math.random() * 5, k.z + (Math.random() - 0.5) * 3, dx * 2.5 + (Math.random() - 0.5) * 3, Math.random() * 1.5 - 0.3, dz * 2.5 + (Math.random() - 0.5) * 3, 1.8 + Math.random(), 0.22, 0.25, 0.95, leaf[0], leaf[1], leaf[2]);
      for (let i = 0; i < 8; i++) this.fx.emit(k.x, 0.6 + Math.random(), k.z, (Math.random() - 0.5) * 4, 2 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.9, 0.16, 0.1, 1, 0.45, 0.33, 0.2);
    }
    if (k.plazaLamp) { this.world.plazas.breakLamp(k.plazaLamp); for (let i = 0; i < 10; i++) this.fx.emit(k.x, 3.5, k.z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, 0.6, 0.12, 0.2, 1, 0.9, 0.85, 0.6); }
    if (k.signalPole != null) this.lights?.breakPole(k.signalPole, dx, dz);
    if (k.lamp) { this.world.veg.breakLamp(k.lamp, dx, dz); for (let i = 0; i < 10; i++) this.fx.emit(k.x, 0.5, k.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.6, 0.12, 0.2, 1, 0.9, 0.85, 0.6); }
    this.audio?.crash(v, 5 + sp * 0.35);
    if (v.driver === 'player') this.rig.shake = Math.max(this.rig.shake || 0, k.tree && k.tree.type === 0 ? 0.35 : 0.18);
  }
  spawnPlayerCar() {
    const hit = this.net.nearestEdge(this.player.x + 6, this.player.z - 4, 40, e => e.oneway && e.width > 6);
    if (!hit) return;
    const e = hit.e; const lat = -e.width / 2 + Math.max(1.2, e.parkL / 2 + 0.1); const T = [0, 0, 0, 0];
    this.net.sample(e, 1, Math.min(e.len - 5, Math.max(5, hit.s + 6)), lat, T);
    const v = new Vehicle('sedan', T[0], T[1], Math.atan2(T[2], T[3]), '#9c1d1d'); v.keep = true;
    this.addVehicle(v); this.playerCar = v;
  }
  // ------------------------------------------------------------------ vehículos
  addVehicle(v) { if (!this.vrender.add(v)) return false; this.vehicles.push(v); v.y = this.col.groundHeight(v.x, v.z); return true; }
  removeVehicle(v) {
    const i = this.vehicles.indexOf(v); if (i >= 0) this.vehicles.splice(i, 1);
    this.vrender.remove(v); if (v.rider) { v.rider.vehicle = null; }
  }
  nearbyVehicles(x, z, r) { const out = []; for (const o of this.dyn.query(x, z, r, this._q)) if (o.spec && o !== undefined) out.push(o); return out; }
  queryDynamic(x, z, r) { return this.dyn.query(x, z, r, this._qd || (this._qd = [])); }
  spawnVehicleNear(type, x, z, color) {
    const hit = this.net.nearestEdge(x, z, 80, e => e.width > 5.5 && e.type !== 'motorway'); if (!hit) return null;
    const e = hit.e; const dir = 1; const T = [0, 0, 0, 0];
    // buscar un lugar libre sobre la calle (sin superponerse a otros vehículos)
    const lanes = Math.max(1, this.net.laneCount(e, dir)); let ok = false;
    for (let k = 0; k < 24 && !ok; k++) {
      const s = clamp(hit.s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 5, 3, e.len - 3); const lane = (lanes - 1) - (Math.floor(k / 8) % lanes);
      this.net.sample(e, dir, s, this.net.laneOffset(e, dir, lane), T);
      ok = !this.vehicles.some(o => Math.hypot(o.x - T[0], o.z - T[1]) < o.boundR + 2.8);
    }
    const v = new Vehicle(type, T[0], T[1], Math.atan2(T[2], T[3]), color || (type === 'taxi' ? this.liveries.taxi : pick(['#2b2f33', '#e9e9e6', '#8c1c1c', '#1f3f78'])));
    if (!this.addVehicle(v)) return null; return v;
  }
  resetVehicle(v) { v.flip = 0; v.pitch = v.roll = 0; v.vx = v.vz = v.w = 0; const hit = this.net.nearestEdge(v.x, v.z, 30); if (hit) { const T = [0, 0, 0, 0]; this.net.sample(hit.e, 1, hit.s, 0, T); v.x = T[0]; v.z = T[1]; if (hit.e.oneway) v.h = Math.atan2(T[2], T[3]); } this.ui?.toast('Vehículo reubicado'); }
  carjack(v, player) {
    if (v.type === 'moto' && v.rider) { const r = v.rider; this.peds.eject(r, v); r.dead = false; r.state = 'ko'; setTimeout(() => { if (r.alive) { r.state = 'flee'; r.anim.fall = 0; r.t = 6; r.fleeH = Math.random() * 6.28; r.dead = false; } }, 1500); }
    else {
      const rx = -Math.cos(v.h), rz = Math.sin(v.h); const x = v.x - rx * (v.spec.wid / 2 + 0.8), z = v.z - rz * (v.spec.wid / 2 + 0.8);
      const p = this.peds.make(x, z, v.h); if (p) { p.state = 'flee'; p.t = 6; p.fleeH = Math.atan2(x - player.x, z - player.z); }
    }
    this.peds.panic(v.x, v.z, 14);
    this.addHeat(v.type === 'police' ? 2 : 0.6, v.x, v.z);
    if (v.ai) { v.ai.carjacked = true; }
    const i = this.traffic.cars.indexOf(v); if (i >= 0) this.traffic.cars.splice(i, 1);
    const j = this.traffic.parked.indexOf(v); if (j >= 0) this.traffic.parked.splice(j, 1);
    v.keep = true;
  }
  onEnterVehicle(v) { this.ui?.onEnterVehicle(v); this.audio?.enterVehicle(v); this.missions?.onEnterVehicle(v); if (v.type === 'moto' && v.rider) { this.peds.eject(v.rider, v); } }
  onExitVehicle(v) { this.ui?.onExitVehicle(v); this.audio?.exitVehicle(v); this.missions?.onExitVehicle(v); }
  hurtPlayer(dmg, src) {
    const P = this.player; if (P.inVehicle || this.godMode) return;
    P.health -= dmg; P.vx += (src ? src.vx : 0) * 0.4; P.vz += (src ? src.vz : 0) * 0.4;
    if (P.health <= 0) this.wasted('Te atropellaron');
  }
  onPedHit(p, v, rel) {
    this.audio?.thud(p, rel);
    if (v.driver === 'player') { this.addHeat(0.9, p.x, p.z); this.missions?.onPedHit(p, v, rel); this.rig.shake = Math.min(0.25, rel * 0.012); }
  }
  addHeat(h, x, z) { this.police?.addHeat(h, x, z); }
  wasted(reason) { if (this.ended) return; this.missions?.onWasted(reason); this.ui?.bigMessage('HOSPITALIZADO', reason, '#ff5a4f'); this.respawn(); }
  respawn() {
    const P = this.player; if (P.vehicle) { P.vehicle.driver = null; P.vehicle = null; }
    // Hospital Ángel C. Padilla (OSM) — si no, la plaza
    const h = this.map.pois.find(p => /Padilla/.test(p.name) && p.kind === 'salud') || { x: 18, z: -64 };
    const hit = this.net.nearestEdge(h.x, h.z, 80); let x = h.x, z = h.z;
    if (hit) { x = hit.x; z = hit.z; const T = [0, 0, 0, 0]; this.net.sample(hit.e, 1, hit.s, hit.e.width / 2 + 1.4, T); x = T[0]; z = T[1]; }
    P.x = x; P.z = z; P.y = this.col.groundHeight(x, z); P.health = 100; P.hidden = false;
    this.money = Math.max(0, this.money - 500); this.police?.clear();
  }
  // ------------------------------------------------------------------ GPS
  setGps(g) { this.gps = g; }
  gpsTo(x, z, color = '#c77dff') { this.gps = { target: { x, z }, color, points: null, t: 0 }; this.updateGps(0, true); }
  setWaypoint(x, z) {
    if (x == null) { this.waypoint = null; if (this.gps && this.gps.waypoint) this.gps = null; this.ui?.hud.toast('Destino borrado'); return; }
    this.waypoint = { x, z }; if (!this.missions?.active) { this.gpsTo(x, z, '#c77dff'); this.gps.waypoint = true; } this.ui?.hud.toast('Destino marcado en el GPS');
  }
  updateGps(dt, force = false) {
    const g = this.gps; if (!g || !g.target) return; g.t -= dt;
    const P = this.player; const d = Math.hypot(g.target.x - P.x, g.target.z - P.z);
    if (g.waypoint && d < 15) { this.gps = null; this.waypoint = null; this.ui?.hud.toast('Llegaste a destino'); return; }
    if (force || g.t <= 0) { g.t = 1.2; const r = this.net.route(P.x, P.z, g.target.x, g.target.z); g.points = r ? [[P.x, P.z], ...r.points, [g.target.x, g.target.z]] : [[P.x, P.z], [g.target.x, g.target.z]]; }
  }
  busted() {
    if (this.bustedLock) return; this.bustedLock = true;
    this.missions?.onBusted(); this.ui?.hud.bigMessage('DETENIDO', 'La policía te llevó a la comisaría · -$1.000', '#4aa3ff');
    const P = this.player; if (P.vehicle) { const v = P.vehicle; P.vehicle = null; v.driver = null; P.hidden = false; }
    this.money = Math.max(0, this.money - 1000); this.police?.clear();
    const c = this.map.pois.find(p => p.kind === 'emergencia') || { x: 18, z: -64 }; const hit = this.net.nearestEdge(c.x, c.z, 80);
    if (hit) { const T = [0, 0, 0, 0]; this.net.sample(hit.e, 1, hit.s, hit.e.width / 2 + 1.4, T); P.x = T[0]; P.z = T[1]; P.y = this.col.groundHeight(P.x, P.z); }
    setTimeout(() => { this.bustedLock = false; }, 2000);
  }
  // ------------------------------------------------------------------ ciclo
  update(dt, input) {
    this.time += dt;
    const P = this.player;
    if (input.camera) this.rig.cycle();
    this.signals.update(dt);
    P.update(dt, input, this.rig);
    this.traffic.update(dt);
    this.police?.update(dt);
    // física de vehículos (substeps)
    const sub = dt > 1 / 50 ? 3 : 2; const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (const v of this.vehicles) if (v.mode === 'physics') v.step(h, this.col);
      // colisiones entre vehículos (al menos uno dinámico)
      this.dyn.clear(); for (const v of this.vehicles) this.dyn.insert(v, v.x, v.z);
      for (const v of this.vehicles) {
        if (v.mode !== 'physics') continue;
        for (const o of this.dyn.query(v.x, v.z, v.boundR + 7, this._q)) {
          if (o === v || !o.spec) continue; if (o.mode === 'physics' && o.id < v.id) continue;
          const j = collideVehicles(v, o);
          if (j > 0) { const imp = j / Math.min(v.mass, o.mass); if (imp > 1.5) this.audio?.crash(v, imp); if ((v.driver === 'player' || o.driver === 'player') && imp > 2) { this.rig.shake = Math.min(0.35, imp * 0.03); this.missions?.onCrash(v, o, imp); const pol = o.type === 'police' ? o : v.type === 'police' ? v : null; const me = o.driver === 'player' ? o : v; if (pol && me.speed > pol.speed + 1) this.addHeat(1.0, v.x, v.z); } }
        }
      }
    }
    // atropellos
    for (const v of this.vehicles) if (v.speed > 0.8) this.peds.collideVehicle(v);
    for (const v of this.vehicles) v.updateVisual(dt, this.col);
    // índice dinámico final (autos + peatones + jugador) para IA
    this.dyn.clear(); for (const v of this.vehicles) this.dyn.insert(v, v.x, v.z);
    for (const p of this.peds.list) if (p.state !== 'ride' && p.state !== 'ko') this.dyn.insert(p, p.x, p.z);
    if (!P.inVehicle) this.dyn.insert(P, P.x, P.z);
    this.peds.update(dt);
    this.missions?.update(dt);
    this.updateGps(dt);
    // caída de la moto con golpes fuertes
    if (P.vehicle && P.vehicle.spec.bike && P.vehicle.impact > 6.5) P.fallOff();
    // limpieza de vehículos huérfanos lejanos
    this.sweepT = (this.sweepT || 0) - dt;
    if (this.sweepT <= 0) { this.sweepT = 1; for (const v of this.vehicles.slice()) { if (v.driver === 'player' || v.keep || v.isPolice || v.racer && this.missions?.active) continue; if (this.traffic.cars.includes(v) || this.traffic.parked.includes(v)) continue; if (Math.hypot(v.x - P.x, v.z - P.z) > 420) this.removeVehicle(v); } }
    this.rig.update(dt, input, this.settings);
    this.lights.update(dt);
    this.world.update(dt, this.camera, new THREE.Vector3(P.x, 0, P.z));
    // faros del jugador (de noche o al atardecer)
    const hl = this.world.headlight; const pv = P.vehicle;
    if (pv && this.world.night > 0.3 && !pv.dead) { const fx = Math.sin(pv.h), fz = Math.cos(pv.h); hl.position.set(pv.x + fx * pv.spec.len * 0.45, pv.y + 0.8, pv.z + fz * pv.spec.len * 0.45); hl.target.position.set(pv.x + fx * 24, 0, pv.z + fz * 24); hl.intensity = this.world.night >= 1 ? 420 : 160; }
    else hl.intensity = 0;
    this.vrender.night = this.world.night; this.vrender.setEnv(this.world.envMap); this.vrender.update(dt, this.camera.position);
    this.prender.update();
    this.emitEffects(dt);
    this.fx.update(dt, this.camera, this.renderer.renderer);
    this.audio?.update(dt, this);
    // guardar dinero periódicamente
    this.saveT = (this.saveT || 0) - dt; if (this.saveT <= 0) { this.saveT = 5; if (records.money !== Math.round(this.money)) { records.money = Math.round(this.money); saveRecords(); } }
  }
  emitEffects(dt) {
    const cp = this.camera.position;
    for (const v of this.vehicles) {
      if (Math.abs(v.x - cp.x) > 150 || Math.abs(v.z - cp.z) > 150) continue;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      if (v.dead || v.health < 350) {
        const rate = v.dead ? 26 : (1 - v.health / 350) * 14; let n = rate * dt; while (n > 0) { if (Math.random() < n) {
          const x = v.x + fx * v.spec.len * 0.35, z = v.z + fz * v.spec.len * 0.35, y = v.y + v.spec.hgt * 0.7;
          const g = v.dead ? 0.12 : 0.55; this.fx.emit(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 1.4 + Math.random(), (Math.random() - 0.5) * 0.6, 2.4, 0.7, 1.6, v.dead ? 0.75 : 0.45, g, g, g);
          if (v.dead && Math.random() < 0.6) this.fx.emit(x, y - 0.2, z, 0, 1.8, 0, 0.5, 0.8, 0.6, 0.9, 1.0, 0.45 + Math.random() * 0.2, 0.1);
        } n -= 1; }
      }
      // humo de neumáticos al derrapar
      if (v.slip > 0.3 && v.speed > 6 && !v.spec.bike) {
        const rx = -fz, rz = fx; for (const sd of [-1, 1]) if (Math.random() < dt * 30) this.fx.emit(v.x - fx * v.spec.wb * 0.5 + rx * sd * v.spec.wid * 0.45, v.y + 0.3, v.z - fz * v.spec.wb * 0.5 + rz * sd * v.spec.wid * 0.45, (Math.random() - 0.5), 0.5, (Math.random() - 0.5), 1.2, 0.6, 1.4, 0.35, 0.85, 0.85, 0.85);
      }
    }
  }
}
