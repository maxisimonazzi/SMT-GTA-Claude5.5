// Misión 3 — Empanadas al toque: en moto de reparto, retirar pedidos en el Mercado del Norte y
// entregarlos en esquinas reales del centro antes de que se enfríen. Los golpes arruinan el pedido.
import { Marker } from './marker.js';
import { curbPoint, randomCorner } from './places.js';
import { formatMoney, formatTime, pick } from '../core/util.js';

export class DeliveryMission {
  static id = 'empanadas'; static title = 'Empanadas al toque'; static short = 'Delivery'; static place = 'Mercado del Norte (Maipú y Mendoza)'; static color = '#6ee37a';
  static desc = 'Reparto en moto: retirás docenas de empanadas en el Mercado del Norte y las llevás a esquinas reales del centro. Llegan calentitas = buena propina.';
  static rules = '5 pedidos en 6 minutos. La temperatura baja con el tiempo y cada golpe daña el pedido; si te caés de la moto, el pedido se arruina. Necesitás entregar al menos 3.';
  static better(a, b) { return a > b; }
  static startPoint(game) { const m = game.map.pois.find(p => p.name === 'Mercado del Norte'); const p = curbPoint(game, m ? m.x : -374, m ? m.z : -371, 1.5); return { x: p.x, z: p.z }; }
  constructor(game, mgr) { this.game = game; this.mgr = mgr; this.done = 0; this.failed = 0; this.N = 5; this.total = 0; this.time = 360; this.state = 'pickup'; this.markers = []; }
  setup() {
    const G = this.game, P = G.player;
    if (P.vehicle) P.exitVehicle();
    const v = G.spawnVehicleNear('moto', P.x, P.z, '#c62828'); if (v) { v.keep = true; v.delivery = true; P.x = v.x; P.z = v.z; P.enterVehicle(v); this.moto = v; }
    const m = G.map.pois.find(p => p.name === 'Mercado del Norte'); this.shop = curbPoint(G, m ? m.x : -374, m ? m.z : -371, 1.2);
    G.ui.hud.showHelp('La moto acelera fuerte pero es liviana: <b>los choques te tiran al piso</b>. Frená antes de las esquinas.', 7000);
  }
  begin() { this.goPickup(); }
  goPickup() {
    const G = this.game; this.clear(); this.state = 'pickup';
    this.markers.push(new Marker(G.scene, this.shop.x, this.shop.z, { color: '#6ee37a', radius: 2.2 }));
    G.gpsTo(this.shop.x, this.shop.z, '#6ee37a');
  }
  newOrder() {
    const G = this.game; const c = randomCorner(G, { x: this.shop.x, z: this.shop.z }, 350, 1300);
    if (!c) { this.mgr.finish(false, 'No se encontró dirección'); return; }
    const hit = G.net.nearestEdge(c.x, c.z, 30); const T = [0, 0, 0, 0];
    const e = hit.e; const s = hit.s < e.len / 2 ? Math.min(e.len * 0.5, 14) : Math.max(e.len * 0.5, e.len - 14);
    G.net.sample(e, 1, s, (hit.side || 1) * (e.width / 2 + 1.0), T);
    this.order = { label: c.label, x: T[0], z: T[1], temp: 100, cond: 100, qty: pick([1, 2, 2, 3]) };
    this.clear(); this.markers.push(new Marker(G.scene, this.order.x, this.order.z, { color: '#ffc94a', radius: 2.2 }));
    G.gpsTo(this.order.x, this.order.z, '#ffc94a'); this.state = 'deliver';
    G.ui.hud.toast(`Pedido: ${this.order.qty} docena${this.order.qty > 1 ? 's' : ''} para ${c.label}`, 4000);
  }
  update(dt) {
    const G = this.game, P = G.player, v = P.vehicle;
    for (const m of this.markers) m.update(dt);
    this.time -= dt; if (this.time <= 0) { this.finishAll('Se terminó el turno'); return; }
    if (this.moto && this.moto.dead) { this.mgr.finish(false, 'La moto quedó destruida'); return; }
    if (!v || v !== this.moto) {
      this.outT = (this.outT || 0) + dt; if (this.outT > 30) { this.mgr.finish(false, 'Abandonaste la moto'); return; }
      this.hud(`Subite a la moto (F) · ${Math.ceil(30 - this.outT)} s`); return;
    } else this.outT = 0;
    if (this.state === 'pickup') {
      const d = Math.hypot(this.shop.x - v.x, this.shop.z - v.z);
      this.hud(`Retirá el pedido en el <b>Mercado del Norte</b>`, `<span>Distancia <b>${Math.round(d)} m</b></span>`);
      if (d < 7 && v.speed < 2) { G.audio.checkpoint(); this.newOrder(); }
    } else if (this.state === 'deliver') {
      const o = this.order; o.temp = Math.max(0, o.temp - dt * 0.55);
      const d = Math.hypot(o.x - v.x, o.z - v.z);
      this.hud(`Entregá en <b>${o.label}</b>`, `<span>Temp. <b class="${o.temp < 40 ? 'warn' : ''}">${Math.round(o.temp)}%</b></span><span>Estado <b class="${o.cond < 50 ? 'warn' : ''}">${Math.round(o.cond)}%</b></span><span>Distancia <b>${Math.round(d)} m</b></span>`);
      if (d < 7 && v.speed < 2) {
        const pay = Math.round((1800 * o.qty) * (0.5 + 0.5 * o.cond / 100) + o.temp * 12 * o.qty);
        this.total += pay; this.done++; G.audio.coin();
        G.ui.hud.showHelp(`«¡Gracias! Justo a tiempo.» Cobraste <b>${formatMoney(pay)}</b>${o.temp > 70 ? ' (¡llegaron calentitas!)' : ''}`, 3500);
        this.afterOrder();
      }
    }
  }
  afterOrder() { if (this.done + this.failed >= this.N) this.finishAll('Turno completo'); else this.goPickup(); }
  finishAll(reason) { if (this.done >= 3) this.mgr.finish(true, `${reason}: ${this.done} de ${this.N} pedidos entregados`, this.total, this.total); else this.mgr.finish(false, `${reason}: entregaste ${this.done} de ${this.N}`); }
  onCrash(a, b, imp) {
    if (this.state !== 'deliver' || !this.order) return; const v = this.game.player.vehicle; if (a !== v && b !== v) return;
    this.order.cond = Math.max(0, this.order.cond - imp * 6);
    if (this.order.cond <= 0) this.ruin('¡Se desparramaron las empanadas!');
  }
  onExitVehicle() { if (this.state === 'deliver' && this.game.player.fell) this.ruin('Te caíste de la moto y el pedido se arruinó'); }
  ruin(msg) { this.failed++; this.game.ui.hud.showHelp(msg, 3500); this.game.audio.missionFail(); this.afterOrder(); }
  hud(obj, info = '') { this.game.ui.hud.setMission(`<div class="mt">Empanadas al toque · ${this.done}/${this.N} entregados · turno ${formatTime(Math.max(0, this.time))}</div><div class="mo">${obj}</div>${info ? `<div class="mi">${info}</div>` : ''}`); }
  blips() {
    const out = [];
    if (this.state === 'pickup') out.push({ x: this.shop.x, z: this.shop.z, color: '#6ee37a', label: 'Mercado del Norte' });
    if (this.state === 'deliver' && this.order) out.push({ x: this.order.x, z: this.order.z, color: '#ffc94a', label: 'Entrega' });
    if (this.moto && this.game.player.vehicle !== this.moto) out.push({ x: this.moto.x, z: this.moto.z, color: '#fff', label: 'Moto' });
    return out;
  }
  clear() { for (const m of this.markers) m.dispose(); this.markers = []; }
  cleanup() { this.clear(); if (this.moto) { this.moto.keep = false; this.moto.delivery = false; } }
}
