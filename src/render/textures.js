// Texturas procedurales (canvas) — no dependen de archivos externos.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function toTex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
// ruido de valor tileable
function valueNoise(w, h, cell, rnd) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell); const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / cell, fy = y / cell; const i = Math.floor(fx), j = Math.floor(fy); const ax = fx - i, ay = fy - j;
    const sx = ax * ax * (3 - 2 * ax), sy = ay * ay * (3 - 2 * ay);
    const a = g[(j % gh) * gw + (i % gw)], b = g[(j % gh) * gw + ((i + 1) % gw)], c = g[((j + 1) % gh) * gw + (i % gw)], d = g[((j + 1) % gh) * gw + ((i + 1) % gw)];
    out[y * w + x] = (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  }
  return out;
}
function fbm(w, h, rnd, octaves = [[64, 0.5], [32, 0.25], [16, 0.15], [8, 0.1]]) {
  const out = new Float32Array(w * h);
  for (const [cell, amp] of octaves) { const n = valueNoise(w, h, cell, rnd); for (let i = 0; i < out.length; i++) out[i] += n[i] * amp; }
  return out;
}

export function makeAsphalt() {
  const N = 512, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(7);
  const img = x.createImageData(N, N); const d = img.data; const f = fbm(N, N, rnd);
  for (let i = 0; i < N * N; i++) {
    const g = rnd(); const speck = g > 0.985 ? 30 : g < 0.02 ? -18 : 0;
    const v = 58 + f[i] * 22 + (rnd() - 0.5) * 16 + speck;
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v + 2; d[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  // parches y fisuras
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(20,20,22,${0.08 + rnd() * 0.1})`; x.beginPath(); x.ellipse(rnd() * N, rnd() * N, 20 + rnd() * 60, 10 + rnd() * 40, rnd() * 3, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(15,15,15,0.35)'; x.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) { let px = rnd() * N, py = rnd() * N; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 12; k++) { px += (rnd() - 0.5) * 30; py += (rnd() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); }
  return toTex(c);
}

// Vereda de baldosas calcáreas "de 9 panes" (típicas en Argentina), 40 cm por baldosa
export function makeSidewalk() {
  const N = 512, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(11);
  const tiles = 4, T = N / tiles; // la textura cubre 1.6 m
  x.fillStyle = '#8f8b84'; x.fillRect(0, 0, N, N);
  for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
    const v = Math.floor((rnd() - 0.5) * 18); const base = [178 + v, 172 + v, 162 + v];
    x.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`; x.fillRect(i * T + 2, j * T + 2, T - 4, T - 4);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const cx = i * T + (a + 0.5) * T / 3, cy = j * T + (b + 0.5) * T / 3, r = T / 3 * 0.36;
      const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.15);
      g.addColorStop(0, `rgb(${base[0] + 22},${base[1] + 22},${base[2] + 22})`); g.addColorStop(0.75, `rgb(${base[0]},${base[1]},${base[2]})`); g.addColorStop(1, `rgb(${base[0] - 28},${base[1] - 28},${base[2] - 28})`);
      x.fillStyle = g; x.fillRect(cx - T / 6 + 3, cy - T / 6 + 3, T / 3 - 6, T / 3 - 6);
    }
    if (rnd() < 0.2) { x.fillStyle = `rgba(60,55,50,${0.1 + rnd() * 0.15})`; x.beginPath(); x.ellipse(i * T + rnd() * T, j * T + rnd() * T, 8 + rnd() * 20, 6 + rnd() * 14, rnd() * 3, 0, 7); x.fill(); }
  }
  const img = x.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  x.putImageData(img, 0, 0);
  return toTex(c);
}
export function makePaving() { // peatonales / plazas: baldosa grande clara
  const N = 512, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(21);
  x.fillStyle = '#9d978d'; x.fillRect(0, 0, N, N);
  const T = N / 4;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = Math.floor((rnd() - 0.5) * 20); x.fillStyle = `rgb(${196 + v},${188 + v},${174 + v})`; x.fillRect(i * T + 2, j * T + 2, T - 4, T - 4); }
  const img = x.getImageData(0, 0, N, N), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(img, 0, 0);
  return toTex(c);
}
export function makeGrass() {
  const N = 512, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(31);
  const img = x.createImageData(N, N), d = img.data; const f = fbm(N, N, rnd, [[128, 0.5], [48, 0.3], [12, 0.2]]);
  for (let i = 0; i < N * N; i++) { const n = f[i], g = rnd(); d[i * 4] = 70 + n * 38 + g * 16; d[i * 4 + 1] = 92 + n * 42 + g * 20; d[i * 4 + 2] = 50 + n * 20 + g * 10; d[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 2500; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(140,170,70,0.35)' : 'rgba(30,60,25,0.3)'; x.fillRect(rnd() * N, rnd() * N, 1, 3 + rnd() * 4); }
  return toTex(c);
}
export function makeDirt() { // tierra / polvo de ladrillo para senderos de parque
  const N = 256, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(41);
  const img = x.createImageData(N, N), d = img.data; const f = fbm(N, N, rnd, [[64, 0.5], [16, 0.3], [4, 0.2]]);
  for (let i = 0; i < N * N; i++) { const n = f[i]; d[i * 4] = 176 + n * 40 + (rnd() - 0.5) * 20; d[i * 4 + 1] = 150 + n * 30 + (rnd() - 0.5) * 18; d[i * 4 + 2] = 118 + n * 22 + (rnd() - 0.5) * 16; d[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); return toTex(c);
}
export function makeGravel() {
  const N = 256, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(51);
  const img = x.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = 95 + rnd() * 60; d[i * 4] = v; d[i * 4 + 1] = v * 0.95; d[i * 4 + 2] = v * 0.88; d[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); return toTex(c);
}
export function makeRoof() {
  // 4 variantes en franjas: membrana aluminizada, membrana roja, hormigón, membrana blanca
  const N = 512, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(61);
  const cols = [[160, 162, 164], [134, 92, 78], [146, 142, 134], [196, 196, 191]];
  for (let k = 0; k < 4; k++) {
    const [r, g, b] = cols[k]; const y0 = k * N / 4;
    const img = x.createImageData(N, N / 4), d = img.data; const f = fbm(N, N / 4, rnd, [[32, 0.6], [8, 0.4]]);
    for (let i = 0; i < N * N / 4; i++) { const n = (f[i] - 0.5) * 30 + (rnd() - 0.5) * 12; d[i * 4] = r + n; d[i * 4 + 1] = g + n; d[i * 4 + 2] = b + n; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, y0);
    x.strokeStyle = 'rgba(0,0,0,0.12)'; x.lineWidth = 2;
    for (let s = 0; s < N; s += 48) { x.beginPath(); x.moveTo(s, y0); x.lineTo(s, y0 + N / 4); x.stroke(); }
  }
  return toTex(c);
}
export function makeWater() {
  const N = 256, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(71);
  const img = x.createImageData(N, N), d = img.data; const f = fbm(N, N, rnd, [[32, 0.6], [8, 0.4]]);
  for (let i = 0; i < N * N; i++) { const n = f[i]; d[i * 4] = 40 + n * 30; d[i * 4 + 1] = 70 + n * 35; d[i * 4 + 2] = 72 + n * 30; d[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); return toTex(c);
}
export function makeConcrete() {
  const N = 128, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(81);
  const img = x.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = 170 + (rnd() - 0.5) * 30; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v - 4; d[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); return toTex(c);
}
// Pintura vial desgastada (blanco con ruido, en alpha)
export function makeMarkings() {
  const N = 128, c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(91);
  const img = x.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const a = rnd() < 0.12 ? 90 + rnd() * 80 : 225 + rnd() * 30; d[i * 4] = 255; d[i * 4 + 1] = 255; d[i * 4 + 2] = 255; d[i * 4 + 3] = a; }
  x.putImageData(img, 0, 0); return toTex(c, { srgb: false });
}
// Mancha de luz radial (charcos de luz de faroles y faros)
export function makeGlow(size = 128, falloff = 2.2) {
  const c = canvas(size), x = c.getContext('2d'); const img = x.createImageData(size, size), d = img.data;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (i + 0.5) / size * 2 - 1, dy = (j + 0.5) / size * 2 - 1; const r = Math.min(1, Math.hypot(dx, dy));
    const a = Math.pow(1 - r, falloff); const k = (j * size + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0); return toTex(c, { srgb: false, repeat: false });
}
export function makeSmoke() {
  const s = 64, c = canvas(s), x = c.getContext('2d'); const g = x.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, s, s); return toTex(c, { srgb: false, repeat: false });
}

// Veredas "de a pedazos": en Argentina cada frentista hace su vereda. Atlas 2×2 con los tipos de la
// normativa del centro de Tucumán: baldosa de 9 panes (gris y beige), vainillas y granito lavado.
export function makeSidewalkAtlas() {
  const N = 1024, Q = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const rnd = mulberry32(17);
  const noise = (x0, y0, w, h, a) => { const img = x.getImageData(x0, y0, w, h), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * a; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(img, x0, y0); };
  const panes = (ox, oy, base) => {
    const T = Q / 4; x.fillStyle = '#8a857d'; x.fillRect(ox, oy, Q, Q);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = Math.floor((rnd() - 0.5) * 16); const b = base.map(k => k + v);
      x.fillStyle = `rgb(${b[0]},${b[1]},${b[2]})`; x.fillRect(ox + i * T + 2, oy + j * T + 2, T - 4, T - 4);
      for (let a = 0; a < 3; a++) for (let q = 0; q < 3; q++) {
        const cx = ox + i * T + (a + 0.5) * T / 3, cy = oy + j * T + (q + 0.5) * T / 3, r = T / 3 * 0.36;
        const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.15); g.addColorStop(0, `rgb(${b[0] + 20},${b[1] + 20},${b[2] + 20})`); g.addColorStop(0.75, `rgb(${b[0]},${b[1]},${b[2]})`); g.addColorStop(1, `rgb(${b[0] - 26},${b[1] - 26},${b[2] - 26})`);
        x.fillStyle = g; x.fillRect(cx - T / 6 + 3, cy - T / 6 + 3, T / 3 - 6, T / 3 - 6);
      }
      if (rnd() < 0.15) { x.fillStyle = `rgba(60,55,50,${0.1 + rnd() * 0.15})`; x.beginPath(); x.ellipse(ox + i * T + rnd() * T, oy + j * T + rnd() * T, 8 + rnd() * 18, 6 + rnd() * 12, rnd() * 3, 0, 7); x.fill(); }
    }
    noise(ox, oy, Q, Q, 14);
  };
  const vainillas = (ox, oy) => {
    x.fillStyle = '#9b927f'; x.fillRect(ox, oy, Q, Q); const T = Q / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const v = Math.floor((rnd() - 0.5) * 14); x.fillStyle = `rgb(${196 + v},${184 + v},${160 + v})`; x.fillRect(ox + i * T + 2, oy + j * T + 2, T - 4, T - 4);
      for (let k = 1; k < 8; k++) { const vert = (i + j) % 2 === 0; x.fillStyle = 'rgba(90,80,65,0.45)'; if (vert) x.fillRect(ox + i * T + k * T / 8 - 1, oy + j * T + 6, 3, T - 12); else x.fillRect(ox + i * T + 6, oy + j * T + k * T / 8 - 1, T - 12, 3); }
    }
    noise(ox, oy, Q, Q, 12);
  };
  const granito = (ox, oy) => {
    x.fillStyle = '#7d7a74'; x.fillRect(ox, oy, Q, Q); const T = Q / 4;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = Math.floor((rnd() - 0.5) * 12); x.fillStyle = `rgb(${170 + v},${166 + v},${158 + v})`; x.fillRect(ox + i * T + 2, oy + j * T + 2, T - 4, T - 4); }
    for (let k = 0; k < 9000; k++) { const g = rnd(); x.fillStyle = g < 0.4 ? 'rgba(60,58,55,0.55)' : g < 0.7 ? 'rgba(235,232,225,0.6)' : 'rgba(150,120,95,0.45)'; x.fillRect(ox + rnd() * Q, oy + rnd() * Q, 2 + rnd() * 3, 2 + rnd() * 3); }
  };
  panes(0, 0, [178, 172, 162]); panes(Q, 0, [190, 176, 150]); vainillas(0, Q); granito(Q, Q);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

