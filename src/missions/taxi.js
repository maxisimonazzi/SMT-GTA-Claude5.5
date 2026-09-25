// Misión 1 — Taxi tucumano: levantar pasajeros en lugares reales y llevarlos a destino con el
// tránsito de la ciudad (sentidos de circulación reales). Tiempo límite calculado por la ruta.
import { Marker } from './marker.js';
import { realPlaces, curbPoint } from './places.js';
import { formatMoney, formatTime, pick, randRange } from '../core/util.js';

const LINES_PICK = [
  '¡Buenas! ¿Me llevás a {d}?', 'A {d}, por favor, que estoy jugado de tiempo.', 'Chango, llevame a {d} que me están esperando.',
  '¿Me alcanzás hasta {d}? Tranqui, sin chocar.', 'Hola, a {d}. ¿Llegamos en un ratito?', 'A {d}, dale nomás.',
];
const LINES_OK = ['¡Joya, llegamos a tiempo!', 'Gracias, chango. Te dejo algo de propina.', '¡Excelente viaje!', 'Buenísimo, ¡hasta luego!'];
const LINES_LATE = ['Uf... llegué tarde. Te pago igual.', 'Bastante lento, eh.', 'Ya fue, llegué tarde.'];
const LINES_ROUGH = ['¡Casi me matás, loco!', 'Manejá con más cuidado...', '¡Qué manera de chocar!'];

