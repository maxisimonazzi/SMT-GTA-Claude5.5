// Misión 2 — Día de furia: sumar puntos atropellando peatones en el microcentro antes de que
// termine el tiempo. Combos por atropellos seguidos; la policía se suma a la persecución.
import { formatTime, pick } from '../core/util.js';

export class CarnageMission {
  static id = 'furia'; static title = 'Día de furia'; static short = 'Furia'; static place = 'Peatonal Muñecas y alrededores'; static color = '#ff4f8b';
  static desc = 'Una camioneta, dos minutos y el microcentro lleno de gente. Sumá puntos atropellando peatones: los combos multiplican y la velocidad suma bonus.';
  static rules = 'Bronce 1.500 pts · Plata 3.000 · Oro 5.000. Cada atropello sube el nivel de búsqueda: si la policía te detiene, se termina la misión.';
  static better(a, b) { return a > b; }
  static startPoint(game) {
    const r = game.map.roads.find(r => r.name === 'Muñecas' && r.type === 'pedestrian'); if (!r) return { x: -60, z: -150 };
    const p = r.pts[Math.floor(r.pts.length / 2)]; return { x: p[0], z: p[1] };
  }
  constructor(game, mgr) { this.game = game; this.mgr = mgr; this.score = 0; this.hits = 0; this.combo = 0; this.comboT = 0; this.time = 120; this.running = false; this.best = 0; }
  setup() {
    const G = this.game, P = G.player;
    if (P.vehicle) P.exitVehicle();
    const v = G.spawnVehicleNear('pickup', P.x, P.z, '#8c1c1c'); if (v) { v.keep = true; P.x = v.x; P.z = v.z; P.enterVehicle(v); this.car = v; }
    G.peds.density = 2.2; G.pedDodge = 0.7; G.traffic.density = 0.8;
    G.ui.hud.showHelp('Recorré el microcentro: las <b>peatonales Muñecas y Mendoza</b> y la <b>Plaza Independencia</b> tienen más gente.', 7000);
  }
  begin() { this.running = true; }
  onPedHit(p, v, rel) {
    if (!this.running) return;
    this.hits++; this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 3.2;
    const speedBonus = Math.round(Math.min(150, rel * 6));
    const pts = (100 + speedBonus) * Math.min(this.combo, 6);
    this.score += pts; this.game.audio.coin();
    this.game.ui.hud.toast(`+${pts}${this.combo > 1 ? ` · combo x${Math.min(this.combo, 6)}` : ''}`, 1400);
    void pick;
  }
  update(dt) {
    const G = this.game;
    if (!this.running) { this.hud(); return; }
    this.time -= dt; this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if (this.car && this.car.dead) { this.end('La camioneta quedó destruida'); return; }
    if (this.time <= 0) { this.end('¡Tiempo!'); return; }
    this.hud();
    void G;
  }
  medal() { return this.score >= 5000 ? 'ORO' : this.score >= 3000 ? 'PLATA' : this.score >= 1500 ? 'BRONCE' : null; }
  end(reason) {
    this.running = false; const m = this.medal();
    if (m) this.mgr.finish(true, `${reason} ${this.score} puntos · medalla de ${m.toLowerCase()}`, Math.round(this.score * 0.8), this.score);
    else this.mgr.finish(false, `${reason} Hiciste ${this.score} puntos (mínimo 1.500)`);
  }
  hud() {
    const t = Math.max(0, this.time); const m = this.medal();
    this.game.ui.hud.setMission(`<div class="mt">Día de furia</div><div class="mo">Atropellá peatones para sumar puntos</div><div class="mi"><span>Tiempo <b class="${t < 15 ? 'warn' : ''}">${formatTime(t)}</b></span><span>Puntos <b>${this.score}</b></span><span>Combo <b>x${Math.max(1, Math.min(this.combo, 6))}</b></span><span>${m ? 'Medalla <b>' + m + '</b>' : 'Meta <b>1500</b>'}</span></div>`);
  }
  blips() { return []; }
  cleanup() { if (this.car) this.car.keep = false; this.game.peds.density = 1; this.game.pedDodge = 1; }
}
