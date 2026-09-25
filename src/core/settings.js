// Configuración persistente (localStorage) con presets de calidad.
const KEY = 'smt-ciudad-abierta-v1';

export const QUALITY_PRESETS = {
  bajo: { renderScale: 0.6, shadows: 0, drawDistance: 420, treeDensity: 0.35, trafficDensity: 0.5, pedDensity: 0.5, antialias: false, bloom: false, detail: 0 },
  medio: { renderScale: 0.8, shadows: 1, drawDistance: 700, treeDensity: 0.65, trafficDensity: 0.8, pedDensity: 0.8, antialias: false, bloom: false, detail: 1 },
  alto: { renderScale: 1.0, shadows: 2, drawDistance: 1000, treeDensity: 1.0, trafficDensity: 1.0, pedDensity: 1.0, antialias: true, bloom: true, detail: 2 },
  ultra: { renderScale: 1.0, shadows: 3, drawDistance: 1500, treeDensity: 1.0, trafficDensity: 1.2, pedDensity: 1.2, antialias: true, bloom: true, detail: 3, hiDPI: true },
};

// "Resolución": altura interna objetivo (se respeta la relación de aspecto de la ventana)
export const RESOLUTIONS = [
  { id: 'auto', label: 'Automática (según calidad)' },
  { id: '2160', label: '3840 × 2160 (4K)', h: 2160 },
  { id: '1440', label: '2560 × 1440', h: 1440 },
  { id: '1080', label: '1920 × 1080', h: 1080 },
  { id: '900', label: '1600 × 900', h: 900 },
  { id: '720', label: '1280 × 720', h: 720 },
  { id: '540', label: '960 × 540', h: 540 },
  { id: '360', label: '640 × 360 (muy lento)', h: 360 },
];

export const TIMES = [
  { id: 'dia', label: 'Día' },
  { id: 'atardecer', label: 'Atardecer' },
  { id: 'noche', label: 'Noche' },
];

const DEFAULTS = {
  quality: 'medio', resolution: 'auto', timeOfDay: 'dia',
  ...QUALITY_PRESETS.medio,
  volume: 0.7, sfx: 1.0, mouseSens: 1.0, invertY: false, showFps: true, speedUnit: 'kmh', cameraShake: true,
};

export const settings = { ...DEFAULTS };

export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') Object.assign(settings, s);
  } catch (e) { /* sin almacenamiento disponible */ }
  return settings;
}
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignorar */ } }
export function applyPreset(name) {
  const p = QUALITY_PRESETS[name]; if (!p) return;
  settings.quality = name; Object.assign(settings, p);
}
// Carrera y récords
const RKEY = 'smt-ciudad-abierta-records-v1';
export const records = { money: 0, missions: {} };
export function loadRecords() { try { Object.assign(records, JSON.parse(localStorage.getItem(RKEY) || '{}')); } catch (e) { /* */ } return records; }
export function saveRecords() { try { localStorage.setItem(RKEY, JSON.stringify(records)); } catch (e) { /* */ } }