// Solados de plaza (texturas de 2 m × 2 m salvo que se indique)
export function makePlazaPavings() {
  const out = {};
  const px = (N, fn, seed) => { const c = canvas(N), x = c.getContext('2d'); const rnd = mulberry32(seed); fn(x, N, rnd); return toTex(c); };
  const grain = (x, N, rnd, amt, n = N * N / 3) => { const img = x.getImageData(0, 0, N, N), d = img.data; for (let i = 0; i < d.length; i += 4) { const v = (rnd() - 0.5) * amt; d[i] += v; d[i + 1] += v; d[i + 2] += v; } x.putImageData(img, 0, 0); void n; };
  // polvo de ladrillo: senderos rojizos de tierra apisonada (muy típicos en plazas argentinas)
  out.ladrillo = px(512, (x, N, rnd) => {
    const f = fbm(N, N, rnd, [[128, 0.45], [32, 0.3], [8, 0.25]]); const img = x.createImageData(N, N), d = img.data;
    for (let i = 0; i < N * N; i++) { const n = f[i], g = rnd(); d[i * 4] = 150 + n * 40 + g * 22; d[i * 4 + 1] = 78 + n * 22 + g * 14; d[i * 4 + 2] = 58 + n * 14 + g * 10; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < 1600; i++) { x.fillStyle = rnd() < 0.5 ? 'rgba(90,50,35,0.35)' : 'rgba(220,160,120,0.25)'; x.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 3, 1 + rnd() * 3); }
  }, 71);
  // baldosa roja (cerámica cuadrada 30 cm con junta clara)
  out.baldosa = px(512, (x, N, rnd) => {
    x.fillStyle = '#b9aa98'; x.fillRect(0, 0, N, N); const T = N / 6.67;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const v = (rnd() - 0.5) * 22; x.fillStyle = `rgb(${160 + v},${82 + v * 0.6},${62 + v * 0.5})`; x.fillRect(i * T + 2, j * T + 2, T - 4, T - 4); }
    grain(x, N, rnd, 16);
  }, 72);
  // granito gris en losas 60 × 40 con trabas
  out.granito = px(512, (x, N, rnd) => {
    x.fillStyle = '#6d6c69'; x.fillRect(0, 0, N, N); const W = N / 3.33, H = N / 5;
    for (let j = 0; j < 6; j++) for (let i = -1; i < 5; i++) { const ox = (j % 2) * W / 2; const v = (rnd() - 0.5) * 18; x.fillStyle = `rgb(${150 + v},${148 + v},${143 + v})`; x.fillRect(i * W + ox + 2, j * H + 2, W - 4, H - 4); }
    for (let k = 0; k < 12000; k++) { const g = rnd(); x.fillStyle = g < 0.45 ? 'rgba(40,40,42,0.5)' : g < 0.8 ? 'rgba(235,232,228,0.45)' : 'rgba(150,110,100,0.4)'; x.fillRect(rnd() * N, rnd() * N, 1.5, 1.5); }
  }, 73);
  // pórfido: adoquines irregulares chicos gris-rojizos en abanico
  out.porfido = px(512, (x, N, rnd) => {
    x.fillStyle = '#4c4440'; x.fillRect(0, 0, N, N); const S = N / 20;
    for (let j = 0; j < 22; j++) for (let i = 0; i < 22; i++) {
      const cx = i * S + (j % 2) * S / 2 + (rnd() - 0.5) * 4, cy = j * S + (rnd() - 0.5) * 4, v = (rnd() - 0.5) * 30, r = 118 + v + rnd() * 20;
      x.fillStyle = `rgb(${r},${100 + v},${92 + v})`; x.beginPath(); x.moveTo(cx - S * 0.45, cy - S * 0.4); x.lineTo(cx + S * 0.42, cy - S * 0.46); x.lineTo(cx + S * 0.46, cy + S * 0.4); x.lineTo(cx - S * 0.4, cy + S * 0.44); x.closePath(); x.fill();
    }
    grain(x, N, rnd, 14);
  }, 74);
  // tierra de cantero (bajo árboles densos, sin césped)
  out.tierra = px(256, (x, N, rnd) => {
    const f = fbm(N, N, rnd, [[64, 0.5], [16, 0.3], [4, 0.2]]); const img = x.createImageData(N, N), d = img.data;
    for (let i = 0; i < N * N; i++) { const n = f[i], g = rnd(); d[i * 4] = 104 + n * 30 + g * 16; d[i * 4 + 1] = 86 + n * 24 + g * 12; d[i * 4 + 2] = 62 + n * 16 + g * 10; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0); for (let i = 0; i < 900; i++) { x.fillStyle = rnd() < 0.6 ? 'rgba(70,90,40,0.5)' : 'rgba(140,110,60,0.5)'; x.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 2, 1 + rnd() * 2); }
  }, 75);
  return out;
}
