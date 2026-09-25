// Mapa completo: cartografía real pre-renderizada con nombres de calles; zoom, arrastre y destino GPS.
import { MapIndex, drawMapArea } from './mapdraw.js';

export class BigMap {
  constructor(root, game) {
    this.game = game; const W = game.map.world;
    this.wrap = document.createElement('div'); this.wrap.className = 'bigmap hidden'; root.appendChild(this.wrap);
    this.canvas = document.createElement('canvas'); this.wrap.appendChild(this.canvas); this.ctx = this.canvas.getContext('2d');
    const legend = document.createElement('div'); legend.className = 'bm-legend';
    legend.innerHTML = '<b>Mapa</b> · Rueda: zoom · Arrastrar: mover · Clic: marcar destino (GPS) · Clic derecho: borrar · M/Esc: cerrar<br><span class="lg" style="background:#ffc94a"></span>Misión <span class="lg" style="background:#c77dff"></span>Destino <span class="lg" style="background:#4aa3ff"></span>Policía';
    this.wrap.appendChild(legend);
    // pre-render
    this.s0 = 0.42; this.x0 = W.minX; this.z0 = W.minZ;
    const pw = Math.ceil((W.maxX - W.minX) * this.s0), ph = Math.ceil((W.maxZ - W.minZ) * this.s0);
    this.pre = document.createElement('canvas'); this.pre.width = pw; this.pre.height = ph;
    const pc = this.pre.getContext('2d'); const idx = new MapIndex(game.map);
    const T = (x, z) => [(x - this.x0) * this.s0, (z - this.z0) * this.s0];
    drawMapArea(pc, idx, W.minX, W.minZ, W.maxX, W.maxZ, T);
    this.drawNames(pc, T);
    this.view = { cx: 0, cz: 0, scale: 0.9 }; this.drag = null; this.open = false;
    this.canvas.addEventListener('wheel', (e) => { e.preventDefault(); const f = e.deltaY < 0 ? 1.2 : 1 / 1.2; this.zoomAt(e.offsetX, e.offsetY, f); }, { passive: false });
    this.canvas.addEventListener('mousedown', (e) => { this.drag = { x: e.clientX, y: e.clientY, cx: this.view.cx, cz: this.view.cz, moved: false }; });
    addEventListener('mousemove', (e) => { if (!this.drag) return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true; this.view.cx = this.drag.cx - dx / this.view.scale; this.view.cz = this.drag.cz - dy / this.view.scale; });
    addEventListener('mouseup', (e) => { if (this.drag && !this.drag.moved && this.open && e.target === this.canvas) { const [x, z] = this.toWorld(e.offsetX, e.offsetY); if (e.button === 0) this.game.setWaypoint(x, z); else this.game.setWaypoint(null); } this.drag = null; });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  drawNames(ctx, T) {
    const byName = new Map();
    for (const e of this.game.net.edges) { if (!e.name || e.len < 60) continue; const cur = byName.get(e.name); if (!cur || e.len > cur.len) byName.set(e.name, e); }
    ctx.font = '600 11px Bahnschrift, Arial Narrow, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [name, e] of byName) {
      const p = e.pts; const m = Math.floor(p.length / 2); const a = p[Math.max(0, m - 1)], b = p[Math.min(p.length - 1, m)];
      let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      const [x, y] = T((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      const big = /Avenida/.test(name) || e.type === 'primary';
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.font = (big ? '700 13px ' : '600 10px ') + 'Bahnschrift, Arial Narrow, Arial';
      ctx.lineWidth = 3; ctx.strokeStyle = '#1b1e22'; ctx.strokeText(name, 0, 0); ctx.fillStyle = big ? '#ffe7a6' : '#e8e6df'; ctx.fillText(name, 0, 0); ctx.restore();
    }
    // lugares (POIs seleccionados)
    ctx.font = '700 12px Bahnschrift, Arial';
    for (const p of this.game.map.pois) {
      if (!['plaza', 'historia', 'transporte', 'cultura', 'iglesia', 'deporte'].includes(p.kind)) continue;
      if (p.kind === 'plaza' && !/Plaza|Parque/.test(p.name)) continue;
      const [x, y] = T(p.x, p.z); ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#1b1e22'; ctx.strokeText(p.name, x, y - 9); ctx.fillStyle = '#9fe0ff'; ctx.fillText(p.name, x, y - 9);
    }
  }
  toWorld(px, py) { const W = this.canvas.width, H = this.canvas.height; return [this.view.cx + (px - W / 2) / this.view.scale, this.view.cz + (py - H / 2) / this.view.scale]; }
  zoomAt(px, py, f) { const [x, z] = this.toWorld(px, py); this.view.scale = Math.max(0.12, Math.min(4, this.view.scale * f)); const [x2, z2] = this.toWorld(px, py); this.view.cx += x - x2; this.view.cz += z - z2; }
  show() { this.open = true; this.wrap.classList.remove('hidden'); const P = this.game.player; this.view.cx = P.x; this.view.cz = P.z; this.resize(); this.draw(); }
  hide() { this.open = false; this.wrap.classList.add('hidden'); }
  resize() { this.canvas.width = this.wrap.clientWidth; this.canvas.height = this.wrap.clientHeight; }
  draw() {
    if (!this.open) return;
    if (this.canvas.width !== this.wrap.clientWidth || this.canvas.height !== this.wrap.clientHeight) this.resize();
    const ctx = this.ctx, W = this.canvas.width, H = this.canvas.height, v = this.view, G = this.game;
    ctx.fillStyle = '#16191d'; ctx.fillRect(0, 0, W, H);
    const k = v.scale / this.s0; const ox = W / 2 - (v.cx - this.x0) * v.scale, oy = H / 2 - (v.cz - this.z0) * v.scale;
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.pre, ox, oy, this.pre.width * k, this.pre.height * k);
    const T = (x, z) => [W / 2 + (x - v.cx) * v.scale, H / 2 + (z - v.cz) * v.scale];
    const P = G.play; void P;
    // límite jugable
    const pl = G.map.play; const [a0, b0] = T(pl.minX, pl.minZ), [a1, b1] = T(pl.maxX, pl.maxZ); ctx.strokeStyle = '#ff4f8b88'; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.strokeRect(a0, b0, a1 - a0, b1 - b0); ctx.setLineDash([]);
    if (G.gps && G.gps.points) { ctx.strokeStyle = G.gps.color || '#c77dff'; ctx.lineWidth = 4; ctx.beginPath(); G.gps.points.forEach((p, i) => { const [x, y] = T(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke(); }
    const blips = (G.missions ? G.missions.blips(true) : []).concat(G.police ? G.police.blips() : []);
    for (const b of blips) { const [x, y] = T(b.x, b.z); ctx.fillStyle = b.color; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fill(); ctx.stroke(); if (b.label) { ctx.font = '700 13px Bahnschrift, Arial'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(b.label, x + 10, y + 4); ctx.fillText(b.label, x + 10, y + 4); } }
    if (G.waypoint) { const [x, y] = T(G.waypoint.x, G.waypoint.z); ctx.fillStyle = '#c77dff'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y - 14, 8, 0.75 * Math.PI, 0.25 * Math.PI); ctx.closePath(); ctx.fill(); }
    const pp = G.player; const [px, py] = T(pp.x, pp.z); const h = pp.vehicle ? pp.vehicle.h : pp.h;
    ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI - h); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    // escala
    const m100 = 200 * v.scale; ctx.fillStyle = '#fff'; ctx.fillRect(20, H - 30, m100, 3); ctx.font = '12px Bahnschrift, Arial'; ctx.fillText('200 m', 20, H - 36);
  }
}
