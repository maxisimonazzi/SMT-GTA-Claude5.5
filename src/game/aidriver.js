// Conductor IA sobre física completa (policía y rivales de carrera): sigue una ruta del grafo vial
// con "pure pursuit", ajusta velocidad según curvas, esquiva y se destraba marcha atrás.
import { clamp, wrapAngle } from '../core/util.js';

export class AIDriver {
  constructor(game, v, opts = {}) {
    this.game = game; this.v = v; this.pts = null; this.cum = null; this.s = 0; this.opts = opts;
    this.stuckT = 0; this.reverseT = 0; this.skill = opts.skill ?? 1; this.maxSpeed = opts.maxSpeed ?? v.spec.vmax;
    this.ignoreOneway = !!opts.ignoreOneway; this.repathT = 0;
  }
  setPath(pts) { this.pts = pts; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.s = 0; this.len = this.cum[this.cum.length - 1] || 0; }
  routeTo(x, z) {
    const r = this.game.net.route(this.v.x, this.v.z, x, z, { ignoreOneway: this.ignoreOneway });
    if (r && r.points.length > 1) { r.points.push([x, z]); this.setPath(r.points); return true; }
    this.setPath([[this.v.x, this.v.z], [x, z]]); return false;
  }
  pointAt(s) {
    const p = this.pts, c = this.cum; if (s <= 0) return p[0]; if (s >= this.len) return p[p.length - 1];
    let i = 1; while (i < c.length - 1 && c[i] < s) i++; const t = (s - c[i - 1]) / Math.max(1e-6, c[i] - c[i - 1]);
    return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t];
  }
  // proyectar el vehículo sobre la ruta (búsqueda local hacia adelante)
  progress() {
    const p = this.pts, v = this.v; let best = this.s, bd = 1e18;
    for (let i = 1; i < p.length; i++) {
      if (this.cum[i] < this.s - 30) continue; if (this.cum[i - 1] > this.s + 80) break;
      const ax = p[i - 1][0], az = p[i - 1][1], bx = p[i][0], bz = p[i][1]; const dx = bx - ax, dz = bz - az; const L2 = dx * dx + dz * dz || 1e-6;
      let t = ((v.x - ax) * dx + (v.z - az) * dz) / L2; t = clamp(t, 0, 1); const qx = ax + dx * t, qz = az + dz * t; const d = (qx - v.x) ** 2 + (qz - v.z) ** 2;
      if (d < bd) { bd = d; best = this.cum[i - 1] + Math.sqrt(L2) * t; }
    }
    this.s = Math.max(this.s, best); this.offTrack = Math.sqrt(bd);
    return this.s;
  }
  drive(dt, override = null) {
    const v = this.v, inp = v.input; if (!this.pts) { inp.throttle = 0; inp.brake = 1; return; }
    const spd = v.speed;
    this.progress();
    // marcha atrás para destrabarse
    if (this.reverseT > 0) { this.reverseT -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = -this.lastSteer || 0.6; inp.handbrake = 0; return; }
    if (spd < 1.2 && inp.throttle > 0.5) { this.stuckT += dt; if (this.stuckT > 1.6) { this.stuckT = 0; this.reverseT = 1.3; this.ignoreObsT = 2.5; } } else this.stuckT = Math.max(0, this.stuckT - dt);
    // detenido demasiado tiempo (bloqueo mutuo): retroceder y forzar el paso
    if (spd < 1.0) this.stillT = (this.stillT || 0) + dt; else this.stillT = 0;
    if (this.stillT > 3.5) { this.stillT = 0; this.reverseT = 1.0; this.ignoreObsT = 3; this.stuckCount = (this.stuckCount || 0) + 1; }
    if (this.ignoreObsT > 0) this.ignoreObsT -= dt;
    // rescate (solo rivales de carrera) si quedó trabado y el jugador no lo ve
    if (this.opts.rescue && this.stuckCount >= 3 && this.pts) {
      const P = this.game.player; if (Math.hypot(P.x - v.x, P.z - v.z) > 70) { const ns = Math.min(this.len - 5, this.s + 25); const a = this.pointAt(ns), b = this.pointAt(ns + 3); v.x = a[0]; v.z = a[1]; v.h = Math.atan2(b[0] - a[0], b[1] - a[1]); v.vx = v.vz = 0; v.w = 0; this.s = ns; this.stuckCount = 0; }
    }
    const Ld = 7 + spd * 0.55;
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    // elegir carril libre: desplazamiento lateral respecto de la ruta (0, izquierda, derecha)
    let base = override || this.pointAt(this.s + Ld);
    if (!override) {
      const b2 = this.pointAt(this.s + Ld + 2); let px = b2[0] - base[0], pz = b2[1] - base[1]; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;
      const rx = -pz, rz = px; // derecha de la ruta
      const opts = [this.laneOff || 0, 0, -3.3, 3.3]; let bestOff = 0, bestFree = -1;
      const obs = (this.ignoreObsT > 0) ? [] : this.game.nearbyVehicles(v.x + fx * 30, v.z + fz * 30, 36).filter(o => o !== v && !(this.opts.ramTarget && o === this.opts.ramTarget()) && !(v.siren && o.mode === 'rail' && o.ai && o.ai.yieldT > 0));
      for (const off of opts) {
        let free = 70;
        for (const o of obs) {
          const ox = o.x - v.x, oz = o.z - v.z; const lon = ox * fx + oz * fz; if (lon < 1 || lon > 70) continue;
          if ((o.vx * fx + o.vz * fz) > spd * 0.9 && lon > 8) continue; // va en mi sentido igual o más rápido: no molesta
          const lat = (o.x - base[0]) * rx + (o.z - base[1]) * rz; // lateral del obstáculo respecto de la ruta
          if (Math.abs(lat - off) < 1.9 + o.spec.wid / 2) free = Math.min(free, lon - (o.spec.len / 2) - v.spec.len / 2);
        }
        const tx = base[0] + rx * off, tz = base[1] + rz * off;
        if (off !== 0 && this.game.col.raycast(v.x, v.z, tx, tz, 1) < 1) continue;
        const score = free + (off === (this.laneOff || 0) ? 3 : 0) + (off === 0 ? 1 : 0);
        if (score > bestFree) { bestFree = score; bestOff = off; }
      }
      this.laneOff = bestOff; this.freeAhead = bestFree;
      base = [base[0] + rx * bestOff, base[1] + rz * bestOff];
    }
    const tgt = base;
    const dx = tgt[0] - v.x, dz = tgt[1] - v.z;
    const ang = wrapAngle(Math.atan2(dx, dz) - v.h); // >0 = objetivo a la izquierda
    let steer = clamp(-ang * 2.2, -1, 1);
    // velocidad objetivo según curvatura por delante
    let vT = this.maxSpeed * this.skill;
    if (!override) for (const look of [15, 30, 50]) {
      const a = this.pointAt(this.s + look), b = this.pointAt(this.s + look + 12);
      const h1 = Math.atan2(a[0] - v.x, a[1] - v.z), h2 = Math.atan2(b[0] - a[0], b[1] - a[1]); const turn = Math.abs(wrapAngle(h2 - h1));
      if (turn > 0.25) { const R = 12 / Math.max(0.2, turn); const vc = Math.sqrt(v.spec.grip * 9.81 * R) * 1.25; const allowed = Math.sqrt(vc * vc + 2 * 7 * Math.max(0, look - 8)); vT = Math.min(vT, allowed); }
    }
    if (Math.abs(ang) > 1.2) vT = Math.min(vT, 7);
    // si el mejor carril está bloqueado cerca, frenar
    if (!override && this.freeAhead < 70) vT = Math.min(vT, Math.sqrt(2 * 7 * Math.max(0, this.freeAhead - 6)) + 2);
    this.lastSteer = steer;
    inp.steer = steer; inp.handbrake = 0;
    if (spd < vT) { inp.throttle = clamp((vT - spd) * 0.5 + 0.3, 0, 1); inp.brake = 0; }
    else { inp.throttle = 0; inp.brake = clamp((spd - vT) * 0.35, 0, 1); }
  }
  get done() { return this.pts && this.s >= this.len - 6; }
}
