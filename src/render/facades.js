// Atlas procedural de fachadas v2 (sin imágenes externas: funciona con file://).
// 8 estilos (columnas) × 4 filas: 0-1 planta baja (variantes A/B), 2-3 pisos altos (A/B).
// Texturas: albedo (RGB), máscara (R = vidrio, G = pared teñible, B = cartel luminoso) y normal map
// calculado desde un mapa de alturas (marcos, alféizares, balcones, cornisas y ladrillos con relieve).
// Estilos: 0 colonial, 1 comercial+vivienda, 2 departamentos, 3 oficinas vidriadas, 4 casa baja,
//          5 institucional, 6 ladrillo visto, 7 piedra/revoque noble
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

export const ATLAS_COLS = 8, ATLAS_ROWS = 4;
const S = 320; // px por celda

const WALL = '#d9d6d0', WALL_M = [0, 255, 0], FIX_M = [0, 0, 0], GLASS_M = [255, 0, 0], SIGN_M = [0, 0, 255];
const H_WALL = 128;

class Cell {
  constructor(ca, cm, chh, x0, y0, rnd) { this.a = ca; this.m = cm; this.h = chh; this.x0 = x0; this.y0 = y0; this.rnd = rnd; }
  // coordenadas relativas a la celda (0..1), y hacia abajo como en canvas
  X(v) { return this.x0 + v * S; } Y(v) { return this.y0 + v * S; }
  rect(x, y, w, h, col, mask, height) {
    const X = this.X(x), Y = this.Y(y), W = w * S, H = h * S;
    if (col) { this.a.fillStyle = col; this.a.fillRect(X, Y, W, H); }
    if (mask) { this.m.fillStyle = `rgb(${mask[0]},${mask[1]},${mask[2]})`; this.m.fillRect(X, Y, W, H); }
    if (height != null) { this.h.fillStyle = `rgb(${height},${height},${height})`; this.h.fillRect(X, Y, W, H); }
  }
  grad(x, y, w, h, stops, mask, height) {
    const X = this.X(x), Y = this.Y(y), W = w * S, H = h * S;
    const g = this.a.createLinearGradient(0, Y, 0, Y + H); for (const [t, c] of stops) g.addColorStop(t, c); this.a.fillStyle = g; this.a.fillRect(X, Y, W, H);
    if (mask) { this.m.fillStyle = `rgb(${mask[0]},${mask[1]},${mask[2]})`; this.m.fillRect(X, Y, W, H); }
    if (height != null) { this.h.fillStyle = `rgb(${height},${height},${height})`; this.h.fillRect(X, Y, W, H); }
  }
  arch(x, y, w, h, col, mask, height) {
    const draw = (c) => { c.beginPath(); const r = w / 2 * S; c.moveTo(this.X(x), this.Y(y + h)); c.lineTo(this.X(x), this.Y(y) + r); c.arc(this.X(x) + r, this.Y(y) + r, r, Math.PI, 0); c.lineTo(this.X(x + w), this.Y(y + h)); c.closePath(); };
    if (col) { draw(this.a); this.a.fillStyle = col; this.a.fill(); }
    if (mask) { draw(this.m); this.m.fillStyle = `rgb(${mask[0]},${mask[1]},${mask[2]})`; this.m.fill(); }
    if (height != null) { draw(this.h); this.h.fillStyle = `rgb(${height},${height},${height})`; this.h.fill(); }
  }
  noise(amt) { const img = this.a.getImageData(this.x0, this.y0, S, S), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (this.rnd() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } this.a.putImageData(img, this.x0, this.y0); }
  // ---- piezas
  glass(x, y, w, h, tone = 0, arched = false) {
    const t = [['#5a7282', '#28363f'], ['#6d8fa1', '#2b4552'], ['#73958b', '#2c4a43']][tone];
    if (arched) this.arch(x, y, w, h, t[1], GLASS_M, 40); else this.rect(x, y, w, h, null, GLASS_M, 40);
    if (!arched) this.grad(x, y, w, h, [[0, t[0]], [1, t[1]]]);
    else { this.a.save(); this.a.globalAlpha = 0.6; this.arch(x, y, w, h * 0.45, t[0]); this.a.restore(); }
    // reflejo diagonal y sombra de mocheta (profundidad)
    this.rect(x + w * 0.1, y + h * 0.06, w * 0.08, h * 0.55, 'rgba(255,255,255,0.10)');
    this.rect(x, y, w, 0.035, 'rgba(0,0,0,0.35)'); this.rect(x, y, 0.025, h, 'rgba(0,0,0,0.25)');
  }
  frame(x, y, w, h, col, t = 0.018, height = 160) { this.rect(x, y, w, t, col, FIX_M, height); this.rect(x, y + h - t, w, t, col, FIX_M, height); this.rect(x, y, t, h, col, FIX_M, height); this.rect(x + w - t, y, t, h, col, FIX_M, height); }
  mullions(x, y, w, h, col, nx = 2, ny = 1) { for (let i = 1; i < nx; i++) this.rect(x + w * i / nx - 0.006, y, 0.012, h, col, FIX_M, 150); for (let j = 1; j <= ny; j++) this.rect(x, y + h * j / (ny + 1) - 0.006, w, 0.012, col, FIX_M, 150); }
  sill(x, y, w, col = '#e8e4dc') { this.rect(x - 0.02, y, w + 0.04, 0.025, col, WALL_M, 200); this.rect(x - 0.02, y + 0.025, w + 0.04, 0.012, 'rgba(0,0,0,0.3)'); }
  lintel(x, y, w, col = '#e8e4dc') { this.rect(x - 0.03, y - 0.03, w + 0.06, 0.03, col, WALL_M, 190); }
  persiana(x, y, w, h, col = '#c9c5bb') { this.rect(x, y, w, h, col, FIX_M, 120); for (let yy = 0.012; yy < h; yy += 0.016) this.rect(x, y + yy, w, 0.004, 'rgba(0,0,0,0.16)', null, 100); }
  railing(x, y, w, h, col = '#242424') { this.rect(x, y, w, 0.012, col, FIX_M, 230); this.rect(x, y + h - 0.01, w, 0.01, col, FIX_M, 230); for (let xx = 0.01; xx < w; xx += 0.022) this.rect(x + xx, y, 0.006, h, col, FIX_M, 225); }
  balconySlab(x, y, w, col = '#e3e0d8') { this.rect(x, y, w, 0.03, col, WALL_M, 235); this.rect(x, y + 0.03, w, 0.025, 'rgba(0,0,0,0.28)'); }
  ac(x, y) { this.rect(x, y, 0.11, 0.07, '#e6e6e2', FIX_M, 215); this.rect(x + 0.01, y + 0.01, 0.06, 0.05, '#8f8f8b', FIX_M, 200); for (let i = 0; i < 4; i++) this.rect(x + 0.01, y + 0.016 + i * 0.011, 0.06, 0.003, '#666', FIX_M, 190); this.rect(x + 0.02, y + 0.07, 0.07, 0.008, 'rgba(0,0,0,0.3)'); }
  cornice(y, h = 0.05, col = '#e6e2da') { this.rect(0, y, 1, h, col, WALL_M, 215); this.rect(0, y, 1, h * 0.3, 'rgba(255,255,255,0.22)', null, 235); this.grad(0, y + h, 1, 0.05, [[0, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]); }
  pilaster(x, w = 0.05, col = '#cfccc6') { this.rect(x, 0, w, 1, col, WALL_M, 170); this.rect(x + w - 0.008, 0, 0.008, 1, 'rgba(0,0,0,0.12)'); }
  sign(x, y, w, h) {
    const cols = ['#c8102e', '#0a5cad', '#f2c300', '#1d8a3a', '#e35205', '#6a1b9a', '#111111', '#f4f4f4', '#00838f'];
    const c = cols[Math.floor(this.rnd() * cols.length)]; this.rect(x, y, w, h, c, SIGN_M, 175);
    const tc = (c === '#f4f4f4' || c === '#f2c300') ? '#222' : '#fff'; let xx = x + 0.03;
    while (xx < x + w - 0.06) { const lw = 0.02 + this.rnd() * 0.05; this.rect(xx, y + h * 0.3, lw, h * 0.4, tc, SIGN_M); xx += lw + 0.012 + this.rnd() * 0.02; }
  }
  awning(x, y, w, h) { // toldo a rayas con sombra
    const c1 = ['#b3261e', '#1f5fa8', '#2e7d32', '#e0a100', '#6a4a3a'][Math.floor(this.rnd() * 5)];
    for (let i = 0; i < 10; i++) this.rect(x + w * i / 10, y, w / 10, h, i % 2 ? '#efeae0' : c1, FIX_M, 245);
    this.grad(x, y, w, h, [[0, 'rgba(255,255,255,0.12)'], [1, 'rgba(0,0,0,0.28)']]);
    this.grad(x, y + h, w, 0.08, [[0, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]);
  }
  dirt() { this.grad(0, 0.86, 1, 0.14, [[0, 'rgba(40,35,30,0)'], [1, 'rgba(40,35,30,0.28)']]); for (let i = 0; i < 3; i++) this.rect(this.rnd(), this.rnd() * 0.4, 0.008 + this.rnd() * 0.01, 0.15 + this.rnd() * 0.3, 'rgba(50,45,40,0.06)'); }
  bricks(x, y, w, h) {
    this.rect(x, y, w, h, '#8f5a44', FIX_M, 100);
    const bh = 0.028, bw = 0.082;
    for (let r = 0, yy = y; yy < y + h; r++, yy += bh) { const off = (r % 2) * bw / 2; for (let xx = x - off; xx < x + w; xx += bw) { const v = Math.floor(this.rnd() * 26) - 13; const x1 = Math.max(x, xx) + 0.003, ww = Math.min(bw - 0.006, x + w - x1); if (ww > 0) this.rect(x1, yy + 0.003, ww, bh - 0.006, `rgb(${156 + v},${95 + v * 0.6},${70 + v * 0.4})`, null, 140); } }
  }
}

function paintStyle(style, row, C) {
  const ground = row < 2, variant = row % 2, r = C.rnd;
  C.rect(0, 0, 1, 1, WALL, WALL_M, H_WALL); C.noise(12);
  switch (style) {
    case 0: { // colonial / italianizante: pilastras, cornisa, rejas y postigos, portones de madera
      C.pilaster(0, 0.045, '#cfccc6'); C.pilaster(0.955, 0.045, '#cfccc6'); C.cornice(0.0, 0.05, '#e6e3dd');
      if (ground) {
        C.rect(0, 0.9, 1, 0.1, '#b9b3a8', WALL_M, 150);
        if (!variant) { C.frame(0.25, 0.16, 0.5, 0.64, '#6a5238', 0.03, 165); C.glass(0.28, 0.19, 0.44, 0.58); for (let i = 1; i < 6; i++) C.rect(0.25 + i * 0.5 / 6, 0.16, 0.012, 0.64, '#1d1d1d', FIX_M, 210); C.rect(0.25, 0.46, 0.5, 0.012, '#1d1d1d', FIX_M, 210); C.sill(0.23, 0.8); C.lintel(0.24, 0.16); }
        else { C.arch(0.22, 0.12, 0.56, 0.78, '#3b2616', FIX_M, 60); C.arch(0.25, 0.15, 0.5, 0.75, '#6b4a2e', FIX_M, 110); C.rect(0.495, 0.3, 0.012, 0.6, '#3b2616', FIX_M, 90); for (let k = 0; k < 3; k++) { C.rect(0.29, 0.34 + k * 0.17, 0.17, 0.13, 'rgba(0,0,0,0.12)', null, 125); C.rect(0.54, 0.34 + k * 0.17, 0.17, 0.13, 'rgba(0,0,0,0.12)', null, 125); } C.glass(0.3, 0.17, 0.4, 0.12, 0, true); }
      } else {
        C.frame(0.3, 0.14, 0.4, 0.62, '#f0eee8', 0.025, 170); C.glass(0.325, 0.165, 0.35, 0.57); C.mullions(0.325, 0.165, 0.35, 0.57, '#f0eee8', 2, 1);
        C.rect(0.2, 0.14, 0.09, 0.62, '#56684f', FIX_M, 150); C.rect(0.71, 0.14, 0.09, 0.62, '#56684f', FIX_M, 150); for (let yy = 0.16; yy < 0.74; yy += 0.03) { C.rect(0.2, yy, 0.09, 0.006, 'rgba(0,0,0,0.2)'); C.rect(0.71, yy, 0.09, 0.006, 'rgba(0,0,0,0.2)'); }
        C.rect(0.27, 0.09, 0.46, 0.04, '#ebe8e2', WALL_M, 200);
        if (!variant) { C.balconySlab(0.18, 0.78, 0.64); C.railing(0.2, 0.64, 0.6, 0.14); } else C.sill(0.28, 0.77);
      }
      C.dirt(); break;
    }
    case 1: { // comercial en PB (vidriera, persiana, carteles, toldos) + vivienda arriba
      if (ground) {
        C.rect(0, 0, 1, 0.16, '#cfcac2', WALL_M, 150); C.sign(0.03, 0.03, 0.94, 0.11);
        if (!variant) { C.frame(0.03, 0.17, 0.94, 0.76, '#7c7c7a', 0.02, 170); C.glass(0.05, 0.19, 0.9, 0.72, 1); C.mullions(0.05, 0.19, 0.9, 0.72, '#7c7c7a', 3, 1); C.rect(0.08, 0.6, 0.3, 0.28, 'rgba(230,190,120,0.25)'); if (r() < 0.6) C.awning(0.02, 0.16, 0.96, 0.1); }
        else { C.persiana(0.04, 0.18, 0.92, 0.62, '#a9a8a2'); C.frame(0.04, 0.18, 0.92, 0.74, '#6d6d6b', 0.015, 165); C.glass(0.04, 0.8, 0.92, 0.12, 1); C.rect(0.12, 0.34, 0.2, 0.06, 'rgba(30,30,30,0.3)'); C.rect(0.46, 0.44, 0.28, 0.05, 'rgba(150,40,90,0.3)'); }
        C.rect(0, 0.95, 1, 0.05, '#8e8a84', FIX_M, 150);
      } else {
        C.frame(0.2, 0.14, 0.6, 0.46, '#c9c9c6', 0.02, 165); C.glass(0.22, 0.16, 0.56, 0.42); C.mullions(0.22, 0.16, 0.56, 0.42, '#c9c9c6', 2, 0);
        C.persiana(0.22, 0.16, 0.56, variant ? 0.24 : 0.12, '#cfcfc9'); C.lintel(0.19, 0.14, '#e2ded6');
        C.balconySlab(0.12, 0.62, 0.76);
        if (!variant) C.railing(0.13, 0.5, 0.74, 0.12); else C.ac(0.6, 0.7);
      }
      C.dirt(); break;
    }
    case 2: { // departamentos modernos: losas marcadas, balcones con baranda de vidrio, splits
      if (ground) {
        C.rect(0, 0, 1, 1, '#b7b5b0', WALL_M, 140); C.rect(0, 0, 1, 0.07, '#e0dfdb', WALL_M, 190);
        if (!variant) { C.frame(0.06, 0.12, 0.88, 0.82, '#303030', 0.018, 165); C.glass(0.08, 0.14, 0.84, 0.78, 1); C.mullions(0.08, 0.14, 0.84, 0.78, '#303030', 2, 0); }
        else { C.rect(0.06, 0.2, 0.88, 0.74, '#5f5f5f', FIX_M, 80); for (let y = 0.22; y < 0.94; y += 0.035) C.rect(0.06, y, 0.88, 0.008, '#4a4a4a', FIX_M, 70); }
      } else {
        C.rect(0, 0.9, 1, 0.1, '#f1f0ec', WALL_M, 220); C.rect(0, 0.9, 1, 0.012, 'rgba(255,255,255,0.4)', null, 230);
        if (!variant) { C.frame(0.05, 0.06, 0.9, 0.8, '#2e2e2e', 0.012, 160); C.glass(0.06, 0.07, 0.88, 0.78, 1); C.mullions(0.06, 0.07, 0.88, 0.78, '#2e2e2e', 3, 0); C.rect(0.03, 0.66, 0.94, 0.22, 'rgba(160,190,200,0.4)', GLASS_M, 200); C.rect(0.03, 0.655, 0.94, 0.012, '#9aa', FIX_M, 215); }
        else { C.frame(0.07, 0.12, 0.34, 0.46, '#2e2e2e', 0.012, 160); C.glass(0.08, 0.13, 0.32, 0.44); C.frame(0.53, 0.12, 0.34, 0.46, '#2e2e2e', 0.012, 160); C.glass(0.54, 0.13, 0.32, 0.44); C.ac(0.42, 0.62); }
      }
      break;
    }
    case 3: { // oficinas: muro cortina con montantes y antepechos
      C.rect(0, 0, 1, 1, '#9aa3a8', WALL_M, 140);
      if (ground) { C.glass(0.02, 0.07, 0.96, 0.93, 2); C.rect(0, 0, 1, 0.07, '#6d7478', FIX_M, 200); C.rect(0.48, 0.07, 0.04, 0.93, '#444', FIX_M, 170); }
      else { C.glass(0.012, 0.012, 0.976, 0.84, 2 - variant); C.rect(0, 0.86, 1, 0.14, variant ? '#3f5560' : '#4a5d58', [60, 0, 0], 150); for (const x of [0, 0.494, 0.988]) C.rect(x, 0, 0.012, 1, '#2d3438', FIX_M, 180); C.rect(0, 0, 1, 0.012, '#2d3438', FIX_M, 180); }
      break;
    }
    case 4: { // casa baja: rejas, puerta de madera, persianas, zócalo
      C.rect(0, 0.9, 1, 0.1, '#a9a399', WALL_M, 150);
      if (ground) {
        if (!variant) { C.frame(0.21, 0.21, 0.38, 0.38, '#f0efe9', 0.02, 170); C.glass(0.23, 0.23, 0.34, 0.34); for (let i = 1; i < 6; i++) C.rect(0.21 + i * 0.38 / 6, 0.2, 0.01, 0.4, '#262626', FIX_M, 215); C.sill(0.19, 0.6); C.rect(0.66, 0.2, 0.26, 0.7, '#8a6a48', FIX_M, 110); C.frame(0.66, 0.2, 0.26, 0.7, '#5a3f28', 0.012, 150); }
        else { C.rect(0.08, 0.14, 0.34, 0.76, '#7b5a3a', FIX_M, 110); C.frame(0.08, 0.14, 0.34, 0.76, '#5a3f28', 0.014, 150); C.rect(0.36, 0.5, 0.025, 0.025, '#d9b44a', FIX_M, 200); C.frame(0.5, 0.24, 0.26, 0.28, '#eee', 0.018, 170); C.glass(0.515, 0.255, 0.23, 0.25); C.persiana(0.515, 0.255, 0.23, 0.1, '#d6d3cb'); }
      } else { C.frame(0.26, 0.2, 0.44, 0.4, '#efefe9', 0.02, 170); C.glass(0.28, 0.22, 0.4, 0.36); C.persiana(0.28, 0.22, 0.4, 0.18, '#d6d3cb'); C.sill(0.25, 0.6); }
      C.dirt(); break;
    }
    case 5: { // institucional: ventanales regulares, bandas
      C.rect(0, 0, 1, 0.06, '#cbc8c1', WALL_M, 190);
      C.frame(0.08, 0.12, 0.84, ground ? 0.62 : 0.56, '#e9e7e2', 0.018, 170); C.glass(0.095, 0.135, 0.81, ground ? 0.59 : 0.53); C.mullions(0.095, 0.135, 0.81, ground ? 0.59 : 0.53, '#e9e7e2', 3, 1);
      C.sill(0.07, ground ? 0.75 : 0.69, '#e9e7e2');
      if (ground && variant) { C.rect(0.3, 0.42, 0.4, 0.58, '#454a4f', FIX_M, 90); C.glass(0.33, 0.45, 0.34, 0.55, 1); }
      C.dirt(); break;
    }
    case 6: { // ladrillo visto con losas de hormigón
      C.bricks(0, 0, 1, 1); C.rect(0, 0, 1, 0.05, '#d8d5ce', WALL_M, 200);
      if (ground) {
        if (!variant) { C.rect(0.14, 0.2, 0.38, 0.8, '#3f3f3f', FIX_M, 90); C.glass(0.17, 0.23, 0.32, 0.3); }
        else { C.frame(0.2, 0.2, 0.46, 0.4, '#eeeeea', 0.018, 170); C.glass(0.22, 0.22, 0.42, 0.36); C.sill(0.19, 0.6, '#d8d5ce'); }
      } else {
        C.frame(0.18, 0.14, 0.5, 0.44, '#f1f1ec', 0.02, 170); C.glass(0.2, 0.16, 0.46, 0.4); C.mullions(0.2, 0.16, 0.46, 0.4, '#f1f1ec', 2, 0);
        C.persiana(0.2, 0.16, 0.46, variant ? 0.2 : 0.1, '#e2dfd8'); C.balconySlab(0.14, 0.6, 0.58, '#d8d5ce'); if (variant) C.ac(0.55, 0.65);
      }
      break;
    }
    default: { // 7: piedra / revoque noble (almohadillado, arcos)
      C.rect(0, 0, 1, 1, '#e2dccf', WALL_M, 132); C.noise(8);
      for (let y = 0; y < 1; y += 0.1) C.rect(0, y, 1, 0.006, 'rgba(0,0,0,0.08)', null, 110);
      C.pilaster(0, 0.055, '#d3cdc0'); C.pilaster(0.945, 0.055, '#d3cdc0');
      if (!ground || !variant) { C.arch(0.3, 0.2, 0.4, 0.58, '#d6d0c2', WALL_M, 160); C.glass(0.33, 0.24, 0.34, 0.52, 0, true); C.sill(0.3, 0.78, '#e8e2d4'); C.rect(0.47, 0.17, 0.06, 0.06, '#e8e2d4', WALL_M, 200); }
      else { C.arch(0.25, 0.2, 0.5, 0.8, '#4e3420', FIX_M, 80); C.arch(0.28, 0.23, 0.44, 0.77, '#6b4a2e', FIX_M, 110); }
      break;
    }
  }
}

function heightToNormal(hc, W, H, strength = 2.5) {
  const hd = hc.getContext('2d').getImageData(0, 0, W, H).data;
  const nc = document.createElement('canvas'); nc.width = W; nc.height = H; const nx = nc.getContext('2d'); const out = nx.createImageData(W, H), o = out.data;
  const g = (x, y) => hd[((y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (g(x + 1, y) - g(x - 1, y)) * strength, dy = (g(x, y + 1) - g(x, y - 1)) * strength;
    let a = -dx, b = dy, c = 1; const L = Math.sqrt(a * a + b * b + c * c); a /= L; b /= L; c /= L;
    const k = (y * W + x) * 4; o[k] = (a * 0.5 + 0.5) * 255; o[k + 1] = (b * 0.5 + 0.5) * 255; o[k + 2] = (c * 0.5 + 0.5) * 255; o[k + 3] = 255;
  }
  nx.putImageData(out, 0, 0); return nc;
}

export function buildFacadeAtlas() {
  const W = ATLAS_COLS * S, H = ATLAS_ROWS * S;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const ca = mk(), cm = mk(), ch = mk();
  const xa = ca.getContext('2d', { willReadFrequently: true }), xm = cm.getContext('2d'), xh = ch.getContext('2d', { willReadFrequently: true });
  xm.fillStyle = '#000'; xm.fillRect(0, 0, W, H); xh.fillStyle = `rgb(${H_WALL},${H_WALL},${H_WALL})`; xh.fillRect(0, 0, W, H);
  for (let s = 0; s < ATLAS_COLS; s++) for (let r = 0; r < ATLAS_ROWS; r++) {
    const C = new Cell(xa, xm, xh, s * S, r * S, mulberry32(1000 + s * 17 + r * 131));
    paintStyle(s, r, C);
  }
  const nc = heightToNormal(ch, W, H, 3.0);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
  return { albedo: tex(ca, true), mask: tex(cm, false), normal: tex(nc, false), canvas: ca, maskCanvas: cm, heightCanvas: ch };
}

// Módulos FOTOGRÁFICOS reales (tools/raw/facademods → dist/facade-data.js, window.TUC_FACADE_MODS): reemplazan celdas del
// atlas procedural. Cada módulo = un vano × un piso rectificado de una foto; la máscara sale de los rectángulos declarados
// (vidrio / marcos / cartel) y el relieve del normal map, de esos rectángulos más el detalle fino de la foto.
// En los estilos de revoque la pared de la foto se neutraliza al color base para que el tinte por edificio siga funcionando.
export function applyPhotoModules(atlas, mods = (typeof window !== 'undefined' && window.TUC_FACADE_MODS) || null) {
  if (!mods || !atlas.maskCanvas) return Promise.resolve(0);
  const ids = Object.keys(mods).filter(k => /^s[0-7]_[0-3]$/.test(k) && mods[k] && mods[k].img);
  if (!ids.length) return Promise.resolve(0);
  const load = (url) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  return Promise.all(ids.map(id => load(mods[id].img).then(im => [id, im]))).then(list => {
    const xa = atlas.canvas.getContext('2d', { willReadFrequently: true }), xm = atlas.maskCanvas.getContext('2d'), xh = atlas.heightCanvas.getContext('2d', { willReadFrequently: true });
    const base = [217, 214, 208]; let n = 0;
    for (const [id, im] of list) {
      if (!im) continue;
      const st = +id[1], row = +id[3], M = mods[id], X0 = st * S, Y0 = row * S;
      xa.drawImage(im, X0, Y0, S, S);
      const A = xa.getImageData(X0, Y0, S, S), d = A.data, MK = xm.getImageData(X0, Y0, S, S), md = MK.data, HH = xh.getImageData(X0, Y0, S, S), hd = HH.data;
      const inR = (rs, u, v) => { if (rs) for (const q of rs) if (u >= q[0] && u < q[0] + q[2] && v >= q[1] && v < q[1] + q[3]) return true; return false; };
      const tint = !M.wall || M.wall === 'plaster';
      const cls = new Uint8Array(S * S), lum = new Float32Array(S * S); let sr = 0, sg = 0, sb = 0, sn = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x + 0.5) / S, v = (y + 0.5) / S, i = y * S + x, k = i * 4;
        const c = (st === 1 && row < 2 && inR(M.sign, u, v)) ? 3 : inR(M.glass, u, v) ? 1 : inR(M.frame, u, v) ? 2 : 0; cls[i] = c;
        lum[i] = (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255;
        if (c === 0) { sr += d[k]; sg += d[k + 1]; sb += d[k + 2]; sn++; }
      }
      // paso bajo (caja 9×9 con imagen integral) para separar el detalle fino (juntas, molduras, grano) del sombreado general
      const I = new Float64Array((S + 1) * (S + 1));
      for (let y = 0; y < S; y++) { let acc = 0; for (let x = 0; x < S; x++) { acc += lum[y * S + x]; I[(y + 1) * (S + 1) + x + 1] = I[y * (S + 1) + x + 1] + acc; } }
      const R = 4, box = (x, y) => { const x0 = Math.max(0, x - R), x1 = Math.min(S, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(S, y + R + 1); return (I[y1 * (S + 1) + x1] - I[y0 * (S + 1) + x1] - I[y1 * (S + 1) + x0] + I[y0 * (S + 1) + x0]) / ((x1 - x0) * (y1 - y0)); };
      const kr = sn ? base[0] / (sr / sn) : 1, kg = sn ? base[1] / (sg / sn) : 1, kb = sn ? base[2] / (sb / sn) : 1;
      // vidrio: el shader ya le suma el reflejo del cielo, así que los reflejos claros de la foto (cielo celeste, nubes)
      // se oscurecen y desaturan hasta una luminancia media de ~0,3
      let gl = 0, gn = 0; for (let i = 0; i < S * S; i++) if (cls[i] === 1) { gl += lum[i]; gn++; }
      const gk = gn && gl / gn > 0.3 ? 0.3 / (gl / gn) : 1;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = y * S + x, k = i * 4, c = cls[i], hp = lum[i] - box(x, y);
        if (c === 0 && tint) { d[k] = Math.min(255, d[k] * kr); d[k + 1] = Math.min(255, d[k + 1] * kg); d[k + 2] = Math.min(255, d[k + 2] * kb); }
        else if (c === 1 && gk < 1) { const L = lum[i] * 255; for (let q = 0; q < 3; q++) d[k + q] = (d[k + q] * 0.6 + L * 0.4) * gk; }
        md[k] = c === 1 ? 255 : 0; md[k + 1] = (c === 0 && tint) ? 255 : 0; md[k + 2] = c === 3 ? 255 : 0; md[k + 3] = 255;
        const h = c === 1 ? 40 : c === 2 ? 152 + hp * 90 : c === 3 ? 175 : 128 + hp * 140;
        hd[k] = hd[k + 1] = hd[k + 2] = Math.max(0, Math.min(255, h)); hd[k + 3] = 255;
      }
      xa.putImageData(A, X0, Y0); xm.putImageData(MK, X0, Y0); xh.putImageData(HH, X0, Y0); n++;
    }
    if (n) {
      const nc = heightToNormal(atlas.heightCanvas, atlas.heightCanvas.width, atlas.heightCanvas.height, 3.0);
      atlas.normal.image.getContext('2d').drawImage(nc, 0, 0);
      atlas.albedo.needsUpdate = true; atlas.mask.needsUpdate = true; atlas.normal.needsUpdate = true;
    }
    return n;
  });
}

// Paleta de colores de fachadas por estilo (revoques típicos: blanco, crema, ocre, salmón, gris, pasteles)
export const FACADE_PALETTES = {
  plaster: ['#ece7dc', '#e6dcc6', '#dcc9a0', '#d2b88a', '#dcbba4', '#cfa58f', '#cfcfcb', '#bdbdb8', '#e9dfb8', '#c9d3c2', '#c2cdd6', '#dcc6c3', '#d7c9b4', '#f2efe8', '#bf9a80', '#aeb8a6'],
  modern: ['#f2f2ef', '#e3e1dc', '#d4d0c8', '#bfc1c2', '#a7a9ab', '#e8e2d5', '#cfc6b4', '#dcdcdc'],
  glass: ['#b9c4c9', '#a7b4ba', '#c9ced0', '#9fb0b6'],
  brick: ['#ffffff', '#f3e9e0', '#e8ddd2'],
  stone: ['#e8e0cf', '#efe6d6', '#ddd3bf'],
};

// Carteles de comercios genéricos (sin marcas): 64 carteles de 16:1 en una textura 1024×1024 (2 × 32)
const SIGN_TEXTS = ['FARMACIA', 'KIOSCO', 'PANADERÍA', 'LIBRERÍA', 'ÓPTICA', 'CALZADOS', 'ROTISERÍA', 'HELADERÍA', 'CARNICERÍA', 'VERDULERÍA', 'FERRETERÍA', 'BAZAR',
  'REGALERÍA', 'CERRAJERÍA', 'PELUQUERÍA', 'INDUMENTARIA', 'COTILLÓN', 'TELAS', 'MUEBLERÍA', 'CELULARES', 'ALMACÉN', 'EMPANADAS', 'LOMITOS', 'PIZZERÍA',
  'CAFÉ BAR', 'COMIDAS', 'JUGUETERÍA', 'PERFUMERÍA', 'TIENDA', 'LENCERÍA', 'DEPORTES', 'ELECTRODOMÉSTICOS', 'JOYERÍA', 'RELOJERÍA', 'FOTOCOPIAS', 'VETERINARIA',
  'LAVADERO', 'INFORMÁTICA', 'MAXIKIOSCO', 'SANDWICHERÍA', 'POLLERÍA', 'FIAMBRERÍA', 'DIETÉTICA', 'LIBRERÍA ESCOLAR', 'BIJOUTERIE', 'TODO LIMPIEZA', 'AUTOSERVICIO', 'MERCERÍA',
  'LA ESQUINA', 'DON PEPE', 'EL NORTE', 'CASA NOVEDADES', 'MODA JOVEN', 'ZAPATERÍA', 'PAÑALERA', 'HERBORISTERÍA', 'ARTÍCULOS DEL HOGAR', 'REPUESTOS', 'CONFITERÍA', 'PARRILLA',
  'CERVECERÍA', 'MUNDO CELULAR', 'ÓPTICA CENTRO', 'CASA DE CAMBIO'];
export function buildSignAtlas() {
  const W = 1024, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let sd = 99; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const BG = ['#c8102e', '#0a5cad', '#f2c300', '#1d8a3a', '#e35205', '#6a1b9a', '#151515', '#f4f4f4', '#00838f', '#8b1a1a', '#1c3f7a', '#ffffff', '#2e7d32', '#ff6f00', '#4a148c', '#b71c1c'];
  for (let i = 0; i < 64; i++) {
    const ox = (i % 2) * 512, oy = Math.floor(i / 2) * 32, bg = BG[Math.floor(r() * BG.length)];
    x.fillStyle = bg; x.fillRect(ox, oy, 512, 32);
    const light = bg === '#f4f4f4' || bg === '#ffffff' || bg === '#f2c300';
    x.fillStyle = light ? '#1a1a1a' : '#ffffff'; x.fillRect(ox, oy, 512, 2); x.fillRect(ox, oy + 30, 512, 2);
    if (r() < 0.4) { x.fillStyle = light ? '#c8102e' : '#f2c300'; x.fillRect(ox + 6, oy + 5, 22, 22); }
    x.fillStyle = light ? '#1a1a1a' : '#ffffff'; x.font = `bold ${r() < 0.5 ? 22 : 20}px Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(SIGN_TEXTS[i % SIGN_TEXTS.length], ox + 256 + 10, oy + 17, 440);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