export class TaxiMission {
  static id = 'taxi'; static title = 'Taxi tucumano'; static short = 'Taxi'; static place = 'Plaza Independencia · frente a la Catedral'; static color = '#ffc94a';
  static desc = 'Manejá un taxi blanco con la franja a cuadros amarilla y negra, como los de Tucumán. Levantá pasajeros en lugares reales del centro y llevalos a destino.';
  static rules = 'Son 5 viajes. Parate junto al pasajero para que suba. El tiempo de cada viaje sale de la ruta real respetando las manos de las calles; cuenta el tránsito. Si llegás tarde cobrás menos; si un pasajero se baja enojado dos veces, perdés.';
  static better(a, b) { return a > b; }
  static startPoint(game) { const c = game.map.buildings.find(b => b.lm === 'catedral'); if (!c) return { x: 20, z: 75 }; const r = c.rings[0]; const cx = r.reduce((a, q) => a + q[0], 0) / r.length, cz = r.reduce((a, q) => a + q[1], 0) / r.length; const p = curbPoint(game, cx, cz - 40, 1.6); return { x: p.x, z: p.z }; }
  constructor(game, mgr) { this.game = game; this.mgr = mgr; this.places = realPlaces(game); this.fares = 0; this.total = 0; this.lost = 0; this.state = 'idle'; this.markers = []; this.passenger = null; this.N = 5; }
  setup() {
    const G = this.game, P = G.player;
    if (!(P.vehicle && P.vehicle.type === 'taxi')) {
      if (P.vehicle) P.exitVehicle();
      const v = G.spawnVehicleNear('taxi', P.x, P.z, G.liveries.taxi); if (v) { v.keep = true; P.x = v.x; P.z = v.z; P.enterVehicle(v); this.taxi = v; }
    } else this.taxi = P.vehicle;
    if (this.taxi) this.taxi.keep = true;
    G.traffic.density = 1.3; // hora pico en el centro
    G.ui.hud.showHelp('Taxi: seguí la ruta violeta del minimapa hasta el pasajero y <b>frená a su lado</b>.', 7000);
  }
  begin() { this.nextFare(); }
  nextFare() {
    const G = this.game, P = G.player;
    if (this.fares >= this.N) { const ok = this.lost < 2; this.mgr.finish(ok, `${this.fares - this.lost} de ${this.N} viajes cobrados`, this.total, this.total); return; }
    // lugar de subida a 250–1000 m, destino a 500–1900 m de la subida
    const from = this.places.filter(p => { const d = Math.hypot(p.x - P.x, p.z - P.z); return d > 200 && d < 1000; });
    const A = pick(from.length ? from : this.places);
    const to = this.places.filter(p => p !== A && Math.hypot(p.x - A.x, p.z - A.z) > 500 && Math.hypot(p.x - A.x, p.z - A.z) < 1900);
    const B = pick(to.length ? to : this.places.filter(p => p !== A));
    this.A = A; this.B = B; this.pick = curbPoint(G, A.x, A.z, 1.1); this.drop = curbPoint(G, B.x, B.z, 1.1);
    // pasajero
    const p = G.peds.make(this.pick.x, this.pick.z, 0); if (p) { p.state = 'idle'; p.t = 1e9; p.keep = true; p.noDodge = true; p.anim.wave = 1; this.passenger = p; p.h = Math.atan2(this.pick.rx - p.x, this.pick.rz - p.z); }
    this.clearMarkers(); this.markers.push(new Marker(G.scene, this.pick.x, this.pick.z, { color: '#4ad0ff', radius: 2.4 }));
    this.state = 'toPickup'; G.gpsTo(this.pick.x, this.pick.z, '#4ad0ff');
    G.ui.hud.toast(`Pasajero ${this.fares + 1}/${this.N}: esperando en ${A.name}`);
  }
  update(dt) {
    const G = this.game, P = G.player, v = P.vehicle;
    for (const m of this.markers) m.update(dt);
    if (this.taxi && this.taxi.dead) { this.mgr.finish(false, 'Destruiste el taxi'); return; }
    // fuera del taxi
    if (!v || v !== this.taxi) { this.outT = (this.outT || 0) + dt; if (this.outT > 25) { this.mgr.finish(false, 'Abandonaste el taxi'); return; } this.hud(`Volvé al taxi (${Math.ceil(25 - this.outT)} s)`); return; } else this.outT = 0;
    if (this.state === 'toPickup') {
      if (this.passenger && this.passenger.state === 'ko') { this.lost++; this.fares++; G.ui.hud.showHelp('¡Atropellaste al pasajero! Viaje perdido.', 4000); this.passenger.keep = false; this.passenger.anim.wave = 0; this.passenger = null; this.nextFare(); return; }
      const d = Math.hypot(this.pick.x - v.x, this.pick.z - v.z);
      this.hud(`Buscá al pasajero en <b>${this.A.name}</b>`, `<span>Distancia <b>${Math.round(d)} m</b></span>`);
      if (d < 9 && v.speed < 1.6) { this.state = 'boarding'; this.t = 0; if (this.passenger) this.passenger.anim.wave = 0; }
    } else if (this.state === 'boarding') {
      this.t += dt; const p = this.passenger; v.input.handbrake = 1;
      if (p) { const dx = v.x - p.x, dz = v.z - p.z; const d = Math.hypot(dx, dz); if (d > 1.2) { p.x += dx / d * 2.4 * dt; p.z += dz / d * 2.4 * dt; p.h = Math.atan2(dx, dz); p.speed = 2.4; } }
      this.hud('Subiendo el pasajero…');
      if (this.t > 1.6 || v.speed > 3) {
        if (p) { p.hidden = true; }
        const r = G.net.route(v.x, v.z, this.drop.x, this.drop.z); const L = r ? r.length : Math.hypot(this.drop.x - v.x, this.drop.z - v.z) * 1.4;
        this.routeLen = L; this.timeLimit = Math.round(L / 8.2 + 22); this.timer = this.timeLimit; this.damage0 = v.health; this.hits = 0;
        this.clearMarkers(); this.markers.push(new Marker(G.scene, this.drop.x, this.drop.z, { color: '#ffc94a', radius: 2.6 }));
        G.gpsTo(this.drop.x, this.drop.z, '#ffc94a'); this.state = 'toDest';
        const line = this.B.name === 'Terminal de Ómnibus' ? 'A la Terminal, que se me va el colectivo a Tafí del Valle.' : pick(LINES_PICK).replace('{d}', this.B.name);
        G.ui.hud.showHelp(`<b>Pasajero:</b> «${line}»`, 5000);
      }
    } else if (this.state === 'toDest') {
      this.timer -= dt; const d = Math.hypot(this.drop.x - v.x, this.drop.z - v.z);
      const t = Math.max(0, this.timer);
      this.hud(`Llevá al pasajero a <b>${this.B.name}</b>`, `<span>Tiempo <b class="${t < 10 ? 'warn' : ''}">${formatTime(t)}</b></span><span>Distancia <b>${Math.round(d)} m</b></span><span>Ganado <b>${formatMoney(this.total)}</b></span>`);
      if (this.timer < -12) { // se baja enojado
        this.lost++; this.fares++; G.ui.hud.showHelp('<b>Pasajero:</b> «¡Me bajo acá! Así no llego más.»', 4000); this.dropPassenger(false); this.nextFare(); return;
      }
      if (d < 10 && v.speed < 1.6) {
        const late = this.timer < 0; const dmg = Math.max(0, this.damage0 - v.health);
        let fare = 600 + this.routeLen * 1.1; if (late) fare *= 0.6; const tip = !late ? Math.round(Math.max(0, this.timer) * 12) : 0; fare = Math.round(fare + tip - Math.min(fare * 0.5, dmg * 0.8 + this.hits * 150));
        this.total += Math.max(100, fare); this.fares++; G.audio.coin();
        const line = dmg > 150 || this.hits > 0 ? pick(LINES_ROUGH) : late ? pick(LINES_LATE) : pick(LINES_OK);
        G.ui.hud.showHelp(`<b>Pasajero:</b> «${line}»<br>Cobraste <b>${formatMoney(Math.max(100, fare))}</b>${tip ? ` (propina ${formatMoney(tip)})` : ''}`, 4500);
        this.dropPassenger(true); this.nextFare();
      }
    }
  }
  dropPassenger() {
    const p = this.passenger; if (!p) return; const G = this.game; const v = G.player.vehicle;
    if (v) { const rx = -Math.cos(v.h), rz = Math.sin(v.h); p.x = v.x + rx * 1.6; p.z = v.z + rz * 1.6; }
    p.hidden = false; p.keep = false; p.anim.wave = 0; p.state = 'flee'; p.t = 4; p.fleeH = Math.random() * 6.28; this.passenger = null;
  }
  onPedHit(p, v) { if (v === this.taxi) this.hits++; }
  hud(obj, info = '') { this.game.ui.hud.setMission(`<div class="mt">Taxi tucumano · viaje ${Math.min(this.fares + 1, this.N)}/${this.N}</div><div class="mo">${obj}</div>${info ? `<div class="mi">${info}</div>` : ''}`); }
  blips() {
    const out = [];
    if (this.state === 'toPickup' || this.state === 'boarding') out.push({ x: this.pick.x, z: this.pick.z, color: '#4ad0ff', label: 'Pasajero' });
    if (this.state === 'toDest') out.push({ x: this.drop.x, z: this.drop.z, color: '#ffc94a', label: this.B.name });
    if (this.taxi && this.game.player.vehicle !== this.taxi) out.push({ x: this.taxi.x, z: this.taxi.z, color: '#fff', label: 'Taxi' });
    return out;
  }
  clearMarkers() { for (const m of this.markers) m.dispose(); this.markers = []; }
  cleanup() { this.clearMarkers(); if (this.passenger) { this.passenger.anim.wave = 0; this.passenger.hidden = false; this.passenger.keep = false; this.passenger.state = 'walk'; this.passenger = null; } if (this.taxi) this.taxi.keep = false; void randRange; }
}
