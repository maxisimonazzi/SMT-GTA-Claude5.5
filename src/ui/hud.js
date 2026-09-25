// HUD: minimapa (cartografía real, rota con la cámara, ruta GPS), velocímetro, dinero, estrellas,
// panel de misión, avisos y mensajes grandes.
import { MapIndex, drawMapArea, MAPCOL } from './mapdraw.js';
import { formatMoney, formatTime, clamp } from '../core/util.js';

const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };

export class HUD {
  constructor(root, game) {
    this.game = game; this.root = el('div', 'hud', root);
    // minimapa
    this.mmWrap = el('div', 'minimap', this.root);
    this.mm = el('canvas', '', this.mmWrap); this.mm.width = 256; this.mm.height = 256; this.mctx = this.mm.getContext('2d');
    this.street = el('div', 'street', this.root);
    // arriba derecha
    const tr = el('div', 'top-right', this.root);
    this.moneyEl = el('div', 'money', tr, '$0');
    this.starsEl = el('div', 'stars', tr); this.stars = []; for (let i = 0; i < 5; i++) this.stars.push(el('span', 'star', this.starsEl, '★'));
    this.healthEl = el('div', 'hp', tr, '<div></div>');
    // velocímetro
    this.speedo = el('div', 'speedo hidden', this.root, '<div class="spd">0</div><div class="unit">km/h</div><div class="vh"><div></div></div><div class="vname"></div>');
    // misión
    this.missionEl = el('div', 'mission hidden', this.root);
    this.toastWrap = el('div', 'toasts', this.root);
    this.help = el('div', 'help hidden', this.root);
    this.big = el('div', 'big hidden', this.root);
    this.fps = el('div', 'fps', this.root);
    this.mouseHint = el('div', 'prompt mousehint hidden', this.root, 'Hacé clic en la pantalla para mirar con el mouse');
    this.idx = new MapIndex(game.map);
    this.mmAcc = 0; this.zoom = 1.2; this.route = null; this.blips = [];
  }
  setMouseHint(on) { if (on !== this._mh) { this._mh = on; this.mouseHint.classList.toggle('hidden', !on); } }
  toast(text, ms = 2600) {
    const t = el('div', 'toast', this.toastWrap, text); setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 500);
  }
  showHelp(html, ms = 6000) { this.help.innerHTML = html; this.help.classList.remove('hidden'); clearTimeout(this._ht); if (ms) this._ht = setTimeout(() => this.help.classList.add('hidden'), ms); }
  hideHelp() { this.help.classList.add('hidden'); }
  bigMessage(title, sub = '', color = '#ffc94a', ms = 3200) {
    this.big.innerHTML = `<div class="bt" style="color:${color}">${title}</div>${sub ? `<div class="bs">${sub}</div>` : ''}`;
    this.big.classList.remove('hidden', 'out'); clearTimeout(this._bt); this._bt = setTimeout(() => { this.big.classList.add('out'); setTimeout(() => this.big.classList.add('hidden'), 600); }, ms);
  }
  setMission(html) { if (!html) { this.missionEl.classList.add('hidden'); return; } this.missionEl.innerHTML = html; this.missionEl.classList.remove('hidden'); }
  onEnterVehicle(v) { this.speedo.classList.remove('hidden'); this.speedo.querySelector('.vname').textContent = v.spec.label; }
  onExitVehicle() { this.speedo.classList.add('hidden'); }
  update(dt, fps) {
    const G = this.game, P = G.player, S = G.settings;
    this.moneyEl.textContent = formatMoney(G.money);
    const w = G.police ? G.police.level : 0; const flash = G.police && G.police.searching && Math.floor(G.time * 3) % 2;
    this.stars.forEach((s, i) => { s.className = 'star' + (i < w ? (flash ? ' on dim' : ' on') : ''); });
    this.healthEl.firstChild.style.width = clamp(P.health, 0, 100) + '%';
    if (P.vehicle) {
      const v = P.vehicle; const kmh = Math.round(Math.abs(v.vF) * 3.6);
      this.speedo.querySelector('.spd').textContent = kmh;
      const vh = this.speedo.querySelector('.vh div'); vh.style.width = clamp(v.health / 10, 0, 100) + '%'; vh.style.background = v.health < 300 ? '#ff5a4f' : v.health < 600 ? '#ffc94a' : '#6ee37a';
    }
    this.fps.textContent = S.showFps ? `${fps.toFixed(0)} FPS` : '';
    this.mmAcc += dt; if (this.mmAcc > 1 / 30) { this.mmAcc = 0; this.drawMinimap(); }
    // calle actual (nombre real de OSM)
    this.streetAcc = (this.streetAcc || 0) + dt;
    if (this.streetAcc > 0.5) { this.streetAcc = 0; const hit = G.net.nearestEdge(P.x, P.z, 40); this.street.textContent = hit && hit.e.name ? hit.e.name : (hit ? 'Calle sin nombre' : ''); }
  }
  drawMinimap() {
    const G = this.game, P = G.player, ctx = this.mctx, W = this.mm.width, H = this.mm.height;
    const v = P.vehicle; const sp = v ? v.speed : 0;
    const targetZoom = v ? clamp(1.25 - sp * 0.018, 0.55, 1.25) : 1.5; this.zoom += (targetZoom - this.zoom) * 0.08;
    const k = this.zoom * (W / 256); const yaw = G.rig.yaw; const c = Math.cos(yaw), s = Math.sin(yaw);
    const cx = W / 2, cy = H * 0.62;
    // mundo -> pantalla: rotar para que la dirección de la cámara apunte hacia arriba
    const T = (x, z) => { const dx = x - P.x, dz = z - P.z; const fx = dx * s + dz * c, rx = dx * -c + dz * s; return [cx + rx * k, cy - fx * k]; };
    const R = Math.hypot(W, H) / k * 0.75;
    ctx.save(); ctx.clearRect(0, 0, W, H);
    drawMapArea(ctx, this.idx, P.x - R, P.z - R, P.x + R, P.z + R, T);
    // ruta GPS
    const route = G.gps && G.gps.points;
    if (route && route.length > 1) {
      ctx.strokeStyle = G.gps.color || '#c77dff'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
      route.forEach((p, i) => { const [x, y] = T(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }); ctx.stroke();
    }
    // blips
    const blips = G.missions ? G.missions.blips() : [];
    for (const b of blips.concat(G.police ? G.police.blips() : [])) {
      let [x, y] = T(b.x, b.z); const dx = x - cx, dy = y - cy; const d = Math.hypot(dx, dy); const lim = W * 0.46;
      let edge = false; if (d > lim) { x = cx + dx / d * lim; y = cy + dy / d * lim; edge = true; }
      ctx.fillStyle = b.color; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      if (b.shape === 'square') { ctx.fillRect(x - 5, y - 5, 10, 10); ctx.strokeRect(x - 5, y - 5, 10, 10); }
      else { ctx.beginPath(); ctx.arc(x, y, edge ? 5 : (b.r || 6), 0, 7); ctx.fill(); ctx.stroke(); }
      if (b.label && !edge) { ctx.font = 'bold 11px Bahnschrift, Arial'; ctx.fillStyle = '#fff'; ctx.fillText(b.label, x + 8, y + 4); }
    }
    // norte
    const [nx, ny] = T(P.x, P.z - 1000); const nd = Math.hypot(nx - cx, ny - cy); const lx = cx + (nx - cx) / nd * (W * 0.44), ly = cy + (ny - cy) / nd * (W * 0.44);
    ctx.fillStyle = '#111c'; ctx.beginPath(); ctx.arc(lx, ly, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 12px Bahnschrift, Arial'; ctx.textAlign = 'center'; ctx.fillText('N', lx, ly + 4); ctx.textAlign = 'left';
    // jugador
    const ph = yaw - (v ? v.h : P.h);
    ctx.translate(cx, cy); ctx.rotate(ph); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    void MAPCOL;
  }
}
export { formatTime };
