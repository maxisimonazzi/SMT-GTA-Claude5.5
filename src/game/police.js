// Nivel de búsqueda (estrellas) y persecución policial con camionetas Hilux (librea 2024 de la
// Policía de Tucumán). Si te detenés rodeado de patrulleros, te arrestan.
import { Vehicle } from '../vehicles/vehicle.js';
import { AIDriver } from './aidriver.js';
import { clamp, randRange } from '../core/util.js';

export class Police {
  constructor(game) { this.game = game; this.heat = 0; this.level = 0; this.cars = []; this.searching = false; this.lostT = 0; this.bustT = 0; this.lastSeen = null; this.enabled = true; }
  addHeat(h, x, z) {
    if (!this.enabled) return;
    const before = this.level; this.heat = Math.min(5.99, this.heat + h); this.level = Math.floor(this.heat); this.lastSeen = { x, z }; this.lostT = 0;
    if (this.level > before) { this.game.ui?.toast(this.level === 1 ? '¡La policía te está buscando!' : `Nivel de búsqueda: ${'★'.repeat(this.level)}`); }
  }
  clear() { this.heat = 0; this.level = 0; this.searching = false; for (const c of this.cars) { c.siren = false; c.policeDismiss = true; } }
  blips() { return this.cars.filter(c => !c.remove).map(c => ({ x: c.x, z: c.z, color: Math.floor(this.game.time * 4) % 2 ? '#4aa3ff' : '#ff4a4a', r: 5 })); }
  update(dt) {
    const G = this.game, P = G.player;
    // despawn / retirada
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]; const d = Math.hypot(c.x - P.x, c.z - P.z);
      if ((c.policeDismiss && d > 120) || d > 520 || c.dead && d > 80) { if (c.driver !== 'player') G.removeVehicle(c); this.cars.splice(i, 1); }
    }
    if (this.level <= 0) { for (const c of this.cars) { c.siren = false; c.ai?.drive(dt); } return; }
    // ¿te ven? (línea de visión desde algún patrullero cercano)
    let seen = false;
    for (const c of this.cars) { if (c.dead || c.policeDismiss) continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < 70 && G.col.raycast(c.x, c.z, P.x, P.z, 2) >= 1) { seen = true; break; } }
    if (seen) { this.lostT = 0; this.searching = false; this.lastSeen = { x: P.x, z: P.z }; }
    else { this.lostT += dt; this.searching = this.lostT > 2; if (this.lostT > 10 + this.level * 6) { this.game.ui?.toast('Perdiste a la policía'); this.clear(); return; } }
    // cantidad de patrulleros según nivel
    const want = Math.min(6, this.level + (this.level >= 3 ? 1 : 0));
    const active = this.cars.filter(c => !c.policeDismiss && !c.dead).length;
    this.spawnT = (this.spawnT || 0) - dt;
    if (active < want && this.spawnT <= 0) { this.spawnT = 3.5; this.spawn(); }
    // conducción
    for (const c of this.cars) {
      if (c.dead || c.driver === 'player') continue;
      if (c.policeDismiss) { c.siren = false; c.ai.drive(dt); continue; }
      c.siren = true; c.lights = true;
      const tx = seen ? P.x : this.lastSeen.x, tz = seen ? P.z : this.lastSeen.z;
      const d = Math.hypot(c.x - tx, c.z - tz);
      c.ai.repathT -= dt;
      if (d < 45 && G.col.raycast(c.x, c.z, tx, tz, 2) >= 1) c.ai.drive(dt, [tx, tz]);
      else { if (c.ai.repathT <= 0 || c.ai.done) { c.ai.repathT = 1.5; c.ai.routeTo(tx, tz); } c.ai.drive(dt); }
      c.ai.maxSpeed = c.spec.vmax * (0.8 + this.level * 0.05);
    }
    // arresto: jugador detenido y patrullero pegado
    const near = this.cars.some(c => !c.dead && !c.policeDismiss && Math.hypot(c.x - P.x, c.z - P.z) < 7);
    const pSpeed = P.vehicle ? P.vehicle.speed : P.speed;
    if (near && pSpeed < 1.5) { this.bustT += dt; if (this.bustT > 2.6) { this.bustT = 0; G.busted(); } } else this.bustT = Math.max(0, this.bustT - dt * 2);
  }
  spawn() {
    const G = this.game, P = G.player;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2, r = randRange(70, 130);
      const hit = G.net.nearestEdge(P.x + Math.cos(a) * r, P.z + Math.sin(a) * r, 40, e => e.width > 6 && e.type !== 'motorway');
      if (!hit) continue; const e = hit.e; const T = [0, 0, 0, 0];
      const dir = e.oneway ? 1 : (Math.random() < 0.5 ? 1 : -1);
      G.net.sample(e, dir, clamp(dir > 0 ? hit.s : e.len - hit.s, 3, e.len - 3), G.net.laneOffset(e, dir, 0), T);
      if (G.vehicles.some(v => Math.hypot(v.x - T[0], v.z - T[1]) < 8)) continue;
      const c = new Vehicle('police', T[0], T[1], Math.atan2(T[2], T[3]), '#f4f4f2');
      c.driver = 'ai'; c.mode = 'physics'; c.keep = true; c.isPolice = true; c.damageMul = 0.45;
      if (!G.addVehicle(c)) return;
      c.ai = new AIDriver(G, c, { ignoreOneway: true, skill: 1.0, ramTarget: () => (G.player.vehicle || null) });
      c.ai.routeTo(P.x, P.z);
      this.cars.push(c); return;
    }
  }
}
