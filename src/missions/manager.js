// Gestor de misiones: marcadores de inicio en lugares reales, intro, cuenta regresiva, recompensas y récords.
import { Marker } from './marker.js';
import { TaxiMission } from './taxi.js';
import { CarnageMission } from './carnage.js';
import { DeliveryMission } from './delivery.js';
import { RaceMission } from './race.js';
import { records, saveRecords } from '../core/settings.js';
import { formatMoney } from '../core/util.js';

const DEFS = [TaxiMission, CarnageMission, DeliveryMission, RaceMission];

export class MissionManager {
  constructor(game) {
    this.game = game; this.active = null; this.starts = []; this.pending = null;
    for (const D of DEFS) {
      const p = D.startPoint(game); if (!p) continue;
      this.starts.push({ D, x: p.x, z: p.z, marker: new Marker(game.scene, p.x, p.z, { color: D.color || '#ffc94a', radius: 2.2, height: 2.6 }) });
    }
    this.promptEl = document.createElement('div'); this.promptEl.className = 'prompt hidden'; game.ui.hud.root.appendChild(this.promptEl);
  }
  list() { return DEFS.map(D => ({ id: D.id, title: D.title, place: D.place, desc: D.desc, best: records.missions?.[D.title] })); }
  blips(full) {
    const out = [];
    if (!this.active) for (const s of this.starts) out.push({ x: s.x, z: s.z, color: s.D.color || '#ffc94a', label: full ? s.D.title : s.D.short, shape: 'square' });
    if (this.active) out.push(...this.active.blips());
    return out;
  }
  update(dt) {
    const G = this.game, P = G.player;
    for (const s of this.starts) { s.marker.group.visible = !this.active; s.marker.update(dt); }
    if (this.active) {
      this.active.update(dt);
      if (G.input.state.mission) {
        if (this.confirmAbortT > 0) { this.confirmAbortT = 0; this.abort(); }
        else { this.confirmAbortT = 3; G.ui.hud.toast('Presioná N otra vez para cancelar la misión'); }
      }
      if (this.confirmAbortT > 0) this.confirmAbortT -= dt;
      return;
    }
    let near = null; for (const s of this.starts) if (Math.hypot(s.x - P.x, s.z - P.z) < 5) near = s;
    if (near) { this.promptEl.innerHTML = `<b>${near.D.title}</b> — presioná <kbd>N</kbd> para iniciar`; this.promptEl.classList.remove('hidden'); if (G.input.state.mission) this.intro(near.D.id); }
    else this.promptEl.classList.add('hidden');
  }
  intro(id) {
    const D = DEFS.find(d => d.id === id); if (!D) return; const G = this.game;
    this.promptEl.classList.add('hidden');
    G.app.setOverlay(true);
    const box = document.createElement('div'); box.className = 'mintro';
    box.innerHTML = `<div class="box"><h2>${D.title}</h2><div class="place">${D.place}</div><p>${D.desc}</p><p>${D.rules}</p><div class="row"><button class="cta" data-a="go">Comenzar</button><button class="cta ghost" data-a="no">Ahora no</button></div></div>`;
    G.ui.root.appendChild(box);
    const done = (go) => { box.remove(); G.app.setOverlay(false); if (go) this.start(D); };
    box.querySelector('[data-a=go]').onclick = () => done(true);
    box.querySelector('[data-a=no]').onclick = () => done(false);
  }
  start(D) {
    const G = this.game;
    if (this.active) this.active.cleanup();
    G.setWaypoint(null);
    this.active = new D(G, this);
    G.audio.missionStart();
    this.active.setup();
    // cuenta regresiva
    G.controlsLocked = true; const cd = document.createElement('div'); cd.className = 'countdown'; G.ui.hud.root.appendChild(cd);
    let n = 3; const tick = () => { if (n > 0) { cd.textContent = n; G.audio.tick(); n--; setTimeout(tick, 800); } else { cd.textContent = '¡YA!'; G.audio.checkpoint(); G.controlsLocked = false; this.active?.begin(); setTimeout(() => cd.remove(), 700); } };
    tick();
  }
  abort() { if (!this.active) return; this.finish(false, 'Misión cancelada'); }
  finish(success, reason = '', reward = 0, score = null) {
    const G = this.game; const m = this.active; if (!m) return;
    this.active = null; m.cleanup(); G.setGps(null); G.ui.hud.setMission(null); G.controlsLocked = false;
    if (success) {
      G.money += reward; G.audio.missionPass();
      G.ui.hud.bigMessage('¡Misión cumplida!', `${reason}${reward ? ' · ' + formatMoney(reward) : ''}`, '#ffc94a', 4200);
      if (score != null) { const k = m.constructor.title; const prev = records.missions[k]; if (prev == null || m.constructor.better(score, prev)) { records.missions[k] = score; saveRecords(); G.ui.hud.toast('¡Nuevo récord!'); } }
    } else { G.audio.missionFail(); G.ui.hud.bigMessage('Misión fallida', reason, '#ff5a4f', 3600); }
    G.traffic.density = 1; G.peds.density = 1; G.pedDodge = 1;
  }
  // eventos
  onPedHit(p, v, rel) { this.active?.onPedHit?.(p, v, rel); }
  onCrash(a, b, imp) { this.active?.onCrash?.(a, b, imp); }
  onEnterVehicle(v) { this.active?.onEnterVehicle?.(v); }
  onExitVehicle(v) { this.active?.onExitVehicle?.(v); }
  onWasted() { if (this.active) this.finish(false, 'Terminaste en el hospital'); }
  onBusted() { if (this.active) this.finish(false, 'Te detuvo la policía'); }
}
