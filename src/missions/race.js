// Misión 4 — Picada por las avenidas: carrera contra 3 rivales desde Plaza Urquiza por Av. Sarmiento,
// Av. Avellaneda y Av. Sáenz Peña (dos de las "cuatro avenidas" que rodean el casco histórico) hasta Av. Roca.
import { Marker } from './marker.js';
import { Vehicle } from '../vehicles/vehicle.js';
import { AIDriver } from '../game/aidriver.js';
import { formatTime } from '../core/util.js';

function carriageway(game, name, pred) {
  const pts = [];
  for (const e of game.net.edges) { if (e.name !== name || !e.oneway) continue; const a = e.pts[0], b = e.pts[e.pts.length - 1]; if (!pred(b[0] - a[0], b[1] - a[1])) continue; for (const p of e.pts) pts.push(p); }
  return pts;
}

export class RaceMission {
  static id = 'picada'; static title = 'Picada por las avenidas'; static short = 'Picada'; static place = 'Av. Sarmiento, frente a Plaza Urquiza'; static color = '#4ad0ff';
  static desc = 'Carrera callejera contra tres rivales por dos de las cuatro avenidas que rodean el casco histórico: Sarmiento, Avellaneda y Sáenz Peña, hasta la Av. Roca.';
  static rules = 'Pasá por todos los puntos de control en orden. El tránsito sigue circulando: cuidado en los cruces. Hay que llegar primero.';
  static better(a, b) { return a < b; } // mejor tiempo
  static startPoint(game) { const r = RaceMission.route(game); return r ? { x: r.cps[0][0], z: r.cps[0][1] } : null; }
  static route(game) {
    const sar = carriageway(game, 'Avenida Sarmiento', (dx) => dx > 0);
    const ave = carriageway(game, 'Avenida Avellaneda', (dx, dz) => dz > 0);
    const sae = carriageway(game, 'Avenida Sáenz Peña', (dx, dz) => dz > 0);
    if (!sar.length || !ave.length || !sae.length) return null;
    const urq = game.map.pois.find(p => p.name === 'Plaza Urquiza') || { x: 119, z: -1241 };
    const near = (pts, x, z) => pts.reduce((b, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? p : b), pts[0]);
    const byZ = (pts) => pts.slice().sort((a, b) => a[1] - b[1]);
    const s0 = near(sar, urq.x, urq.z);
    const sarE = sar.reduce((b, p) => (p[0] > b[0] ? p : b), sar[0]);
    const aveS = byZ(ave), saeS = byZ(sae);
    const c1 = near(sar, sarE[0] - 60, sarE[1]);
    const cps = [s0, near(sar, (s0[0] + c1[0]) / 2, (s0[1] + c1[1]) / 2), c1, aveS[Math.floor(aveS.length * 0.35)], aveS[Math.floor(aveS.length * 0.8)], saeS[Math.floor(saeS.length * 0.4)], saeS[saeS.length - 2]];
    return { cps };
  }
  constructor(game, mgr) { this.game = game; this.mgr = mgr; this.cp = 1; this.t = 0; this.running = false; this.markers = []; this.rivals = []; }
  setup() {
    const G = this.game, P = G.player; const R = RaceMission.route(G); if (!R) { this.mgr.finish(false, 'Ruta no disponible'); return; }
    this.cps = R.cps;
    // ruta completa (respetando manos)
    const pts = [];
    for (let i = 0; i < this.cps.length - 1; i++) { const r = G.net.route(this.cps[i][0], this.cps[i][1], this.cps[i + 1][0], this.cps[i + 1][1]); if (r) for (const p of r.points) { const q = pts[pts.length - 1]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5) pts.push(p); } }
    this.path = pts; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.cum[this.cum.length - 1];
    // grilla de largada sobre la ruta
    const dir = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); const fx = Math.sin(dir), fz = Math.cos(dir), rx = -fz, rz = fx;
    if (P.vehicle) P.exitVehicle();
    const slots = [[0, -2.6], [0, 2.6], [-8, -2.6], [-8, 2.6]];
    // despejar tránsito en la largada
    for (const v of G.traffic.cars) if (Math.hypot(v.x - pts[0][0], v.z - pts[0][1]) < 45) v.remove = true;
    const types = [['sedan', '#b3261e'], ['hatch', '#1f3f78'], ['sedan', '#e9e9e6'], ['suv', '#2c2f33']];
    slots.forEach(([lon, lat], i) => {
      const x = pts[0][0] + fx * (lon + 6) + rx * lat * 0.9, z = pts[0][1] + fz * (lon + 6) + rz * lat * 0.9;
      const v = new Vehicle(types[i][0], x, z, dir, types[i][1]); v.keep = true; if (!G.addVehicle(v)) return;
      if (i === 0) { P.x = x; P.z = z; P.enterVehicle(v); this.car = v; v.spec = { ...v.spec, engine: v.spec.engine * 1.12, vmax: v.spec.vmax * 1.08 }; }
      else { v.driver = 'ai'; v.ai = new AIDriver(G, v, { skill: [0, 0.93, 0.97, 1.0][i], maxSpeed: 35, rescue: true }); v.ai.setPath(pts); v.racer = true; v.damageMul = 0.2; this.rivals.push(v); }
    });
    this.placeMarkers(); G.traffic.density = 0.6;
    G.ui.hud.showHelp('Seguí los <b>puntos de control celestes</b>. Freno de mano (Espacio) para doblar cerrado.', 6000);
  }
  begin() { this.running = true; this.t = 0; }
  placeMarkers() {
    for (const m of this.markers) m.dispose(); this.markers = [];
    const G = this.game; const c = this.cps[this.cp]; if (!c) return;
    this.markers.push(new Marker(G.scene, c[0], c[1], { color: this.cp === this.cps.length - 1 ? '#ffc94a' : '#4ad0ff', radius: 6, height: 4 }));
    G.gpsTo(c[0], c[1], '#4ad0ff');
  }
  progressOf(x, z, hint) {
    const p = this.path; let best = hint || 0, bd = 1e18;
    for (let i = 1; i < p.length; i++) { const ax = p[i - 1][0], az = p[i - 1][1], bx = p[i][0], bz = p[i][1]; const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz || 1e-6; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = Math.max(0, Math.min(1, t)); const d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < bd) { bd = d; best = this.cum[i - 1] + Math.sqrt(L2) * t; } }
    return best;
  }
  update(dt) {
    const G = this.game, P = G.player;
    for (const m of this.markers) m.update(dt);
    // rivales (quietos hasta la largada)
    for (const r of this.rivals) { if (r.dead) continue; if (!this.running) { r.input.throttle = 0; r.input.brake = 1; continue; } r.ai.drive(dt); if (r.ai.done && !r.finished) { r.finished = this.t; } }
    if (!this.running) { this.hud(); return; }
    this.t += dt;
    const v = P.vehicle;
    if (this.car && this.car.dead) { this.end(false, 'Tu auto quedó destruido'); return; }
    if (v !== this.car) { this.outT = (this.outT || 0) + dt; if (this.outT > 15) { this.end(false, 'Abandonaste la carrera'); return; } } else this.outT = 0;
    const c = this.cps[this.cp];
    if (c && Math.hypot(P.x - c[0], P.z - c[1]) < 13) {
      G.audio.checkpoint(); this.cp++;
      if (this.cp >= this.cps.length) { const pos = 1 + this.rivals.filter(r => r.finished && r.finished < this.t).length; this.end(pos === 1, pos === 1 ? `¡Ganaste la picada en ${formatTime(this.t)}!` : `Llegaste ${pos}º`, pos); return; }
      this.placeMarkers();
    }
    this.hud();
  }
  position() {
    const me = this.progressOf(this.game.player.x, this.game.player.z);
    let pos = 1; for (const r of this.rivals) { if (r.finished) { pos++; continue; } if ((r.ai ? r.ai.s : 0) > me) pos++; }
    return pos;
  }
  end(ok, reason, pos) {
    this.running = false;
    const reward = pos === 1 ? 7000 : 0;
    this.mgr.finish(ok, reason, reward, ok ? Math.round(this.t * 10) / 10 : null);
  }
  hud() {
    const pos = this.running ? this.position() : 1;
    this.game.ui.hud.setMission(`<div class="mt">Picada por las avenidas</div><div class="mo">${this.running ? 'Pasá por los puntos de control' : 'Preparate…'}</div><div class="mi"><span>Posición <b>${pos}º/4</b></span><span>Control <b>${Math.min(this.cp, this.cps.length - 1)}/${this.cps.length - 1}</b></span><span>Tiempo <b>${formatTime(this.t)}</b></span></div>`);
  }
  blips() {
    const out = []; const c = this.cps[this.cp]; if (c) out.push({ x: c[0], z: c[1], color: '#4ad0ff', label: 'Control' });
    const n = this.cps[this.cp + 1]; if (n) out.push({ x: n[0], z: n[1], color: '#2a7fa8' });
    for (const r of this.rivals) out.push({ x: r.x, z: r.z, color: '#ff8c3a', r: 4 });
    return out;
  }
  cleanup() {
    for (const m of this.markers) m.dispose(); this.markers = [];
    for (const r of this.rivals) { r.keep = false; r.driver = null; r.input.throttle = 0; r.input.brake = 1; r.remove = true; if (Math.hypot(r.x - this.game.player.x, r.z - this.game.player.z) > 60) this.game.removeVehicle(r); }
    if (this.car) this.car.keep = false;
  }
}
