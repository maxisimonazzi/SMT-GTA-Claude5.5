// SMT — Ciudad Abierta. Arranque, menús, bucle principal y estados (menú / juego / pausa / mapa).
import './ui/style.css';
import './ui/hud.css';
import * as THREE from 'three';
import { loadSettings, loadRecords, settings } from './core/settings.js';
import { decodeMap } from './world/mapdata.js';
import { RoadNetwork, SignalSystem } from './world/network.js';
import { Renderer } from './render/renderer.js';
import { World } from './world/world.js';
import { Game } from './game/game.js';
import { Police } from './game/police.js';
import { MissionManager } from './missions/manager.js';
import { HUD } from './ui/hud.js';
import { Menu } from './ui/menu.js';
import { BigMap } from './ui/bigmap.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';

const $ = (id) => document.getElementById(id);
const wait = (ms = 16) => new Promise(r => setTimeout(r, ms));
async function progress(text, pct) { $('load-text').textContent = text; if (pct != null) $('load-bar').style.width = pct + '%'; await wait(); }

class App {
  async boot() {
    loadSettings(); loadRecords();
    if (!window.TUC_MAP) { $('load-text').textContent = 'Falta dist/map-data.js (ejecutá: npm run map)'; return; }
    try { const c = document.createElement('canvas'); if (!c.getContext('webgl2')) throw new Error(); } catch (e) { $('load-text').textContent = 'Tu navegador no soporta WebGL2. Probá con Chrome, Edge o Firefox actualizados.'; return; }
    await progress('Decodificando mapa de San Miguel de Tucumán…', 4);
    const map = this.map = decodeMap(window.TUC_MAP);
    try { delete window.TUC_MAP; } catch (e) { window.TUC_MAP = null; } // liberar los datos crudos
    await progress('Red vial: sentidos de circulación y semáforos…', 10);
    const net = new RoadNetwork(map); const signals = new SignalSystem(net, map.sigGroups);
    this.root = $('app');
    this.renderer = new Renderer(this.root, settings);
    let pct = 14;
    const step = async (t) => { pct = Math.min(90, pct + 11); await progress(t + '…', pct); };
    await step('Texturas y fachadas');
    this.world = new World(map, net, this.renderer, settings, (t) => { $('load-text').textContent = t + '…'; });
    await step('Vehículos, peatones y tránsito');
    this.audio = new Audio(settings);
    this.input = new Input(() => this.renderer.renderer.domElement);
    this.ui = { root: this.root };
    this.game = new Game({ map, net, signals, world: this.world, renderer: this.renderer, settings, audio: this.audio, input: this.input, app: this, ui: this.ui });
    this.ui.hud = new HUD(this.root, this.game); this.ui.toast = (t) => this.ui.hud.toast(t); this.ui.bigMessage = (a, b, c) => this.ui.hud.bigMessage(a, b, c);
    this.ui.onEnterVehicle = (v) => this.ui.hud.onEnterVehicle(v); this.ui.onExitVehicle = (v) => this.ui.hud.onExitVehicle(v);
    this.game.police = new Police(this.game);
    this.game.missions = new MissionManager(this.game);
    await step('Mapa');
    this.bigmap = new BigMap(this.root, this.game);
    this.menu = new Menu(this.root, this);
    this.state = 'menu'; this.overlay = false;
    this.ui.hud.root.classList.add('hidden');
    // precompilar shaders con un primer render
    this.game.update(0.016, this.input.read());
    this.renderer.render(this.world.scene, this.game.camera);
    await progress('¡Listo!', 100);
    $('loading').classList.add('hidden');
    this.menu.open('main');
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.state === 'play' && !this.overlay && !this.intentionalUnlock) this.pause(); this.intentionalUnlock = false; });
    this.canvas().addEventListener('click', () => { if (this.state === 'play' && !this.overlay) this.input.lock(); });
    window.__game = this.game; window.__app = this;
    this.last = performance.now(); this.fpsAcc = 0; this.fpsN = 0; this.fps = 60; this.cine = 0;
    // modo de prueba automatizada (?autotick): el panel de pruebas no dispara requestAnimationFrame
    this.autotick = /autotick/.test(location.search);
    if (this.autotick) setInterval(() => this.loop(performance.now()), 16); else requestAnimationFrame((t) => this.loop(t));
  }
  canvas() { return this.renderer.renderer.domElement; }
  // depuración: vista fija para capturas
  photo(x, y, z, tx, ty, tz) { this.menu.close(); this.ui.hud.root.classList.add('hidden'); this.state = 'photo'; this.photoView = [x, y, z, tx, ty, tz]; }
  // ---------------------------------------------------------- estados
  startPlay() {
    this.audio.init(); this.audio.resume();
    this.menu.close(); this.state = 'play'; this.ui.hud.root.classList.remove('hidden');
    this.input.wantLock = true; this.input.lock();
    if (!this.welcomed) { this.welcomed = true; this.ui.hud.showHelp('Estás en la <b>Plaza Independencia</b>. Tu auto está estacionado cerca: acercate y presioná <kbd>F</kbd>.<br><kbd>M</kbd> mapa · <kbd>Esc</kbd> pausa · marcadores amarillos = misiones', 10000); }
  }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.intentionalUnlock = true; this.input.unlock(); this.audio.suspend(); this.menu.open('pause'); }
  toMainMenu() { this.game.missions.abort(); this.state = 'menu'; this.menu.open('main'); this.ui.hud.root.classList.add('hidden'); }
  openMap() { this.menu.close(); this.state = 'map'; this.intentionalUnlock = true; this.input.unlock(); this.bigmap.show(); }
  closeMap() { this.bigmap.hide(); this.startPlay(); }
  setOverlay(on) { this.overlay = on; if (on) { this.intentionalUnlock = true; this.input.unlock(); } else if (this.state === 'play') this.input.lock(); }
  startMission(id) { this.startPlay(); this.game.missions.intro(id); }
  missionList() { return this.game.missions.list(); }
  applyTime(id) { this.world.applyTimeOfDay(id); for (const v of this.game.vehicles) v.lights = this.world.night > 0.3; }
  applyLive() {
    this.renderer.resize(); const cam = this.game.camera; cam.far = settings.drawDistance + 250; cam.updateProjectionMatrix();
    this.world.applyTimeOfDay(settings.timeOfDay);
    this.game.traffic.target = Math.round(46 * settings.trafficDensity); this.game.peds.target = Math.round(95 * settings.pedDensity);
  }
  renderSize() { const s = this.renderer.internalSize; return `${s.x} × ${s.y}`; }
  statusText() { const G = this.game; return `Dinero: $${Math.round(G.money).toLocaleString('es-AR')}${G.missions.active ? ' · Misión en curso: ' + G.missions.active.constructor.title : ''}`; }
  // ---------------------------------------------------------- bucle
  loop(now) {
    if (!this.autotick) requestAnimationFrame((t) => this.loop(t));
    let dt = (now - this.last) / 1000; this.last = now; if (dt > 0.1) dt = 0.1; if (dt <= 0) return;
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; }
    const inp = this.input.read(); this.input.state = inp;
    const G = this.game;
    if (this.state === 'play' && !this.overlay) {
      if (inp.pause) { this.pause(); }
      else if (inp.map) { this.openMap(); }
      else {
        try { G.update(Math.min(dt, 0.05), inp); }
        catch (e) { const t = performance.now(); if (!this._lastErr || t - this._lastErr > 2000) { this._lastErr = t; console.error('Error en update:', e); } }
      }
    } else if (this.state === 'map') {
      if (inp.map || inp.pause) this.closeMap(); else this.bigmap.draw();
    } else if (this.state === 'menu') {
      this.cinematic(dt);
    } else if (this.state === 'photo') {
      const cam = G.camera; const p = this.photoView; cam.position.set(p[0], p[1], p[2]); cam.lookAt(p[3], p[4], p[5]);
      this.world.update(dt, cam, cam.position); G.signals.update(dt); G.lights.update(dt); G.traffic.update(dt); G.vrender.update(dt, cam.position); G.prender.update();
    }
    if (this.state !== 'map') this.renderer.render(this.world.scene, G.camera);
    if (this.state === 'play') {
      this.ui.hud.update(dt, this.fps);
      // aviso de rendimiento: si va lento, sugerir bajar la calidad (una sola vez)
      this.perfT = (this.perfT || 0) + dt; this.perfN = (this.perfN || 0) + 1;
      if (!this.perfWarned && this.perfT > 12) { const avg = this.perfN / this.perfT; this.perfT = 0; this.perfN = 0; if (avg < 28) { this.perfWarned = true; this.ui.hud.toast(`Van ${Math.round(avg)} FPS: probá calidad «Bajo» o menor resolución en Opciones (Esc)`, 7000); } }
      // pista para capturar el mouse
      this.ui.hud.setMouseHint(!this.input.locked && !this.overlay);
    }
  }
  // cámara de presentación: vuelo lento alrededor de la Plaza Independencia
  cinematic(dt) {
    this.cine += dt; const t = this.cine * 0.05; const cam = this.game.camera; const s = this.map.statue;
    const r = 120; cam.position.set(s.x + Math.cos(t) * r, 28 + Math.sin(t * 0.7) * 6, s.z + Math.sin(t) * r);
    cam.lookAt(s.x, 10, s.z);
    this.game.signals.update(dt); this.world.update(dt, cam, cam.position);
    this.game.traffic.update(dt); this.game.lights.update(dt);
    this.game.vrender.night = this.world.night; this.game.vrender.update(dt, cam.position); this.game.prender.update();
  }
}

new App().boot().catch(e => { console.error(e); const t = document.getElementById('load-text'); if (t) t.textContent = 'Error al iniciar: ' + e.message; });
export { THREE };
