// Menús: principal, pausa, misiones, opciones (calidad/resolución/hora del día), controles y créditos.
import { settings, saveSettings, applyPreset, QUALITY_PRESETS, RESOLUTIONS, TIMES, records } from '../core/settings.js';

const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };

export class Menu {
  constructor(root, app) {
    this.app = app; this.root = el('div', 'menu hidden', root);
    this.left = el('div', 'menu-left', this.root); this.right = el('div', 'menu-right', this.root);
    this.mode = 'main'; this.needsReload = false;
  }
  get visible() { return !this.root.classList.contains('hidden'); }
  open(mode = 'main') { this.mode = mode; this.root.classList.remove('hidden'); this.root.classList.toggle('paused', mode === 'pause'); this.renderLeft(); this.show(mode === 'main' ? 'intro' : 'resume'); }
  close() { this.root.classList.add('hidden'); }
  renderLeft() {
    const L = this.left; L.innerHTML = '';
    el('div', 'brand small', L, '<span class="brand-top">SMT</span><span class="brand-sub">Ciudad Abierta</span>');
    el('div', 'menu-city', L, 'San Miguel de Tucumán');
    const items = this.mode === 'main'
      ? [['play', 'Jugar'], ['missions', 'Misiones'], ['options', 'Opciones'], ['controls', 'Controles'], ['credits', 'Datos y créditos']]
      : [['resume', 'Continuar'], ['missions', 'Misiones'], ['map', 'Mapa'], ['options', 'Opciones'], ['controls', 'Controles'], ['quit', 'Menú principal']];
    const nav = el('div', 'menu-nav', L);
    for (const [id, label] of items) { const b = el('button', 'mbtn', nav, label); b.dataset.id = id; b.onclick = () => this.action(id); }
    el('div', 'menu-foot', L, 'Mapa: © colaboradores de OpenStreetMap');
  }
  action(id) {
    const A = this.app;
    this.left.querySelectorAll('.mbtn').forEach(b => b.classList.toggle('active', b.dataset.id === id));
    if (id === 'play' || id === 'resume') { A.startPlay(); return; }
    if (id === 'map') { A.openMap(); return; }
    if (id === 'quit') { A.toMainMenu(); return; }
    this.show(id);
  }
  show(id) {
    const R = this.right; R.innerHTML = '';
    if (id === 'intro') {
      el('h2', '', R, 'Bienvenido a Tucumán');
      el('p', 'lead', R, 'Mundo abierto sobre la trama real del centro de San Miguel de Tucumán: las cuatro avenidas, la Plaza Independencia, el Parque 9 de Julio y los sentidos de circulación y semáforos de OpenStreetMap.');
      el('p', '', R, 'Caminá, subite a cualquier auto (tecla <b>F</b>) y encará las misiones marcadas en el mapa, o elegilas desde <b>Misiones</b>.');
      const b = el('button', 'cta', R, 'Empezar a jugar'); b.onclick = () => this.app.startPlay();
      const best = Object.entries(records.missions || {});
      if (best.length) { el('h3', '', R, 'Tus récords'); const ul = el('ul', 'records', R); for (const [k, v] of best) el('li', '', ul, `${k}: <b>${v}</b>`); }
    } else if (id === 'resume') {
      el('h2', '', R, 'Pausa');
      el('p', '', R, 'El juego está en pausa. Tocá <b>Continuar</b> o <b>Esc</b> para volver.');
      const st = this.app.statusText?.(); if (st) el('p', 'lead', R, st);
    } else if (id === 'missions') this.renderMissions(R);
    else if (id === 'options') this.renderOptions(R);
    else if (id === 'controls') this.renderControls(R);
    else if (id === 'credits') this.renderCredits(R);
  }
  renderMissions(R) {
    el('h2', '', R, 'Misiones');
    const list = this.app.missionList ? this.app.missionList() : [];
    const grid = el('div', 'mgrid', R);
    for (const m of list) {
      const c = el('div', 'mcard', grid);
      el('div', 'mtitle', c, m.title); el('div', 'mplace', c, m.place); el('p', '', c, m.desc);
      if (m.best) el('div', 'mbest', c, 'Récord: ' + m.best);
      const b = el('button', 'cta small', c, 'Jugar misión'); b.onclick = () => this.app.startMission(m.id);
    }
  }
  renderOptions(R) {
    el('h2', '', R, 'Opciones');
    const form = el('div', 'opts', R);
    const row = (label, ctrl, note) => { const r = el('div', 'orow', form); el('label', '', r, label); r.appendChild(ctrl); if (note) el('span', 'onote', r, note); return r; };
    const select = (opts, val, on) => { const s = el('select'); for (const [v, l] of opts) { const o = el('option', '', s, l); o.value = v; if (String(v) === String(val)) o.selected = true; } s.onchange = () => on(s.value); return s; };
    const range = (min, max, step, val, on, fmt) => { const w = el('span', 'rng'); const i = el('input', '', w); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val; const t = el('span', 'rv', w, fmt(val)); i.oninput = () => { t.textContent = fmt(+i.value); on(+i.value); }; return w; };
    const check = (val, on) => { const i = el('input'); i.type = 'checkbox'; i.checked = !!val; i.onchange = () => on(i.checked); return i; };
    const reload = () => { this.needsReload = true; this.reloadBtn.classList.remove('hidden'); };
    el('h3', '', form, 'Ambiente');
    row('Hora del día', select(TIMES.map(t => [t.id, t.label]), settings.timeOfDay, v => { settings.timeOfDay = v; saveSettings(); this.app.applyTime(v); }));
    el('h3', '', form, 'Gráficos');
    row('Calidad', select(Object.keys(QUALITY_PRESETS).map(k => [k, k[0].toUpperCase() + k.slice(1)]), settings.quality, v => { applyPreset(v); saveSettings(); this.app.applyLive(); reload(); this.show('options'); }), 'Bajo = compus lentas');
    row('Resolución interna', select(RESOLUTIONS.map(r => [r.id, r.label]), settings.resolution, v => { settings.resolution = v; saveSettings(); this.app.applyLive(); }));
    row('Escala de render', range(0.4, 1, 0.05, settings.renderScale, v => { settings.renderScale = v; saveSettings(); this.app.applyLive(); }, v => Math.round(v * 100) + '%'), 'Con resolución automática');
    row('Distancia de dibujo', range(300, 1600, 50, settings.drawDistance, v => { settings.drawDistance = v; saveSettings(); this.app.applyLive(); }, v => v + ' m'));
    row('Sombras', select([[0, 'Desactivadas'], [1, 'Bajas'], [2, 'Medias'], [3, 'Altas']], settings.shadows, v => { settings.shadows = +v; saveSettings(); reload(); }), 'Requiere reiniciar');
    row('Antialiasing', check(settings.antialias, v => { settings.antialias = v; saveSettings(); reload(); }), 'Requiere reiniciar');
    row('Resplandor (bloom)', check(settings.bloom, v => { settings.bloom = v; saveSettings(); this.app.renderer.setBloom(v); this.app.world.applyTimeOfDay(settings.timeOfDay); }), 'Luces que brillan, sobre todo de noche');
    row('Densidad de árboles', range(0.2, 1, 0.05, settings.treeDensity, v => { settings.treeDensity = v; saveSettings(); reload(); }, v => Math.round(v * 100) + '%'), 'Requiere reiniciar');
    el('h3', '', form, 'Ciudad');
    row('Tránsito', range(0.2, 1.4, 0.05, settings.trafficDensity, v => { settings.trafficDensity = v; saveSettings(); this.app.applyLive(); }, v => Math.round(v * 100) + '%'));
    row('Peatones', range(0.2, 1.4, 0.05, settings.pedDensity, v => { settings.pedDensity = v; saveSettings(); this.app.applyLive(); }, v => Math.round(v * 100) + '%'));
    el('h3', '', form, 'Control y sonido');
    row('Sensibilidad del mouse', range(0.3, 2.5, 0.05, settings.mouseSens, v => { settings.mouseSens = v; saveSettings(); }, v => v.toFixed(2)));
    row('Invertir eje Y', check(settings.invertY, v => { settings.invertY = v; saveSettings(); }));
    row('Volumen', range(0, 1, 0.05, settings.volume, v => { settings.volume = v; saveSettings(); this.app.audio?.setVolume(v); }, v => Math.round(v * 100) + '%'));
    row('Mostrar FPS', check(settings.showFps, v => { settings.showFps = v; saveSettings(); }));
    this.reloadBtn = el('button', 'cta' + (this.needsReload ? '' : ' hidden'), R, 'Aplicar y reiniciar');
    this.reloadBtn.onclick = () => { saveSettings(); location.reload(); };
    el('p', 'onote', R, `Resolución actual de render: ${this.app.renderSize?.() || ''}`);
  }
  renderControls(R) {
    el('h2', '', R, 'Controles');
    const t = [
      ['A pie', [['W A S D / flechas', 'Caminar'], ['Mouse', 'Mirar'], ['Shift', 'Correr'], ['Espacio', 'Saltar'], ['F / Enter', 'Subir a un vehículo (roba el auto si tiene conductor)']]],
      ['Manejando', [['W / ↑', 'Acelerar'], ['S / ↓', 'Frenar / marcha atrás'], ['A D / ← →', 'Doblar'], ['Espacio', 'Freno de mano (derrape)'], ['H', 'Bocina'], ['C', 'Cambiar cámara'], ['B', 'Mirar hacia atrás'], ['R', 'Reubicar vehículo volcado/trabado'], ['F', 'Bajarse']]],
      ['General', [['M', 'Mapa completo (clic para marcar destino GPS)'], ['N', 'Iniciar misión cercana / cancelar'], ['Esc / P', 'Pausa']]],
      ['Joystick (Xbox)', [['RT / LT', 'Acelerar / frenar'], ['Stick izq.', 'Dirección'], ['Stick der.', 'Cámara'], ['A', 'Freno de mano / correr'], ['Y', 'Subir/bajar'], ['Start', 'Pausa']]],
    ];
    for (const [h, rows] of t) { el('h3', '', R, h); const tb = el('table', 'ctable', R); for (const [k, d] of rows) el('tr', '', tb, `<td><kbd>${k}</kbd></td><td>${d}</td>`); }
  }
  renderCredits(R) {
    el('h2', '', R, 'Datos y créditos');
    el('p', '', R, '<b>Cartografía:</b> calles, sentidos de circulación, semáforos, plazas, parques, vías y edificios con nombre/altura: © colaboradores de OpenStreetMap (ODbL).');
    el('p', '', R, '<b>Huellas de edificios:</b> Microsoft Global ML Building Footprints (ODbL). Las alturas no están en los datos: se estiman por zona salvo cuando OSM las informa. Los frentes de manzana que el dataset no cubre se completan con lotes estimados.');
    el('p', '', R, '<b>Relieve:</b> Terrain Tiles (AWS Open Data / Mapzen, SRTM): Sierra de San Javier y Aconquija reales en el horizonte.');
    el('p', '', R, '<b>Referencias visuales:</b> fotos de Wikimedia Commons (Casa de Gobierno, Catedral, Casa Histórica, San Francisco, Plaza Independencia, taxi y patrullero de Tucumán) y normativa municipal de taxis.');
    el('p', '', R, 'Motor: Three.js. Todo el contenido gráfico y sonoro se genera por código: no hay recursos externos.');
    el('p', 'onote', R, 'Juego de ficción. Los edificios emblemáticos son maquetas simplificadas; comercios y personas son genéricos.');
  }
}
