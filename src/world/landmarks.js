// Edificios emblemáticos modelados sobre su huella real de OSM, a partir de fotos de referencia
// (Wikimedia Commons). Fachadas pintadas por código con relieve (normal maps) + piezas 3D clásicas.
import * as THREE from 'three';
import { Painter, Kit, frame, nearestEdge, walls, flatRoof, facadeMat, matStd, tex, column, solomonic, dome, finial, cross, balusters, pediment, boxUV } from './archkit.js';
import { ringCentroid } from '../core/util.js';

const Y0 = 0.14;
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, s = 20) => new THREE.CylinderGeometry(r1, r0, h, s);
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);

// Lado de la huella que da a la calle con ese nombre (fachada principal): el más adelantado hacia la calle y paralelo a ella
function edgeFacingRoad(map, ring, re) {
  const c = ringCentroid(ring); let best = null, bd = 1e9;
  for (const e of map.edges) {
    if (!re.test(e.name)) continue;
    for (let k = 1; k < e.pts.length; k++) {
      const a = e.pts[k - 1], b = e.pts[k]; const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
      let u = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / L2; u = Math.max(0, Math.min(1, u)); const px = a[0] + u * dx, pz = a[1] + u * dz; const d = Math.hypot(px - c[0], pz - c[1]);
      if (d < bd) { bd = d; best = [px, pz, dx / Math.sqrt(L2), dz / Math.sqrt(L2)]; }
    }
  }
  if (!best) return 0;
  let n = [-best[3], best[2]]; if ((best[0] - c[0]) * n[0] + (best[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
  let bi = 0, bs = -1e9;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) continue;
    const proj = ((a[0] + b[0]) / 2 - c[0]) * n[0] + ((a[1] + b[1]) / 2 - c[1]) * n[1];
    const align = Math.abs(((b[0] - a[0]) * n[0] + (b[1] - a[1]) * n[1]) / L);
    const sc = proj - align * 25 + Math.min(L, 30) * 0.08; if (sc > bs) { bs = sc; bi = i; }
  }
  return bi;
}
function corniceRing(kit, ring, y, h, out, mat, skip = -1) {
  for (let i = 0; i < ring.length; i++) { if (i === skip) continue; const f = frame(ring, i); if (f.L < 0.3) continue; kit.add(box(f.L + out * 2, h, out * 2), mat, f.M(f.L / 2, y + h / 2, 0)); }
}
function balustradeTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 64); x.fillStyle = '#efe6d4'; x.fillRect(0, 0, 256, 9); x.fillRect(0, 56, 256, 8);
  for (let i = 0; i < 8; i++) { const cx = i * 32 + 16; x.beginPath(); x.moveTo(cx - 5, 56); x.quadraticCurveTo(cx - 13, 38, cx - 4, 24); x.lineTo(cx - 5, 12); x.lineTo(cx + 5, 12); x.lineTo(cx + 4, 24); x.quadraticCurveTo(cx + 13, 38, cx + 5, 56); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
function balustradeRing(kit, ring, y, h, mat) {
  for (let i = 0; i < ring.length; i++) {
    const f = frame(ring, i); if (f.L < 1) continue;
    const g = new THREE.PlaneGeometry(f.L, h); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * f.L / 1.2);
    kit.add(g, mat, f.M(f.L / 2, y + h / 2, 0.05));
  }
}
function palm(kit, M, x, z, h = 11) {
  kit.add(cyl(0.32, 0.24, h, 8), M.palmTrunk, T(x, Y0 + h / 2, z));
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; const g = new THREE.ConeGeometry(0.5, 3.8, 4, 1); g.translate(0, 1.9, 0); g.scale(1, 1, 0.22); g.rotateZ(-1.2 - (i % 3) * 0.15); g.rotateY(a); kit.add(g, M.palmLeaf, T(x, Y0 + h - 0.2, z)); }
}
// figura femenina simplificada de mármol (túnica, torso, cabeza, brazo en alto)
function statueFigure(kit, mat, m) {
  const V = (x, y) => new THREE.Vector2(x, y);
  kit.add(new THREE.LatheGeometry([V(0, 0), V(0.62, 0), V(0.5, 0.6), V(0.36, 1.35), V(0.3, 1.7), V(0.34, 2.05), V(0.2, 2.35), V(0.09, 2.45), V(0, 2.46)], 14), mat, m);
  const head = new THREE.SphereGeometry(0.19, 12, 10); head.scale(0.9, 1.1, 0.95); kit.add(head, mat, m.clone().multiply(T(0, 2.66, 0)));
  kit.add(cyl(0.07, 0.06, 0.95, 8), mat, m.clone().multiply(T(0.3, 2.55, 0)).multiply(new THREE.Matrix4().makeRotationZ(-0.25)));
  kit.add(cyl(0.07, 0.06, 0.8, 8), mat, m.clone().multiply(T(-0.34, 1.95, 0.08)).multiply(new THREE.Matrix4().makeRotationZ(0.35)));
}
function argFlag() {
  const fc = document.createElement('canvas'); fc.width = 64; fc.height = 42; const fx = fc.getContext('2d');
  fx.fillStyle = '#74acdf'; fx.fillRect(0, 0, 64, 42); fx.fillStyle = '#fff'; fx.fillRect(0, 14, 64, 14); fx.fillStyle = '#f6b40e'; fx.beginPath(); fx.arc(32, 21, 4, 0, 7); fx.fill();
  const t = new THREE.CanvasTexture(fc); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide });
}

export function buildLandmarks(map) {
  const group = new THREE.Group(); group.name = 'landmarks';
  const replaced = new Set(); const kit = new Kit();
  const M = {
    stone: matStd({ map: tex.stone('#e6dcc6') }), white: matStd({ color: 0xf3f0e8, roughness: 0.7 }), cream: matStd({ color: 0xefe4c8, roughness: 0.75 }),
    beige: matStd({ map: tex.stone('#dccbaa') }), grayStone: matStd({ map: tex.stone('#b9b2a3') }),
    slate: matStd({ map: tex.slate(), roughness: 0.45, metalness: 0.35 }), copper: matStd({ map: tex.copper(), roughness: 0.4, metalness: 0.35 }),
    tiles: matStd({ map: tex.tiles('#5aa6db', '#f1f3f5'), roughness: 0.3 }), tilesLight: matStd({ map: tex.tiles('#86bfe6', '#f4f6f8'), roughness: 0.3 }),
    celeste: matStd({ color: 0xbcdcf2, roughness: 0.8 }), pink: matStd({ color: 0xe9a797, roughness: 0.8 }),
    iron: matStd({ color: 0x1b1d1f, roughness: 0.45, metalness: 0.6 }), marble: matStd({ color: 0xf4f2ec, roughness: 0.4 }),
    granite: matStd({ map: tex.stone('#8e908d') }), hedge: matStd({ color: 0x3f6d30, roughness: 0.95 }),
    water: matStd({ color: 0x5f8fa0, roughness: 0.08, metalness: 0.2 }), roofTile: matStd({ map: tex.roofTiles() }), roof: matStd({ map: tex.stone('#8f8c86', false) }),
    gold: matStd({ color: 0xc9a24a, roughness: 0.35, metalness: 0.8 }), dark: matStd({ color: 0x24282c, roughness: 0.6 }),
    palmTrunk: matStd({ color: 0x8a7a62, roughness: 0.9 }), palmLeaf: matStd({ color: 0x4f7a32, roughness: 0.9, side: THREE.DoubleSide }),
    balus: new THREE.MeshStandardMaterial({ map: balustradeTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }),
    bell: matStd({ color: 0x6b5a2e, roughness: 0.4, metalness: 0.7 }),
  };
  // medianera: revoque gris con vigas de encadenado y manchas de humedad (muros laterales sin fachada)
  const medCache = {};
  const medianera = (H) => medCache[H] || (medCache[H] = (() => {
    const P = new Painter(10, H, 14); P.rect(0, 0, 10, H, '#d3ccbf', 0.5);
    for (let y = 3.0; y < H - 0.6; y += 3.0) P.rect(0, y, 10, 0.28, '#c9c1b2', 0.52);
    let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 7; k++) { const x = r() * 10, y = r() * H, w = 0.8 + r() * 2.2; const g = P.a.createLinearGradient(0, P.py(y), 0, P.py(y - 2 - r() * 4)); g.addColorStop(0, 'rgba(95,85,70,0.22)'); g.addColorStop(1, 'rgba(95,85,70,0)'); P.a.fillStyle = g; P.a.fillRect(P.px(x), P.py(y), w * P.ppm, (2 + r() * 4) * P.ppm); }
    P.noise(10, 71); P.weather(0.28); return facadeMat(P, {}, 10);
  })());
  const byLm = {}; for (const b of map.buildings) if (b.lm) (byLm[b.lm] = byLm[b.lm] || []).push(b);
  const statue = map.statue;
  const take = (lm) => { const list = byLm[lm]; if (!list) return null; replaced.add(lm); return list[0].rings[0]; };
  const extraParts = (lm, h, mat) => { for (const b of (byLm[lm] || []).slice(1)) { walls(kit, b.rings[0], Y0, Y0 + h, () => mat); flatRoof(kit, b.rings, Y0 + h, M.roof); } };
  // ========================================================= Fachadas fotográficas (fotos reales rectificadas de Wikimedia Commons)
  // Si hay foto para un hito (window.TUC_PHOTOS, generado por tools/build-photos.mjs), se usa en lugar de la fachada pintada:
  // plano con la foto sobre la línea municipal, remate recortado (con transparencia) arriba, volumen con la textura de un
  // paño en los laterales y solo las piezas 3D que asoman detrás (cúpulas y torres retiradas).
  const PH = (typeof window !== 'undefined' && window.TUC_PHOTOS) || {};
  const photoTex = (url, repeat) => { const img = new Image(); const t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = url; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = THREE.RepeatWrapping; return t; };
  const FRONT_ROAD = {
    casa_gobierno: /^25 de Mayo/, catedral: /^24 de Setiembre/, san_francisco: /^25 de Mayo/, casa_historica: /^Congreso/, teatro_sm: /Sarmiento/,
    la_merced: /^24 de Setiembre/, santo_domingo: /^9 de Julio/, mercedes_sosa: /^San Mart/, estacion_mitre: /^Corrientes/, ex_legislatura: /Sarmiento/,
    mercado_norte: /^Maip/, correo: /^C.rdoba/, colegio_nacional: /Mu.ecas/, casa_padilla: /^25 de Mayo/, timoteo_navarro: /^9 de Julio/,
    jockey_club: /^San Mart/, federacion_economica: /^San Mart/, hotel_plaza: /^San Mart/, caja_popular: /^San Mart/, ex_banco_provincia: /^Laprida/,
    la_continental: /^San Mart/, ente_turismo: /^24 de Setiembre/, hotel_corona: /^24 de Setiembre/,
  };
  // hito -> id de la foto en el manifiesto (la Secretaría de Hacienda funciona en el ex Banco de la Provincia)
  const PHOTO_ID = { ex_banco_provincia: 'hacienda' };
  // segmento de fachada: vértices de la huella más adelantados hacia la calle (hasta 2,5 m del frente), a lo largo de la calle
  const frontSegment = (id, ring) => {
    const c = ringCentroid(ring); let t, n;
    if (id === 'tribunales') { t = [0.975, 0.222]; n = [0.222, -0.975]; } // frente norte, hacia Plaza Yrigoyen
    else if (id === 'la_merced') { t = [0.252, -0.967]; n = [-0.967, -0.252]; } // fachada con torres: extremo oeste (Virgen de la Merced)
    else {
      const re = FRONT_ROAD[id]; if (!re) return null; let best = null, bd = 1e9;
      for (const e of map.edges) { if (!re.test(e.name)) continue; for (let k = 1; k < e.pts.length; k++) { const a = e.pts[k - 1], b = e.pts[k]; const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1; let u = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / L2; u = Math.max(0, Math.min(1, u)); const px = a[0] + u * dx, pz = a[1] + u * dz; const d = Math.hypot(px - c[0], pz - c[1]); if (d < bd) { bd = d; const L = Math.sqrt(L2); best = { t: [dx / L, dz / L], p: [px, pz] }; } } }
      if (!best) return null; t = best.t; n = [-t[1], t[0]]; if ((best.p[0] - c[0]) * n[0] + (best.p[1] - c[1]) * n[1] < 0) n = [-n[0], -n[1]];
    }
    const seg = (t, n) => {
      const pr = ring.map(p => [(p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1], (p[0] - c[0]) * t[0] + (p[1] - c[1]) * t[1]]);
      const front = Math.max(...pr.map(q => q[0])); const sel = pr.filter(q => q[0] > front - 2.5); const s0 = Math.min(...sel.map(q => q[1])), s1 = Math.max(...sel.map(q => q[1]));
      const P = (s) => [c[0] + n[0] * front + t[0] * s, c[1] + n[1] * front + t[1] * s];
      return { a: P(s0), b: P(s1), n, t, W: s1 - s0, depth: front - Math.min(...pr.map(q => q[0])) };
    };
    let res = seg(t, n);
    if (res.W < 3) { // la calle no corre paralela a la huella (p.ej. Laprida frente a Hacienda): usar el lado más adelantado casi paralelo
      let bi = -1, bs = -1e9;
      for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 3) continue; if (Math.abs((b[0] - a[0]) / L * t[0] + (b[1] - a[1]) / L * t[1]) < 0.9) continue; const sc = ((a[0] + b[0]) / 2 - c[0]) * n[0] + ((a[1] + b[1]) / 2 - c[1]) * n[1]; if (sc > bs) { bs = sc; bi = i; } }
      if (bi >= 0) { const a = ring[bi], b = ring[(bi + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n2 = [-t2[1], t2[0]]; if (n2[0] * n[0] + n2[1] * n[1] < 0) n2 = [-n2[0], -n2[1]]; res = seg(t2, n2); }
    }
    return res;
  };
  const vquad = (p0, p1, y0, y1, nrm, u0 = 0, u1 = 1) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([p0[0], y0, p0[1], p1[0], y0, p1[1], p1[0], y1, p1[1], p0[0], y0, p0[1], p1[0], y1, p1[1], p0[0], y1, p0[1]], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([nrm[0], 0, nrm[1], nrm[0], 0, nrm[1], nrm[0], 0, nrm[1], nrm[0], 0, nrm[1], nrm[0], 0, nrm[1], nrm[0], 0, nrm[1]], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, 0, u1, 0, u1, 1, u0, 0, u1, 1, u0, 1], 2));
    return g;
  };
  // piezas 3D que asoman por detrás del plano de la foto (u = fracción del ancho desde la izquierda vista desde la calle; v = metros hacia adentro)
  const PHOTO_EXTRAS = {
    casa_gobierno: [], // las cúpulas vienen en el remate fotográfico
    catedral: [{ u: 0.5, v: 34, kind: 'hemi', r: 6.8, h: 6.5, mat: 'tiles', drum: 5, lantern: true }],
    san_francisco: [{ u: 0.5, v: 26, kind: 'hemi', r: 5.2, h: 5, mat: 'tiles', drum: 3.5, lantern: true }],
    tribunales: [{ u: 0.5, v: 22, kind: 'stepped', r: 6.5, h: 6, mat: 'cream' }],
    colegio_nacional: [{ u: 0.72, v: 20, kind: 'hemi', r: 2.7, h: 2.6, mat: 'copper', drum: 2.2 }],
  };
  // tramo de la fachada que cubre la foto: span = fracción del frente; Hexp = altura esperada (el ancho sale de la proporción de la foto)
  // widthM = ancho real que cubre la foto, desde el extremo izquierdo (from 'start', visto desde la calle) o el derecho ('end')
  const PHOTO_OPTS = { estacion_mitre: { span: [0.24, 0.76] }, casa_padilla: { Hexp: 7.5 }, ex_banco_provincia: { widthM: 18, from: 'start' } };
  // piezas fotográficas adicionales después de la fachada principal (p.ej. pabellón de esquina)
  const PHOTO_POST = {
    // Hacienda: pabellón de la ochava (puerta principal, reloj, frontón con el escudo) mirando al cruce de San Martín y Laprida
    ex_banco_provincia: (ring, P, Hf) => {
      if (!P.corner) return;
      let bi = -1, bd = 1e9;
      for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 6 || L > 13) continue; const d = Math.hypot((a[0] + b[0]) / 2 - 89, (a[1] + b[1]) / 2 + 57); if (d < bd) { bd = d; bi = i; } }
      if (bi < 0) return;
      const f = frame(ring, bi); const n = [-f.vx, -f.vz]; const off = 0.12; // exterior = opuesto a v (v apunta hacia adentro)
      // visto desde afuera, el extremo izquierdo es p1 (como en walls)
      const Lp = [f.p1[0] + n[0] * off, f.p1[1] + n[1] * off], Rp = [f.p0[0] + n[0] * off, f.p0[1] + n[1] * off];
      const Hc = f.L / P.cornerAspect;
      kit.add(vquad(Lp, Rp, Y0, Y0 + Hc, n), new THREE.MeshStandardMaterial({ map: photoTex(P.corner), roughness: 0.88 }));
      if (P.cornerTop) kit.add(vquad(Lp, Rp, Y0 + Hc - 0.05, Y0 + Hc - 0.05 + f.L / P.cornerTopAspect, n), new THREE.MeshStandardMaterial({ map: photoTex(P.cornerTop), roughness: 0.88, alphaTest: 0.5, side: THREE.DoubleSide }));
      // volumen del ático que se eleva detrás del frontón de la ochava
      kit.add(boxUV(f.L * 0.62, 5.2, 5), M.beige, f.M(f.L / 2, Y0 + Hf + 2.6, 3.2));
    },
  };
  const usePhoto = (id, ring) => {
    const P = PH[PHOTO_ID[id] || id]; if (!P) return false;
    const seg = frontSegment(id, ring); if (!seg || seg.W < 3) return false;
    const right = [seg.n[1], -seg.n[0]]; let A0 = seg.a, B0 = seg.b;
    if ((B0[0] - A0[0]) * right[0] + (B0[1] - A0[1]) * right[1] < 0) [A0, B0] = [B0, A0];
    const opt = PHOTO_OPTS[id] || {}; let u0 = 0, u1 = 1;
    if (opt.span) [u0, u1] = opt.span; else if (opt.Hexp) { const f = Math.min(1, opt.Hexp * P.aspect / seg.W); u0 = 0.5 - f / 2; u1 = 0.5 + f / 2; }
    else if (opt.widthM) { const f = Math.min(1, (P.frontWidthM || opt.widthM) / seg.W); if (opt.from === 'end') u0 = 1 - f; else u1 = f; }
    const lerp2 = (u) => [A0[0] + (B0[0] - A0[0]) * u, A0[1] + (B0[1] - A0[1]) * u];
    const L0 = lerp2(u0), R0 = lerp2(u1); const W = seg.W * (u1 - u0), Hf = Math.max(3.5, Math.min(48, W / P.aspect));
    const off = 0.07, o = (p) => [p[0] + seg.n[0] * off, p[1] + seg.n[1] * off];
    const frontMat = new THREE.MeshStandardMaterial({ map: photoTex(P.front), roughness: 0.88 });
    kit.add(vquad(o(L0), o(R0), Y0, Y0 + Hf, seg.n), frontMat);
    if (P.top) {
      const topMat = new THREE.MeshStandardMaterial({ map: photoTex(P.top), roughness: 0.88, alphaTest: 0.5, side: THREE.DoubleSide });
      kit.add(vquad(o(L0), o(R0), Y0 + Hf - 0.02, Y0 + Hf - 0.02 + W / P.topAspect, seg.n), topMat);
    }
    // volumen: laterales con la textura de un paño (o color liso), techo plano
    let sideMat;
    if (P.bay) { sideMat = new THREE.MeshStandardMaterial({ map: photoTex(P.bay, true), roughness: 0.88 }); sideMat.userData.repeatM = Hf * (P.bayAspect || 0.3); }
    else { // sin paño: revoque del color promedio de la foto
      sideMat = new THREE.MeshStandardMaterial({ map: tex.stone('#d8d0c0'), roughness: 0.9 });
      const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0, 16, 16); const d = cx.getImageData(0, 3, 16, 10).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; sideMat.color.setRGB(r / n / 255, g / n / 255, b / n / 255).convertSRGBToLinear().multiplyScalar(1.15); }; im.src = P.front;
    }
    walls(kit, ring, Y0, Y0 + Hf - 0.03, () => sideMat); flatRoof(kit, [ring], Y0 + Hf - 0.03, M.roof);
    // piezas 3D retiradas
    for (const x of PHOTO_EXTRAS[id] || []) {
      const px = A0[0] + (B0[0] - A0[0]) * x.u - seg.n[0] * x.v, pz = A0[1] + (B0[1] - A0[1]) * x.u - seg.n[1] * x.v; const mat = M[x.mat] || M.cream;
      let y = Y0 + Hf;
      if (x.kind === 'stepped') { let r = x.r; for (let k = 0; k < 3; k++) { const g = new THREE.CylinderGeometry(r * 0.94, r, 2.2, 8); g.rotateY(Math.PI / 8); kit.add(g, mat, T(px, y + 1.1, pz)); y += 2.2; r *= 0.72; } kit.add(dome(r * 1.05, r * 1.1, 'hemi', 16), M.copper, T(px, y, pz)); continue; }
      if (x.drum) { kit.add(cyl(x.r * 0.95, x.r * 0.95, x.drum, 24), M.cream, T(px, y + x.drum / 2, pz)); y += x.drum; }
      kit.add(dome(x.r, x.h, x.kind, 24), mat, T(px, y, pz));
      if (x.lantern) { kit.add(cyl(x.r * 0.18, x.r * 0.2, x.h * 0.28, 12), M.cream, T(px, y + x.h + x.h * 0.12, pz)); kit.add(dome(x.r * 0.22, x.h * 0.18, 'bell', 12), mat, T(px, y + x.h + x.h * 0.26, pz)); }
      if (x.flag) { kit.add(cyl(0.05, 0.05, 6, 6), M.iron, T(px, y + x.h + 3, pz)); kit.add(new THREE.PlaneGeometry(1.8, 1.2), argFlag(), T(px + 0.95, y + x.h + 5.2, pz)); }
    }
    if (PHOTO_POST[id]) PHOTO_POST[id](ring, P, Hf);
    return true;
  };


  // ========================================================= Casa de Gobierno
  (() => {
    const ring = take('casa_gobierno'); if (!ring || usePhoto('casa_gobierno', ring)) return;
    const fi = nearestEdge(ring, statue.x, statue.z); const f = frame(ring, fi); const L = f.L, H = 17.2;
    const paintBays = (P, W, withCenter) => {
      P.rect(0, 0, W, H + 0.3, '#dccbaa', 0.5); P.rustic(0, 0, W, 5.6, '#cfbd98', 0.55);
      const nb = Math.max(2, Math.round(W / 4.4)), bw = W / nb;
      for (let i = 0; i < nb; i++) {
        const cx = (i + 0.5) * bw; if (withCenter && Math.abs(cx - W / 2) < 11.5) continue;
        P.window(cx - 0.85, 1.3, 1.7, 3.0, { arched: true, keystone: true, frame: '#d6c5a2', bars: true });
        P.window(cx - 0.8, 6.9, 1.6, 3.4, { pediment: i % 2 ? 'tri' : 'seg', frame: '#efe3c8', balcony: '#e9dcc0' });
        P.window(cx - 0.62, 12.7, 1.24, 2.0, { frame: '#efe3c8', cornice: true });
        P.pilaster(i * bw - 0.22, 6.2, 0.44, 5.4, '#e2d3b3'); P.pilaster(i * bw - 0.2, 12.2, 0.4, 3.9, '#e2d3b3');
      }
      P.cornice(0, 5.6, W, 0.55, '#e7d9bd'); P.cornice(0, 11.7, W, 0.5, '#e7d9bd'); P.cornice(0, 16.1, W, 1.1, '#ecdfc4');
      for (let x = 0.2; x < W; x += 0.55) P.rect(x, 16.25, 0.28, 0.3, '#f4ead3', 0.95);
      P.noise(8, 7); P.weather(0.14);
    };
    const Pm = new Painter(L, H + 0.3, 20); paintBays(Pm, L, true); const mMain = facadeMat(Pm);
    const Ps = new Painter(8.8, H + 0.3, 20); paintBays(Ps, 8.8, false); const mSide = facadeMat(Ps, {}, 8.8);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? mMain : mSide)); flatRoof(kit, [ring], Y0 + H, M.roof);
    balustradeRing(kit, ring, Y0 + H, 1.1, M.balus);
    for (let u = 4.4; u < L; u += 8.8) { kit.add(box(0.7, 1.3, 0.7), M.beige, f.M(u, Y0 + H + 0.65, 0.2)); kit.add(finial(1.3, 0.3), M.stone, f.M(u, Y0 + H + 1.3, 0.2)); }
    // pabellón central adelantado: 3 arcos de acceso, logia con columnas, reloj
    const cw = 22, ch = 21, cd = 3.4, cu = L / 2;
    const Pc = new Painter(cw, ch, 22);
    Pc.rect(0, 0, cw, ch, '#dccbaa', 0.55); Pc.rustic(0, 0, cw, 6, '#cfbd98', 0.6);
    for (const x of [5.2, 11, 16.8]) { Pc.door(x - 1.6, 0.6, 3.2, 5.0, '#3b2a1c'); Pc.rect(x - 0.3, 5.35, 0.6, 0.6, '#e8dcc0', 0.9); }
    Pc.cornice(0, 6.0, cw, 0.6, '#e7d9bd');
    for (const x of [5.2, 11, 16.8]) Pc.window(x - 1.5, 7.2, 3.0, 4.6, { arched: true, frame: '#efe3c8', fw: 0.25 });
    Pc.cornice(0, 12.6, cw, 0.6, '#e7d9bd');
    for (const x of [4, 8, 14, 18]) Pc.window(x - 0.65, 13.8, 1.3, 2.1, { frame: '#efe3c8' });
    Pc.clock(11, 15.2, 1.05); Pc.cornice(0, 17.2, cw, 1.0, '#ecdfc4'); Pc.rect(0, 18.2, cw, 2.8, '#dccbaa', 0.6);
    Pc.balustrade(1, 18.3, cw - 2, 1.4, '#efe6d4'); Pc.noise(8, 3); Pc.weather(0.12);
    kit.add(new THREE.PlaneGeometry(cw, ch), facadeMat(Pc), f.M(cu, Y0 + ch / 2, -cd));
    kit.add(boxUV(cw, ch, cd - 0.05), M.beige, f.M(cu, Y0 + ch / 2, -cd / 2 + 0.02));
    for (let k = 0; k < 5; k++) kit.add(box(15 - k * 0.4, 0.2, 1.4 - k * 0.2), M.granite, f.M(cu, Y0 + 0.1 + k * 0.2, -cd - 1.6 + k * 0.28));
    kit.add(box(cw - 1, 0.35, 1.6), M.stone, f.M(cu, Y0 + 6.3, -cd - 0.7));
    kit.add(balusters(cw - 2, 1.0, 0.34), M.cream, f.M(cu, Y0 + 6.45, -cd - 1.35));
    for (const x of [2.9, 3.7, 8.1, 8.9, 13.1, 13.9, 18.3, 19.1]) kit.add(column(5.6, 0.3, 'corinthian'), M.cream, f.M(cu - cw / 2 + x, Y0 + 6.5, -cd - 0.9));
    // cúpula central de pizarra (campana) con óculos, linterna, aguja y bandera
    const dv = 5.5;
    kit.add(boxUV(12.5, 3.6, 12.5), M.beige, f.M(cu, Y0 + ch + 1.8, dv));
    for (let s = 0; s < 4; s++) { const ov = new THREE.CircleGeometry(0.9, 16); ov.scale(0.75, 1, 1); kit.add(ov, M.dark, f.M(cu, Y0 + ch + 1.9, dv, s * Math.PI / 2).multiply(T(0, 0, 6.27))); }
    kit.add(box(13.3, 0.5, 13.3), M.cream, f.M(cu, Y0 + ch + 3.8, dv));
    kit.add(dome(6.3, 10.8, 'bell', 32), M.slate, f.M(cu, Y0 + ch + 4.0, dv));
    for (let s2 = 0; s2 < 4; s2++) { const ov = new THREE.CircleGeometry(0.7, 14); ov.scale(0.7, 1, 1); kit.add(ov, M.cream, f.M(cu, Y0 + ch + 6.6, dv, s2 * Math.PI / 2).multiply(T(0, 0, 5.9)).multiply(new THREE.Matrix4().makeRotationX(-0.35))); }
    kit.add(cyl(1.35, 1.2, 2.6, 14), M.cream, f.M(cu, Y0 + ch + 15.0, dv));
    kit.add(dome(1.5, 2.2, 'bell', 14), M.slate, f.M(cu, Y0 + ch + 16.3, dv));
    kit.add(cyl(0.16, 0.02, 6.5, 6), M.iron, f.M(cu, Y0 + ch + 21.6, dv));
    kit.add(new THREE.PlaneGeometry(2.1, 1.35), argFlag(), f.M(cu + 1.1, Y0 + ch + 23.8, dv));
    // pabellones de esquina con cúpulas campana
    for (const u of [5.5, L - 5.5]) {
      const Pe = new Painter(11, 20.2, 20); Pe.rect(0, 0, 11, 20.2, '#dccbaa', 0.55); Pe.rustic(0, 0, 11, 5.6, '#cfbd98', 0.6);
      Pe.window(4.65, 1.3, 1.7, 3.0, { arched: true, keystone: true, frame: '#d6c5a2', bars: true }); Pe.window(4.7, 6.9, 1.6, 3.6, { pediment: 'tri', frame: '#efe3c8', balcony: '#e9dcc0' });
      Pe.window(4.8, 12.7, 1.4, 2.4, { frame: '#efe3c8', cornice: true }); for (const px of [0.6, 1.4, 9.1, 9.9]) Pe.pilaster(px - 0.2, 6.2, 0.4, 10, '#e2d3b3');
      Pe.cornice(0, 5.6, 11, 0.55, '#e7d9bd'); Pe.cornice(0, 16.3, 11, 1.0, '#ecdfc4'); Pe.rect(0, 17.3, 11, 2.9, '#d9c7a4', 0.55); Pe.clock(5.5, 18.6, 0.8); Pe.noise(8, 5);
      const mE = facadeMat(Pe);
      const ring2 = [f.W(u - 5.5, -0.8), f.W(u + 5.5, -0.8), f.W(u + 5.5, 10.2), f.W(u - 5.5, 10.2)];
      walls(kit, ring2, Y0, Y0 + 20.2, () => mE); flatRoof(kit, [ring2], Y0 + 20.2, M.roof);
      kit.add(dome(3.4, 6.6, 'bell', 24), M.slate, f.M(u, Y0 + 20.2, 4.7)); kit.add(cyl(0.12, 0.02, 4.6, 6), M.iron, f.M(u, Y0 + 29.0, 4.7));
    }
    // jardín con reja hacia la plaza y palmeras
    const gD = 9.5;
    kit.add(box(L - 2, 0.35, 0.3), M.stone, f.M(L / 2, Y0 + 0.17, -gD));
    for (let u = 1.2; u < L - 1; u += 0.32) kit.add(box(0.035, 1.7, 0.035), M.iron, f.M(u, Y0 + 1.2, -gD));
    kit.add(box(L - 2, 0.06, 0.06), M.iron, f.M(L / 2, Y0 + 1.95, -gD)); kit.add(box(L - 2, 0.06, 0.06), M.iron, f.M(L / 2, Y0 + 0.6, -gD));
    for (let u = 1.2; u < L; u += 5.5) kit.add(box(0.5, 2.3, 0.5), M.stone, f.M(u, Y0 + 1.15, -gD));
    for (const u of [6, 14, L - 14, L - 6]) { const w = f.W(u, -gD + 3); palm(kit, M, w[0], w[1], 10 + (u % 3)); }
  })();

  // ========================================================= Catedral
  (() => {
    const ring = take('catedral'); if (!ring || usePhoto('catedral', ring)) return;
    const fi = nearestEdge(ring, statue.x, statue.z); const f = frame(ring, fi); const L = f.L, H = 16.5;
    const TW = 8.1, R = 5.2, CW = Math.max(6, L - 2 * TW); // torres en las esquinas, fachada central retranqueada R metros
    const Pf = new Painter(CW, H, 22); Pf.rect(0, 0, CW, H, '#efe2c2', 0.5); Pf.rect(0, 0, CW, 0.9, '#d8cbb0', 0.6);
    Pf.door(CW / 2 - 1.6, 0.4, 3.2, 6.6, '#4b3524'); Pf.door(CW / 2 - 6.4, 0.4, 2.3, 5.2, '#4b3524'); Pf.door(CW / 2 + 4.1, 0.4, 2.3, 5.2, '#4b3524');
    Pf.circle(CW / 2 - 5.25, 8.6, 0.95, '#2b3945', 0.1); Pf.circle(CW / 2 + 5.25, 8.6, 0.95, '#2b3945', 0.1); Pf.circle(CW / 2, 9.4, 1.2, '#2b3945', 0.1);
    for (const x of [CW / 2 - 8.4, CW / 2 - 2.6, CW / 2 + 2.6, CW / 2 + 8.4]) Pf.pilaster(x - 0.3, 0.9, 0.6, 12.2, '#f6eedb');
    Pf.cornice(0, 13.2, CW, 0.9, '#f6eedb'); Pf.noise(7, 11); Pf.weather(0.12);
    const Ps = new Painter(6, H, 22); Ps.rect(0, 0, 6, H, '#efe2c2', 0.5); Ps.pilaster(-0.3, 0.9, 0.6, 12.2, '#f6eedb'); Ps.window(2.2, 6, 1.6, 5.2, { arched: true, frame: '#f6eedb' }); Ps.window(2.4, 1.6, 1.2, 2.2, { frame: '#f6eedb', bars: true }); Ps.cornice(0, 13.2, 6, 0.9, '#f6eedb'); Ps.noise(7, 12);
    const mF = facadeMat(Pf), mS = facadeMat(Ps, {}, 6);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? null : mS)); flatRoof(kit, [ring], Y0 + H, M.roof);
    const cr = [f.W(TW, 0.05), f.W(L - TW, 0.05), f.W(L - TW, R), f.W(TW, R)];
    walls(kit, cr, Y0, Y0 + H, (i) => (i === 2 ? mF : (i === 0 ? null : M.cream)));
    corniceRing(kit, ring, Y0 + H - 0.2, 0.5, 0.35, M.cream, fi);
    // pórtico entre las torres: 6 columnas dóricas pareadas, entablamento con triglifos, frontón con relieve y la Virgen
    const pw = CW, pc = L / 2, pd = 0.9;
    for (let k = 0; k < 3; k++) kit.add(box(pw - k * 0.3, 0.2, R - 0.2 - k * 0.5), M.granite, f.M(pc, Y0 + 0.1 + k * 0.2, R / 2 + k * 0.25));
    for (const x of [0.9, 2.4, 7.6, 12.4, 17.6, 19.1]) kit.add(column(11.2, 0.62, 'doric'), M.white, f.M(pc - pw / 2 + 0.2 + x * (pw - 0.4) / 20, Y0 + 0.65, pd));
    const Pe = new Painter(pw, 1.9, 24); Pe.rect(0, 0, pw, 1.9, '#f3ead6', 0.6);
    for (let x = 0.4; x < pw; x += 1.2) { Pe.rect(x, 0.55, 0.4, 0.95, '#e4d8bf', 0.8); Pe.rect(x + 0.1, 0.55, 0.06, 0.95, 'rgba(0,0,0,0.2)'); Pe.rect(x + 0.24, 0.55, 0.06, 0.95, 'rgba(0,0,0,0.2)'); }
    Pe.cornice(0, 1.5, pw, 0.4, '#faf3e3');
    kit.add(box(pw, 1.9, R), M.cream, f.M(pc, Y0 + 12.8, R / 2)); kit.add(new THREE.PlaneGeometry(pw, 1.9), facadeMat(Pe), f.M(pc, Y0 + 12.8, -0.02));
    kit.add(pediment(pw + 0.6, 4.4, R), M.cream, f.M(pc, Y0 + 13.75, R / 2));
    const Pt = new Painter(pw - 2, 3.6, 24); Pt.rect(0, 0, pw - 2, 3.6, '#e9dcc0', 0.45);
    for (let k = 0; k < 9; k++) { const x = 1.6 + k * (pw - 5.2) / 8, hh = 1.0 + (1 - Math.abs(k - 4) / 4) * 1.5; Pt.circle(x, 0.9 + hh, 0.26, '#f7f0e0', 0.8); Pt.rect(x - 0.28, 0.3, 0.56, hh + 0.4, '#f7f0e0', 0.75); }
    const tym = pediment(pw - 2, 3.6, 0.05); { const uv = tym.attributes.uv, pos = tym.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (pos.getX(k) + (pw - 2) / 2) / (pw - 2), pos.getY(k) / 3.6); }
    kit.add(tym, facadeMat(Pt), f.M(pc, Y0 + 14.05, -0.05));
    statueFigure(kit, M.marble, f.M(pc, Y0 + 18.1, 1.2));
    // torres: cuerpo con reloj (este), campanario con columnas pareadas, cúpula bulbosa terracota
    for (const [u, clock] of [[4.1, false], [L - 4.1, true]]) {
      const Pt1 = new Painter(8, 11, 22); Pt1.rect(0, 0, 8, 11, '#efe2c2', 0.5); Pt1.pilaster(0.1, 0, 0.7, 11, '#faf3e3'); Pt1.pilaster(7.2, 0, 0.7, 11, '#faf3e3');
      if (clock) Pt1.clock(4, 6.5, 1.25); else Pt1.window(3.2, 5, 1.6, 3.0, { arched: true, frame: '#faf3e3' });
      Pt1.cornice(0, 10.2, 8, 0.8, '#faf3e3'); Pt1.noise(6, 21);
      const mT1 = facadeMat(Pt1); const tr = [f.W(u - 4, 0.2), f.W(u + 4, 0.2), f.W(u + 4, 8.2), f.W(u - 4, 8.2)];
      walls(kit, tr, Y0 + H, Y0 + H + 11, () => mT1);
      const Ptb = new Painter(8, H, 20); Ptb.rect(0, 0, 8, H, '#efe2c2', 0.5); Ptb.rect(0, 0, 8, 0.9, '#d8cbb0', 0.6); Ptb.pilaster(0.1, 0.9, 0.7, H - 1.4, '#faf3e3'); Ptb.pilaster(7.2, 0.9, 0.7, H - 1.4, '#faf3e3'); Ptb.window(3.3, 2.2, 1.4, 3.0, { arched: true, frame: '#faf3e3' }); Ptb.circle(4, 9.5, 0.8, '#2b3945', 0.1); Ptb.cornice(0, 13.2, 8, 0.9, '#f6eedb'); Ptb.noise(6, 23);
      const mTb = facadeMat(Ptb); walls(kit, tr, Y0, Y0 + H, () => mTb);
      const Pb = new Painter(6.6, 6.6, 24); Pb.rect(0, 0, 6.6, 6.6, '#efe2c2', 0.5); Pb.arch(2.1, 0.8, 2.4, 4.4, '#20262b', 0.1); Pb.rect(1.9, 0.6, 2.8, 0.25, '#faf3e3', 0.8); Pb.cornice(0, 5.9, 6.6, 0.7, '#faf3e3'); Pb.noise(6, 22);
      const mB = facadeMat(Pb); const br = [f.W(u - 3.3, 0.9), f.W(u + 3.3, 0.9), f.W(u + 3.3, 7.5), f.W(u - 3.3, 7.5)];
      walls(kit, br, Y0 + H + 11, Y0 + H + 17.6, () => mB);
      for (const [du, dvv] of [[-3.55, 0.65], [-2.9, 0.65], [3.55, 0.65], [2.9, 0.65], [-3.55, 7.75], [3.55, 7.75]]) kit.add(column(6.4, 0.2, 'corinthian', 10), M.white, f.M(u + du, Y0 + H + 11.1, dvv));
      kit.add(box(7.4, 0.6, 7.4), M.cream, f.M(u, Y0 + H + 17.9, 4.2)); kit.add(cyl(2.9, 2.9, 1.3, 20), M.cream, f.M(u, Y0 + H + 18.8, 4.2));
      kit.add(dome(3.0, 5.6, 'onion', 24), M.copper, f.M(u, Y0 + H + 19.45, 4.2));
      kit.add(cyl(0.45, 0.4, 1.1, 10), M.cream, f.M(u, Y0 + H + 25.5, 4.2)); kit.add(cross(2.2, 0.14), M.gold, f.M(u, Y0 + H + 26, 4.2));
    }
    // cúpula de azulejos celestes y blancos sobre tambor con ventanas
    const cv = Math.min(30, L * 0.95);
    const Pd = new Painter(40, 5.5, 18); Pd.rect(0, 0, 40, 5.5, '#efe2c2', 0.5); for (let x = 1.25; x < 40; x += 2.5) Pd.window(x - 0.45, 1.2, 0.9, 2.8, { arched: true, frame: '#faf3e3', fw: 0.14 }); Pd.cornice(0, 4.9, 40, 0.6, '#faf3e3');
    kit.add(new THREE.CylinderGeometry(6.3, 6.3, 5.5, 40, 1, true), facadeMat(Pd), f.M(pc, Y0 + H + 2.75, cv));
    kit.add(cyl(6.6, 6.6, 0.5, 40), M.cream, f.M(pc, Y0 + H + 5.6, cv));
    const dm = dome(6.4, 7.0, 'hemi', 40); { const uv = dm.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 10, uv.getY(k) * 4); } kit.add(dm, M.tiles, f.M(pc, Y0 + H + 5.85, cv));
    kit.add(cyl(1.25, 1.1, 3.0, 16), M.cream, f.M(pc, Y0 + H + 14.3, cv)); kit.add(dome(1.3, 2.2, 'onion', 16), M.tiles, f.M(pc, Y0 + H + 15.8, cv)); kit.add(cross(1.6, 0.12), M.gold, f.M(pc, Y0 + H + 17.9, cv));
  })();

  // ========================================================= San Francisco (celeste y rosa, restauración 2024)
  (() => {
    const ring = take('san_francisco'); if (!ring || usePhoto('san_francisco', ring)) return;
    const fi = edgeFacingRoad(map, ring, /^25 de Mayo/); const f = frame(ring, fi); const L = f.L, H = 14;
    const Pside = new Painter(6, H, 22); Pside.rect(0, 0, 6, H, '#bcdcf2', 0.5); Pside.pilaster(-0.35, 0, 0.7, 12.6, '#e9a797'); Pside.window(2.1, 6.2, 1.8, 4.2, { arched: true, frame: '#e9a797' }); Pside.cornice(0, 12.6, 6, 1.0, '#e9a797'); Pside.rect(0, 0, 6, 0.8, '#9fb8c9', 0.55); Pside.noise(6, 31);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? null : facadeMat(Pside, {}, 6))); flatRoof(kit, [ring], Y0 + H, M.roof);
    // frontispicio de 3 niveles (pintado sobre un plano recortado) + volúmenes + columnas pareadas
    const PH = 25.5; const Pf = new Painter(L, PH, 22); Pf.a.clearRect(0, 0, Pf.W, Pf.H);
    Pf.rect(0, 0, L, 8.6, '#bcdcf2', 0.5); Pf.rect(0, 0, L, 0.9, '#a5c3d6', 0.6);
    Pf.door(L / 2 - 1.7, 0.4, 3.4, 6.6, '#3a2b20'); Pf.door(L / 2 - 6.3, 0.4, 2.4, 5.3, '#3a2b20'); Pf.door(L / 2 + 3.9, 0.4, 2.4, 5.3, '#3a2b20');
    Pf.cornice(0, 8.1, L, 0.8, '#e9a797');
    const x2 = 1.4; Pf.rect(x2, 8.9, L - 2 * x2, 7.3, '#bcdcf2', 0.5);
    Pf.arch(L / 2 - 1.1, 10.2, 2.2, 4.2, '#9cc0d8', 0.3); Pf.window(L / 2 - 5.6, 10.4, 1.6, 3.3, { arched: true, frame: '#e9a797' }); Pf.window(L / 2 + 4.0, 10.4, 1.6, 3.3, { arched: true, frame: '#e9a797' });
    Pf.cornice(x2, 15.8, L - 2 * x2, 0.7, '#e9a797');
    Pf.rect(L / 2 - 4.5, 16.5, 9, 5.4, '#bcdcf2', 0.5); Pf.arch(L / 2 - 1.3, 17.1, 2.6, 3.9, '#1f252a', 0.1); Pf.cornice(L / 2 - 4.5, 21.5, 9, 0.5, '#e9a797');
    Pf.path((c, P) => { c.moveTo(P.px(L / 2 - 4.5), P.py(22)); c.quadraticCurveTo(P.px(L / 2), P.py(25.2), P.px(L / 2 + 4.5), P.py(22)); c.closePath(); }, '#bcdcf2', 0.55);
    Pf.path((c, P) => { c.moveTo(P.px(x2), P.py(16.2)); c.quadraticCurveTo(P.px(L / 2 - 4.5), P.py(16.3), P.px(L / 2 - 4.5), P.py(20)); c.lineTo(P.px(L / 2 - 4.5), P.py(16.2)); c.closePath(); c.moveTo(P.px(L - x2), P.py(16.2)); c.quadraticCurveTo(P.px(L / 2 + 4.5), P.py(16.3), P.px(L / 2 + 4.5), P.py(20)); c.lineTo(P.px(L / 2 + 4.5), P.py(16.2)); c.closePath(); }, '#e9a797', 0.6);
    Pf.noise(6, 32); Pf.weather(0.1);
    kit.add(new THREE.PlaneGeometry(L, PH), facadeMat(Pf, { alphaTest: 0.5 }), f.M(L / 2, Y0 + PH / 2, -0.02));
    kit.add(boxUV(L, 8.6, 1.5), M.celeste, f.M(L / 2, Y0 + 4.3, 0.75)); kit.add(boxUV(L - 2.8, 7.4, 1.4), M.celeste, f.M(L / 2, Y0 + 12.5, 0.75)); kit.add(boxUV(9, 5.6, 1.4), M.celeste, f.M(L / 2, Y0 + 19.2, 0.75));
    for (const x of [-4.4, -3.6, 3.6, 4.4, -L / 2 + 0.8, -L / 2 + 1.6, L / 2 - 0.8, L / 2 - 1.6]) kit.add(column(7.4, 0.3, 'corinthian', 12), M.cream, f.M(L / 2 + x, Y0 + 0.25, -0.42));
    for (const x of [-4.2, -3.4, 3.4, 4.2, -L / 2 + 2.1, L / 2 - 2.1]) kit.add(column(6.6, 0.26, 'corinthian', 12), M.cream, f.M(L / 2 + x, Y0 + 8.95, -0.38));
    for (const x of [-4.0, -3.3, 3.3, 4.0]) kit.add(column(4.8, 0.22, 'corinthian', 10), M.cream, f.M(L / 2 + x, Y0 + 16.6, -0.33));
    kit.add(balusters(L - 3.4, 0.8, 0.32), M.cream, f.M(L / 2, Y0 + 8.8, -0.4));
    for (const x of [-L / 2 + 0.9, L / 2 - 0.9, -L / 2 + 2.2, L / 2 - 2.2, -4.2, 4.2]) kit.add(finial(1.4, 0.28), M.cream, f.M(L / 2 + x, Y0 + (Math.abs(x) > 5 ? 8.9 : 16.3), -0.1));
    statueFigure(kit, M.marble, f.M(L / 2, Y0 + 10.4, -0.25).multiply(new THREE.Matrix4().makeScale(0.75, 0.75, 0.75)));
    kit.add(dome(0.55, 0.9, 'bell', 12), M.bell, f.M(L / 2, Y0 + 18.4, 0.8)); kit.add(cross(1.8, 0.13), M.iron, f.M(L / 2, Y0 + 25.0, 0.7));
    // cúpula azulejada sobre el crucero
    const cv = 24;
    kit.add(cyl(4.4, 4.4, 3.6, 28), M.celeste, f.M(L / 2, Y0 + H + 1.8, cv)); kit.add(cyl(4.7, 4.7, 0.4, 28), M.pink, f.M(L / 2, Y0 + H + 3.7, cv));
    const dm = dome(4.5, 4.8, 'hemi', 28); { const uv = dm.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 8, uv.getY(k) * 3); } kit.add(dm, M.tilesLight, f.M(L / 2, Y0 + H + 3.9, cv));
    kit.add(cyl(0.9, 0.8, 2.0, 12), M.celeste, f.M(L / 2, Y0 + H + 9.6, cv)); kit.add(dome(0.95, 1.3, 'bell', 12), M.tilesLight, f.M(L / 2, Y0 + H + 10.6, cv)); kit.add(cross(1.4, 0.1), M.iron, f.M(L / 2, Y0 + H + 11.9, cv));
  })();

  // ========================================================= Casa Histórica (Congreso 151)
  (() => {
    const ring = take('casa_historica'); if (!ring || usePhoto('casa_historica', ring)) return;
    const fi = edgeFacingRoad(map, ring, /^Congreso/); const f = frame(ring, fi); const L = f.L, H = 6.2; const pu = L * 0.5;
    const Pm = new Painter(L, H, 26); Pm.rect(0, 0, L, H, '#f7f5ef', 0.5); Pm.rect(0, 0, L, 0.55, '#dcdad3', 0.58);
    for (const du of [-6.2, 6.2, -12.5, 12.5, -18.5, 18.5]) { const x = pu + du; if (x < 1.5 || x > L - 1.5) continue; Pm.window(x - 0.8, 1.25, 1.6, 2.3, { frame: '#f2f0ea', bars: true, fw: 0.2 }); Pm.path((c, P) => { c.moveTo(P.px(x - 1.15), P.py(3.8)); c.quadraticCurveTo(P.px(x), P.py(4.55), P.px(x + 1.15), P.py(3.8)); c.closePath(); }, '#fbfaf6', 0.75); }
    Pm.rect(0, H - 0.5, L, 0.5, '#fbfaf6', 0.72); Pm.noise(5, 41); Pm.weather(0.1);
    const Ps = new Painter(8, H, 22); Ps.rect(0, 0, 8, H, '#f7f5ef', 0.5); Ps.rect(0, 0, 8, 0.55, '#dcdad3', 0.58); Ps.noise(5, 42);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? facadeMat(Pm) : facadeMat(Ps, {}, 8))); flatRoof(kit, [ring], Y0 + H - 0.1, M.roof);
    const eave = new THREE.PlaneGeometry(L, 1.2); { const uv = eave.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * L / 2, uv.getY(k) * 0.6); }
    kit.add(eave, M.roofTile, f.M(L / 2, Y0 + H + 0.25, 0.35).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + 0.45)));
    // portada: marco con remate curvo, columnas salomónicas, puerta verde azulada y escudo nacional
    const Pp = new Painter(7.6, 9.2, 30); Pp.a.clearRect(0, 0, Pp.W, Pp.H);
    Pp.path((c, P) => { c.moveTo(P.px(0), P.py(0)); c.lineTo(P.px(0), P.py(7.6)); c.lineTo(P.px(1.2), P.py(7.6)); c.quadraticCurveTo(P.px(1.6), P.py(8.4), P.px(2.4), P.py(8.4)); c.quadraticCurveTo(P.px(3.8), P.py(9.6), P.px(5.2), P.py(8.4)); c.quadraticCurveTo(P.px(6.0), P.py(8.4), P.px(6.4), P.py(7.6)); c.lineTo(P.px(7.6), P.py(7.6)); c.lineTo(P.px(7.6), P.py(0)); c.closePath(); }, '#fbfaf6', 0.55);
    Pp.pilaster(0.3, 0, 0.7, 7.3, '#f4f2ec'); Pp.pilaster(6.6, 0, 0.7, 7.3, '#f4f2ec'); Pp.cornice(0, 5.4, 7.6, 0.45, '#ffffff'); Pp.cornice(0, 7.3, 7.6, 0.35, '#ffffff');
    Pp.door(2.45, 0.3, 2.7, 4.6, '#3f5d5c', false); Pp.noise(4, 43);
    kit.add(new THREE.PlaneGeometry(7.6, 9.2), facadeMat(Pp, { alphaTest: 0.5 }), f.M(pu, Y0 + 4.6, -0.75)); kit.add(box(7.6, 7.3, 0.72), M.white, f.M(pu, Y0 + 3.65, -0.38));
    for (const du of [-2.05, 2.05]) kit.add(solomonic(4.7, 0.3), M.white, f.M(pu + du, Y0 + 0.25, -1.05));
    const es = document.createElement('canvas'); es.width = es.height = 256; const ex = es.getContext('2d');
    ex.fillStyle = '#3c7a2e'; ex.beginPath(); ex.ellipse(128, 140, 110, 118, 0, 0, 7); ex.fill();
    ex.fillStyle = '#6cace0'; ex.beginPath(); ex.ellipse(128, 140, 78, 94, 0, Math.PI, 0); ex.fill(); ex.fillStyle = '#ffffff'; ex.beginPath(); ex.ellipse(128, 140, 78, 94, 0, 0, Math.PI); ex.fill();
    ex.fillStyle = '#f6b40e'; ex.beginPath(); ex.arc(128, 38, 26, 0, 7); ex.fill(); ex.strokeStyle = '#8a5a2b'; ex.lineWidth = 5; ex.beginPath(); ex.moveTo(128, 200); ex.lineTo(128, 95); ex.stroke();
    ex.fillStyle = '#c1272d'; ex.beginPath(); ex.moveTo(112, 98); ex.quadraticCurveTo(128, 70, 146, 90); ex.lineTo(140, 104); ex.closePath(); ex.fill(); ex.fillStyle = '#e8c8a8'; ex.fillRect(92, 150, 72, 16);
    const eTex = new THREE.CanvasTexture(es); eTex.colorSpace = THREE.SRGBColorSpace;
    kit.add(new THREE.CircleGeometry(0.7, 24), new THREE.MeshStandardMaterial({ map: eTex, roughness: 0.6 }), f.M(pu, Y0 + 6.45, -0.78));
  })();

  // ========================================================= Teatro San Martín (Av. Sarmiento 601)
  (() => {
    const ring = take('teatro_sm'); if (!ring || usePhoto('teatro_sm', ring)) return;
    const fi = edgeFacingRoad(map, ring, /Avenida Sarmiento/); const f = frame(ring, fi); const L = f.L, H = 17.5;
    const paint = (W, main) => {
      const P = new Painter(W, H, 20); P.rect(0, 0, W, H, '#f2eee4', 0.5); P.rustic(0, 0, W, 6, '#e9e4d8', 0.55); P.cornice(0, 6, W, 0.6, '#f8f5ee');
      const nb = Math.max(2, Math.round(W / 4)), bw = W / nb;
      for (let i = 0; i < nb; i++) {
        const cx = (i + 0.5) * bw; const center = main && Math.abs(cx - W / 2) < 6.5;
        P.window(cx - 1.0, 1.2, 2.0, 3.6, { arched: true, keystone: true, frame: '#f8f5ee', tone: center ? '#252a2e' : undefined });
        if (center) P.window(cx - 1.25, 7.4, 2.5, 5.0, { arched: true, frame: '#f8f5ee', fw: 0.25 }); else P.window(cx - 0.8, 7.6, 1.6, 3.4, { pediment: 'tri', frame: '#f8f5ee' });
        P.pilaster(i * bw - 0.25, 6.6, 0.5, 6.6, '#f7f3ea');
      }
      if (main) P.balustrade(W / 2 - 7, 6.6, 14, 1.0, '#f7f3ea');
      P.cornice(0, 13.2, W, 1.0, '#f8f5ee'); P.rect(0, 14.2, W, 3.3, '#f0ebe0', 0.5);
      if (main) { P.rect(W / 2 - 3.5, 14.2, 7, 3.3, '#f4efe4', 0.7); for (let k = 0; k < 5; k++) { P.circle(W / 2 - 2.4 + k * 1.2, 16.3, 0.3, '#fbf8f1', 0.9); P.rect(W / 2 - 2.7 + k * 1.2, 14.5, 0.6, 1.6, '#fbf8f1', 0.85); } }
      P.noise(6, 51); P.weather(0.12); return P;
    };
    const mMain = facadeMat(paint(L, true)), mSide = facadeMat(paint(8, false), {}, 8);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? mMain : mSide)); flatRoof(kit, [ring], Y0 + H, M.roof);
    corniceRing(kit, ring, Y0 + H - 0.1, 0.45, 0.3, M.white);
    kit.add(box(15, 0.35, 1.3), M.white, f.M(L / 2, Y0 + 6.45, -0.6));
    for (const x of [-6.3, -5.5, -2.1, -1.3, 1.3, 2.1, 5.5, 6.3]) kit.add(column(6.4, 0.3, 'corinthian', 12), M.white, f.M(L / 2 + x, Y0 + 6.62, -0.85));
    kit.add(box(15.2, 0.8, 1.2), M.white, f.M(L / 2, Y0 + 13.5, -0.8));
    for (const u of [2.2, L - 2.2]) { kit.add(cyl(1.5, 1.5, 1.2, 16), M.white, f.M(u, Y0 + H + 0.6, 2.2)); kit.add(dome(1.6, 2.6, 'bell', 16), M.slate, f.M(u, Y0 + H + 1.2, 2.2)); kit.add(finial(1.0, 0.2), M.white, f.M(u, Y0 + H + 3.8, 2.2)); }
    extraParts('teatro_sm', H, M.white);
  })();

  // ========================================================= La Merced (neocolonial, blanca)
  (() => {
    const ring = take('la_merced'); if (!ring || usePhoto('la_merced', ring)) return;
    const fi = edgeFacingRoad(map, ring, /^24 de Setiembre/); const f = frame(ring, fi); const L = f.L, H = 14;
    const Ps = new Painter(6, H, 20); Ps.rect(0, 0, 6, H, '#f6f4ef', 0.5); Ps.window(2.2, 5.5, 1.6, 3.8, { arched: true, frame: '#ffffff' }); Ps.cornice(0, 12.9, 6, 0.8, '#ffffff'); Ps.rect(0, 0, 6, 0.7, '#d9d7d0', 0.55); Ps.noise(5, 61);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? null : facadeMat(Ps, {}, 6))); flatRoof(kit, [ring], Y0 + H, M.roof);
    const tw = 5.6, gw = Math.max(8, L - 2 * tw);
    const Pg = new Painter(gw, 21.5, 22); Pg.a.clearRect(0, 0, Pg.W, Pg.H);
    Pg.path((c, P) => { c.moveTo(P.px(0), P.py(0)); c.lineTo(P.px(0), P.py(15.5)); c.quadraticCurveTo(P.px(gw * 0.12), P.py(15.6), P.px(gw * 0.2), P.py(17)); c.quadraticCurveTo(P.px(gw * 0.28), P.py(18.2), P.px(gw * 0.36), P.py(18.3)); c.quadraticCurveTo(P.px(gw * 0.5), P.py(21.4), P.px(gw * 0.64), P.py(18.3)); c.quadraticCurveTo(P.px(gw * 0.72), P.py(18.2), P.px(gw * 0.8), P.py(17)); c.quadraticCurveTo(P.px(gw * 0.88), P.py(15.6), P.px(gw), P.py(15.5)); c.lineTo(P.px(gw), P.py(0)); c.closePath(); }, '#f7f5f0', 0.5);
    Pg.arch(gw / 2 - 3.6, 3.2, 7.2, 12.2, '#e9e7e2', 0.35); Pg.arch(gw / 2 - 3.0, 6.4, 6.0, 8.6, '#2d4f7a', 0.12);
    for (let k = 0; k < 5; k++) Pg.rect(gw / 2 - 3.0 + k * 1.5, 6.4, 0.08, 6, 'rgba(255,255,255,0.35)'); Pg.circle(gw / 2, 12.1, 1.3, '#c9a54a', 0.2);
    Pg.door(gw / 2 - 1.5, 0.3, 3.0, 5.2, '#4a3524'); Pg.rect(gw / 2 - 2.8, 5.8, 5.6, 0.35, '#ffffff', 0.85); Pg.noise(5, 62);
    kit.add(new THREE.PlaneGeometry(gw, 21.5), facadeMat(Pg, { alphaTest: 0.5 }), f.M(L / 2, Y0 + 10.75, -0.6));
    kit.add(box(gw, 15.5, 0.55), M.white, f.M(L / 2, Y0 + 7.75, -0.3)); kit.add(cross(2.2, 0.16), M.iron, f.M(L / 2, Y0 + 21.3, -0.6));
    for (const x of [-2.6, 2.6]) kit.add(column(5.2, 0.28, 'doric', 12), M.white, f.M(L / 2 + x, Y0 + 0.2, -0.95));
    for (const u of [tw / 2, L - tw / 2]) {
      const Pt = new Painter(tw, 23, 20); Pt.rect(0, 0, tw, 23, '#f6f4ef', 0.5); Pt.window(tw / 2 - 0.5, 9, 1.0, 2.2, { arched: true, frame: '#ffffff' }); Pt.window(tw / 2 - 0.4, 15, 0.8, 1.6, { frame: '#ffffff' }); Pt.cornice(0, 22.3, tw, 0.7, '#ffffff'); Pt.rect(0, 0, tw, 0.7, '#d9d7d0', 0.55); Pt.noise(5, 63);
      const mt = facadeMat(Pt); const tr = [f.W(u - tw / 2, -0.8), f.W(u + tw / 2, -0.8), f.W(u + tw / 2, tw - 0.8), f.W(u - tw / 2, tw - 0.8)];
      walls(kit, tr, Y0, Y0 + 23, () => mt); flatRoof(kit, [tr], Y0 + 23, M.white);
      const Pb = new Painter(4.4, 4.4, 24); Pb.rect(0, 0, 4.4, 4.4, '#f6f4ef', 0.5); Pb.arch(1.3, 0.5, 1.8, 3.0, '#23292e', 0.1); Pb.cornice(0, 3.8, 4.4, 0.6, '#ffffff'); const mb = facadeMat(Pb);
      const br = [f.W(u - 2.2, 0.4), f.W(u + 2.2, 0.4), f.W(u + 2.2, 4.8), f.W(u - 2.2, 4.8)]; walls(kit, br, Y0 + 23, Y0 + 27.4, () => mb);
      kit.add(dome(2.1, 2.4, 'hemi', 20), M.white, f.M(u, Y0 + 27.4, 2.6)); kit.add(cross(1.3, 0.1), M.iron, f.M(u, Y0 + 29.7, 2.6));
    }
    for (let u = 0.5; u < L; u += 0.3) kit.add(box(0.04, 2.0, 0.04), M.iron, f.M(u, Y0 + 1.0, -2.2)); kit.add(box(L, 0.07, 0.07), M.iron, f.M(L / 2, Y0 + 1.9, -2.2));
  })();

  // ========================================================= Santo Domingo (9 de Julio 165)
  (() => {
    const ring = take('santo_domingo'); if (!ring || usePhoto('santo_domingo', ring)) return;
    const fi = edgeFacingRoad(map, ring, /^9 de Julio/); const f = frame(ring, fi); const L = f.L, H = 15;
    const Ps = new Painter(6, H, 20); Ps.rect(0, 0, 6, H, '#bdb5a6', 0.5); Ps.pilaster(-0.3, 0, 0.6, 13.6, '#c9c2b4'); Ps.window(2.2, 5.5, 1.6, 4.2, { arched: true, frame: '#cfc8ba' }); Ps.cornice(0, 13.8, 6, 0.9, '#cfc8ba'); Ps.noise(8, 71);
    const Pf = new Painter(L, H, 20); Pf.rect(0, 0, L, H, '#bdb5a6', 0.5); Pf.door(L / 2 - 1.6, 0.4, 3.2, 6.2, '#3f2f22'); Pf.door(L / 2 - 6, 0.4, 2.2, 4.8, '#3f2f22'); Pf.door(L / 2 + 3.8, 0.4, 2.2, 4.8, '#3f2f22'); Pf.window(L / 2 - 0.9, 8.4, 1.8, 3.4, { arched: true, frame: '#cfc8ba' }); Pf.cornice(0, 13.8, L, 0.9, '#cfc8ba'); Pf.noise(8, 72);
    const mF = facadeMat(Pf), mS = facadeMat(Ps, {}, 6);
    const RS = 4.6, pw = Math.min(14, L * 0.45), pd = 0.9;
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? null : mS)); flatRoof(kit, [ring], Y0 + H, M.roof);
    const sr = [f.W(0, 0.05), f.W(L, 0.05), f.W(L, RS), f.W(0, RS)]; walls(kit, sr, Y0, Y0 + H, (i) => (i === 2 ? mF : (i === 0 ? null : mS)));
    for (let k = 0; k < 3; k++) kit.add(box(pw + 2 - k * 0.3, 0.2, RS - k * 0.5), M.granite, f.M(L / 2, Y0 + 0.1 + k * 0.2, RS / 2 + k * 0.25));
    for (const x of [-pw / 2 + 0.8, -pw / 6, pw / 6, pw / 2 - 0.8]) kit.add(column(11.4, 0.7, 'doric', 14), M.grayStone, f.M(L / 2 + x, Y0 + 0.6, pd));
    kit.add(box(pw + 1, 1.8, RS), M.grayStone, f.M(L / 2, Y0 + 12.9, RS / 2)); kit.add(pediment(pw + 1.4, 3.6, RS), M.grayStone, f.M(L / 2, Y0 + 13.8, RS / 2));
    for (const u of [3.4, L - 3.4]) {
      const bw = 6.8; const tr = [f.W(u - bw / 2, 0), f.W(u + bw / 2, 0), f.W(u + bw / 2, bw), f.W(u - bw / 2, bw)];
      const Pt = new Painter(bw, 21, 20); Pt.rect(0, 0, bw, 21, '#bdb5a6', 0.5); Pt.window(bw / 2 - 0.6, 12, 1.2, 2.6, { arched: true, frame: '#cfc8ba' }); Pt.cornice(0, 20.2, bw, 0.8, '#cfc8ba'); Pt.noise(8, 73);
      const mt = facadeMat(Pt); walls(kit, tr, Y0, Y0 + 21, () => mt); flatRoof(kit, [tr], Y0 + 21, M.grayStone);
      const Pd = new Painter(18, 5.5, 18); Pd.rect(0, 0, 18, 5.5, '#bdb5a6', 0.5); for (let x = 1.5; x < 18; x += 4.5) Pd.arch(x - 0.7, 0.8, 1.4, 3.6, '#262a2e', 0.1); Pd.cornice(0, 4.9, 18, 0.6, '#cfc8ba');
      kit.add(new THREE.CylinderGeometry(2.8, 2.8, 5.5, 24, 1, true), facadeMat(Pd), f.M(u, Y0 + 23.75, bw / 2)); kit.add(cyl(3.0, 3.0, 0.4, 24), M.grayStone, f.M(u, Y0 + 26.6, bw / 2));
      kit.add(cyl(2.2, 2.2, 3.0, 20), M.grayStone, f.M(u, Y0 + 28.3, bw / 2)); kit.add(dome(2.3, 3.2, 'bell', 20), M.grayStone, f.M(u, Y0 + 29.8, bw / 2));
      kit.add(cyl(0.5, 0.45, 1.6, 10), M.grayStone, f.M(u, Y0 + 33.7, bw / 2)); kit.add(cross(1.5, 0.12), M.iron, f.M(u, Y0 + 34.5, bw / 2));
    }
  })();

  // ========================================================= Teatro Mercedes Sosa (ex Cine Plaza, San Martín 471)
  (() => {
    const ring = take('mercedes_sosa'); if (!ring || usePhoto('mercedes_sosa', ring)) return;
    const fi = edgeFacingRoad(map, ring, /^San Mart/); const f = frame(ring, fi); const L = f.L, H = 21;
    const P = new Painter(L, H, 22); P.rect(0, 0, L, H, '#f0ede6', 0.5);
    const pw = L * 0.62, px = L * 0.08; P.rect(px, 4.8, pw, H - 4.8, '#b3482f', 0.6);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) P.window(px + 1.3 + c * (pw - 2.2) / 3.4, 6.2 + r * 3.9, 1.3, 2.7, { arched: true, frame: '#f4efe6', fw: 0.15 });
    P.text('PLAZA', px + pw / 2, H - 1.6, 1.6, '#f6f1e6'); for (let r = 0; r < 5; r++) P.window(px + pw + 1.2, 5.6 + r * 3.1, 1.4, 2.0, { frame: '#f4efe6' });
    P.rect(0, 0, L, 4.6, '#2a2d30', 0.3); P.glass(0.8, 0.2, L - 1.6, 3.6); P.noise(5, 81);
    const mF = facadeMat(P), mM = medianera(H); walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? mF : mM)); flatRoof(kit, [ring], Y0 + H, M.roof);
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 64; const sx = sc.getContext('2d'); const g = sx.createLinearGradient(0, 0, 512, 0); g.addColorStop(0, '#e63946'); g.addColorStop(0.5, '#f4a261'); g.addColorStop(1, '#2a9d8f'); sx.fillStyle = g; sx.fillRect(0, 0, 512, 64); sx.fillStyle = '#fff'; sx.font = 'bold 34px Arial'; sx.textAlign = 'center'; sx.fillText('TEATRO MERCEDES SOSA', 256, 44);
    const sTex = new THREE.CanvasTexture(sc); sTex.colorSpace = THREE.SRGBColorSpace;
    kit.add(box(L - 0.4, 1.0, 2.4), M.dark, f.M(L / 2, Y0 + 4.6, -1.2));
    kit.add(new THREE.PlaneGeometry(L - 0.6, 0.9), new THREE.MeshStandardMaterial({ map: sTex, emissive: 0xffffff, emissiveMap: sTex, emissiveIntensity: 0.6 }), f.M(L / 2, Y0 + 4.6, -2.42));
  })();

  // ========================================================= Estación Mitre (frente a Plaza Alberdi)
  (() => {
    const ring = take('estacion_mitre'); if (!ring || usePhoto('estacion_mitre', ring)) return;
    const pl = map.pois.find(p => /Plaza Alberdi/.test(p.name)); const c = ringCentroid(ring);
    const fi = pl ? nearestEdge(ring, pl.x, pl.z) : nearestEdge(ring, c[0], c[1] + 50); const f = frame(ring, fi); const L = f.L, H = 13;
    const paint = (W, main) => {
      const P = new Painter(W, H, 20); P.rect(0, 0, W, H, '#ece2cb', 0.5); P.rect(0, 0, W, 0.8, '#d5cab2', 0.55); P.cornice(0, 5.8, W, 0.55, '#f5eedd');
      const nb = Math.max(2, Math.round(W / 4.4)), bw = W / nb;
      for (let i = 0; i < nb; i++) { const cx = (i + 0.5) * bw; P.door(cx - 1.0, 0.6, 2.0, 4.2, '#5a4632'); P.window(cx - 0.75, 7.0, 1.5, 2.8, { pediment: i % 2 ? 'seg' : 'tri', frame: '#f5eedd' }); P.pilaster(i * bw - 0.22, 0.8, 0.44, 11, '#f1e8d5'); }
      P.cornice(0, 11.6, W, 0.8, '#f5eedd'); P.rect(0, 12.4, W, 0.6, '#ece2cb', 0.5); if (main) P.balustrade(0.5, 12.3, W - 1, 0.7, '#f1e8d5');
      P.noise(6, 91); P.weather(0.12); return P;
    };
    const mMain = facadeMat(paint(L, true)), mSide = facadeMat(paint(8.8, false), {}, 8.8);
    walls(kit, ring, Y0, Y0 + H, (i) => (i === fi ? mMain : mSide)); flatRoof(kit, [ring], Y0 + H, M.roof);
    const pw = Math.min(26, L * 0.45);
    for (let k = 0; k < 8; k++) kit.add(column(5.4, 0.34, 'doric', 12), M.cream, f.M(L / 2 - pw / 2 + 0.6 + k * (pw - 1.2) / 7, Y0 + 0.3, -1.1));
    kit.add(box(pw + 0.6, 0.6, 1.9), M.cream, f.M(L / 2, Y0 + 6.0, -0.9)); kit.add(balusters(pw, 0.9, 0.33), M.cream, f.M(L / 2, Y0 + 6.3, -1.7));
    for (let k = 0; k < 3; k++) kit.add(box(pw + 2 - k * 0.4, 0.2, 0.9), M.granite, f.M(L / 2, Y0 + 0.1 + k * 0.2, -2.1 + k * 0.25));
    const Pc = new Painter(9, 4.5, 30); Pc.a.clearRect(0, 0, Pc.W, Pc.H); Pc.path((cc, P) => { cc.moveTo(P.px(0), P.py(0)); cc.lineTo(P.px(0), P.py(2)); cc.quadraticCurveTo(P.px(4.5), P.py(5.2), P.px(9), P.py(2)); cc.lineTo(P.px(9), P.py(0)); cc.closePath(); }, '#ece2cb', 0.55); Pc.clock(4.5, 2.1, 1.0); Pc.noise(5, 92);
    kit.add(new THREE.PlaneGeometry(9, 4.5), facadeMat(Pc, { alphaTest: 0.5 }), f.M(L / 2, Y0 + H + 2.25, -0.05)); kit.add(box(9, 2.2, 0.5), M.cream, f.M(L / 2, Y0 + H + 1.1, 0.25));
  })();

  // ========================================================= ex Legislatura y Mercado del Norte
  (() => {
    const ring = take('ex_legislatura');
    if (ring && !usePhoto('ex_legislatura', ring)) {
      const P = new Painter(8, 12, 20); P.rect(0, 0, 8, 12, '#f3f0e8', 0.5); P.rustic(0, 0, 8, 5.2, '#ebe6da', 0.55); P.window(3.1, 1.2, 1.8, 3.2, { arched: true, keystone: true, frame: '#fbf9f3' }); P.window(3.2, 6.6, 1.6, 3.2, { arched: true, frame: '#fbf9f3' }); P.cornice(0, 5.2, 8, 0.5, '#fbf9f3'); P.cornice(0, 10.8, 8, 1.0, '#fbf9f3'); P.noise(6, 95);
      const m = facadeMat(P, {}, 8); walls(kit, ring, Y0, Y0 + 12, () => m); flatRoof(kit, [ring], Y0 + 12, M.roof); balustradeRing(kit, ring, Y0 + 12, 0.9, M.balus);
    }
    const rm = take('mercado_norte');
    if (rm && !usePhoto('mercado_norte', rm)) {
      const P = new Painter(12, 10, 18); P.rect(0, 0, 12, 10, '#e7e0d0', 0.5); P.rect(0, 0, 12, 4.2, '#d9d1bf', 0.5); P.glass(0.6, 0.4, 10.8, 3.2); P.rect(0, 4.4, 12, 0.4, '#f2ecdf', 0.8);
      P.glass(0.8, 5.6, 10.4, 2.2); for (let x = 0.8; x < 11.3; x += 1.3) P.rect(x, 5.6, 0.12, 2.2, '#f2ecdf', 0.6); P.cornice(0, 9.0, 12, 1.0, '#f2ecdf'); P.noise(6, 97);
      const m = facadeMat(P, {}, 12); walls(kit, rm, Y0, Y0 + 10, () => m); flatRoof(kit, [rm], Y0 + 10, M.roof);
    }
  })();

  // ========================================================= Estatua de la Libertad (Lola Mora) y Fuente de los Leones
  (() => {
    const s = map.statue; const S = (x, y, z, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(s.x + x, 0.15 + y, s.z + z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1));
    const W = -Math.PI / 2; // la figura mira al oeste, hacia la Casa de Gobierno
    kit.add(box(6.2, 0.35, 6.2), M.granite, S(0, 0.17, 0)); kit.add(box(5.0, 0.35, 5.0), M.granite, S(0, 0.52, 0)); kit.add(box(3.8, 1.3, 3.8), M.granite, S(0, 1.35, 0));
    kit.add(box(0.05, 0.9, 1.0), M.bell, S(-1.93, 1.4, 0)); // escudo de bronce en el frente
    kit.add(boxUV(2.5, 3.2, 2.5), M.granite, S(0, 3.6, 0)); kit.add(box(3.0, 0.45, 3.0), M.granite, S(0, 5.43, 0)); kit.add(box(2.4, 0.35, 2.4), M.granite, S(0, 5.83, 0));
    statueFigure(kit, M.marble, S(0, 6.0, 0, W).multiply(new THREE.Matrix4().makeScale(1.55, 1.55, 1.55)));
    kit.add(box(0.6, 0.12, 0.35), M.marble, S(-0.5, 6.06, 0.45)); // grilletes y cadenas rotas a sus pies
    // cuadrado de bolardos con cadenas alrededor del basamento (9 × 9 m)
    const Q = 4.5;
    for (let i = -2; i <= 2; i++) for (const [x, z] of [[i * Q / 2, -Q], [i * Q / 2, Q], [-Q, i * Q / 2], [Q, i * Q / 2]]) kit.add(cyl(0.09, 0.11, 0.75, 8), M.iron, S(x, 0.37, z));
    for (const [ax, az, bx2, bz2] of [[-Q, -Q, Q, -Q], [Q, -Q, Q, Q], [Q, Q, -Q, Q], [-Q, Q, -Q, -Q]]) for (let k = 0; k < 4; k++) {
      const x0 = ax + (bx2 - ax) * k / 4, z0 = az + (bz2 - az) * k / 4, x1 = ax + (bx2 - ax) * (k + 1) / 4, z1 = az + (bz2 - az) * (k + 1) / 4;
      const L = Math.hypot(x1 - x0, z1 - z0); const g = cyl(0.018, 0.018, L, 5); g.rotateZ(Math.PI / 2); g.rotateY(-Math.atan2(z1 - z0, x1 - x0)); kit.add(g, M.iron, S((x0 + x1) / 2, 0.55, (z0 + z1) / 2));
    }
    if (map.fountain) {
      const fo = map.fountain; const F = (x, y, z) => T(fo.x + x, 0.15 + y, fo.z + z);
      kit.add(new THREE.CylinderGeometry(fo.r, fo.r, 0.7, 36, 1, true), M.granite, F(0, 0.35, 0));
      const lip = new THREE.TorusGeometry(fo.r, 0.22, 6, 36); lip.rotateX(Math.PI / 2); kit.add(lip, M.granite, F(0, 0.72, 0));
      const w = new THREE.CircleGeometry(fo.r - 0.1, 36); w.rotateX(-Math.PI / 2); kit.add(w, M.water, F(0, 0.55, 0));
      kit.add(cyl(0.7, 0.5, 2.2, 14), M.granite, F(0, 1.2, 0)); kit.add(cyl(2.2, 1.9, 0.35, 20), M.granite, F(0, 2.3, 0));
      kit.add(cyl(0.35, 0.3, 1.4, 12), M.granite, F(0, 3.1, 0)); kit.add(cyl(1.1, 0.9, 0.25, 16), M.granite, F(0, 3.85, 0));
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const lion = new THREE.SphereGeometry(0.42, 10, 8); lion.scale(1.3, 1, 0.9); kit.add(lion, M.granite, F(Math.cos(a) * 1.2, 1.35, Math.sin(a) * 1.2)); }
    }
  })();

  // ========================================================= Edificios de referencia del microcentro (según fotos y descripciones)
  // Constructor genérico: fachada pintada con relieve sobre el lado que da a la calle, laterales como medianera o fachada simple.
  const nearestToPoint = (ring, x, z) => nearestEdge(ring, x, z);
  const refBuilding = (lm, cfg) => {
    const ring = take(lm); if (!ring || usePhoto(lm, ring)) return;
    const fi = cfg.faceAt ? nearestToPoint(ring, cfg.faceAt[0], cfg.faceAt[1]) : edgeFacingRoad(map, ring, cfg.road);
    const f = frame(ring, fi); const L = f.L, H = cfg.H;
    const P = new Painter(L, H, cfg.ppm || 18); cfg.paint(P, L, H, true);
    const mF = facadeMat(P);
    let mS = null;
    if (cfg.sideStyle === 'fachada') { const Ps = new Painter(9, H, 16); cfg.paint(Ps, 9, H, false); mS = facadeMat(Ps, {}, 9); }
    const mMed = medianera(H);
    walls(kit, ring, Y0, Y0 + H, (i, Li) => (i === fi ? mF : (cfg.sideStyle === 'fachada' && Li > 6 ? mS : mMed)));
    flatRoof(kit, [ring], Y0 + H, cfg.roofMat || M.roof);
    if (cfg.extra) cfg.extra(f, L, H, ring);
  };
  const bays = (P, W, bw, fn) => { const nb = Math.max(1, Math.round(W / bw)), w = W / nb; for (let i = 0; i < nb; i++) fn((i + 0.5) * w, i, nb, w); };

  // Jockey Club (San Martín 451, 1916): neobarroco francés, 3 pisos de piedra gris y mansarda de pizarra, balcones de hierro curvos
  refBuilding('jockey_club', {
    road: /^San Mart/, H: 15,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#b9b4aa', 0.5); P.rustic(0, 0, W, 5, '#aea99e', 0.55); P.cornice(0, 5, W, 0.4, '#c8c3b8'); P.cornice(0, H - 0.9, W, 0.9, '#c8c3b8');
      bays(P, W, 3.4, (cx, i, nb) => {
        if (i === Math.floor(nb / 2)) P.door(cx - 1.1, 0.2, 2.2, 4.0, '#3b2c22'); else P.window(cx - 0.8, 1.2, 1.6, 3.0, { arched: true, keystone: true, frame: '#c8c3b8', bars: true });
        P.window(cx - 0.75, 5.9, 1.5, 3.0, { pediment: i % 2 ? 'seg' : 'tri', frame: '#c8c3b8', balcony: true, sill: true });
        P.window(cx - 0.7, 10.0, 1.4, 2.6, { frame: '#c8c3b8', balcony: i % 2 === 0, sill: true });
      });
      P.noise(6, 201); P.weather(0.14);
    },
    extra: (f, L, H) => { // mansarda de pizarra con lucarnas
      const D = 9; kit.add(box(L, 0.3, D), M.stone, f.M(L / 2, Y0 + H + 0.15, D / 2));
      const g = new THREE.CylinderGeometry(0.62, 0.9, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(L * 0.99, 3.6, D * 0.95); kit.add(g, M.slate, f.M(L / 2, Y0 + H + 2.1, D / 2));
      for (let x = 2; x < L - 1.5; x += 3.4) { kit.add(box(1.2, 1.6, 1.0), M.stone, f.M(x, Y0 + H + 1.3, 0.9)); kit.add(new THREE.ConeGeometry(0.9, 0.7, 4).rotateY(Math.PI / 4), M.slate, f.M(x, Y0 + H + 2.45, 0.9)); }
    },
  });
  // Federación Económica (San Martín 427, 1924): plateresco español, 2 pisos, revoque ocre, portal de piedra labrada, parapeto ornamentado
  refBuilding('federacion_economica', {
    road: /^San Mart/, H: 10.5,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#c9a25e', 0.5); P.rect(0, 0, W, 0.8, '#b08a4c', 0.55); P.cornice(0, 4.6, W, 0.35, '#e0c592');
      const pw = 3.6; P.rect(W / 2 - pw / 2, 0, pw, 8.4, '#d8c8a4', 0.62); P.door(W / 2 - 1.0, 0.3, 2.0, 3.9, '#4a3525');
      for (const sd of [-1, 1]) { P.pilaster(W / 2 + sd * 1.45 - 0.2, 0.3, 0.4, 7.6, '#e7dcc2'); P.circle(W / 2 + sd * 1.1, 7.2, 0.35, '#b99b62', 0.65); }
      P.window(W / 2 - 0.7, 5.2, 1.4, 2.4, { arched: true, frame: '#e7dcc2', balcony: true });
      bays(P, W, 3.3, (cx) => { if (Math.abs(cx - W / 2) < 2.5) return; P.window(cx - 0.65, 1.3, 1.3, 2.6, { frame: '#e0c592', bars: true }); P.window(cx - 0.6, 5.4, 1.2, 2.3, { frame: '#e0c592', pediment: 'seg' }); });
      P.cornice(0, H - 1.3, W, 0.5, '#e0c592'); P.balustrade(0.3, H - 0.8, W - 0.6, 0.8, '#e7dcc2'); P.noise(6, 202); P.weather(0.12);
    },
  });
  // Ex Hotel Plaza (San Martín 435, c. 1920): ecléctico con toques art nouveau, 4 pisos y torre ornamentada arriba
  refBuilding('hotel_plaza', {
    road: /^San Mart/, H: 16,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#e3d3b5', 0.5); P.rect(0, 0, W, 4.2, '#d6c19c', 0.55); P.glass(0.6, 0.4, W - 1.2, 3.2); P.cornice(0, 4.2, W, 0.35, '#efe3ca');
      for (let fl = 0; fl < 3; fl++) bays(P, W, 3.0, (cx, i) => P.window(cx - 0.6, 5.0 + fl * 3.6, 1.2, 2.5, { arched: fl === 2, frame: '#f2e8d4', balcony: (i + fl) % 2 === 0, sill: true }));
      P.cornice(0, H - 0.8, W, 0.8, '#f2e8d4'); P.noise(6, 203); P.weather(0.12);
    },
    extra: (f, L, H) => { // torre con cúpula en el eje de la fachada
      kit.add(box(3.6, 4.5, 3.6), M.cream, f.M(L / 2, Y0 + H + 2.25, 2.2));
      kit.add(dome(1.9, 2.4, 'bell', 16), M.slate, f.M(L / 2, Y0 + H + 4.5, 2.2)); kit.add(finial(1.2, 0.12), M.iron, f.M(L / 2, Y0 + H + 6.9, 2.2));
      for (const sd of [-1, 1]) kit.add(box(0.2, 3.2, 0.2), M.white, f.M(L / 2 + sd * 1.6, Y0 + H + 2.0, 0.35));
    },
  });
  // Caja Popular de Ahorros (San Martín 469, 1939): art déco escalonado de piedra clara, friso de triglifos, dos medallones, tres ventanales altos
  refBuilding('caja_popular', {
    road: /^San Mart/, H: 19,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#ddd4c2', 0.5); for (let y = 0.5; y < H; y += 0.6) P.rect(0, y, W, 0.02, 'rgba(0,0,0,0.07)', 0.48);
      P.rect(W / 2 - 3.6, 0, 7.2, 15, '#e6ded0', 0.58);
      for (let k = -1; k <= 1; k++) { P.glass(W / 2 + k * 2.3 - 0.8, 0.8, 1.6, 12.8, 0); for (let y = 2; y < 13.5; y += 1.3) P.rect(W / 2 + k * 2.3 - 0.8, y, 1.6, 0.08, '#cfc6b4', 0.6); }
      for (let x = 0.3; x < W; x += 0.7) P.rect(x, 15.3, 0.3, 0.8, '#c9bfae', 0.62);
      for (const sd of [-1, 1]) P.circle(W / 2 + sd * (W * 0.36), 11, 0.9, '#cbbfa8', 0.66);
      P.cornice(0, 16.3, W, 0.5, '#efe8da'); P.noise(5, 204);
    },
    extra: (f, L, H) => { kit.add(box(L * 0.7, 3.5, 8), M.cream, f.M(L / 2, Y0 + H + 1.75, 6)); kit.add(box(L * 0.4, 2.6, 5), M.cream, f.M(L / 2, Y0 + H + 4.8, 7)); },
  });
  // Ex Banco de la Provincia (San Martín y Laprida, 1928): color piedra, 3 pisos, portal de esquina en arco con frontón y reloj
  refBuilding('ex_banco_provincia', {
    road: /^Laprida/, H: 14, sideStyle: 'fachada',
    paint: (P, W, H, main) => {
      P.rect(0, 0, W, H, '#d6c8a8', 0.5); P.rustic(0, 0, W, 4.4, '#cbbc99', 0.55); P.cornice(0, 4.4, W, 0.4, '#e6dcc4');
      bays(P, W, 3.4, (cx) => { P.window(cx - 0.8, 1.0, 1.6, 2.9, { arched: true, keystone: true, frame: '#e6dcc4', bars: true }); P.window(cx - 0.75, 5.3, 1.5, 2.8, { pediment: 'tri', frame: '#e6dcc4', sill: true }); P.window(cx - 0.7, 9.4, 1.4, 2.4, { frame: '#e6dcc4', sill: true }); });
      if (main) { P.door(W - 3.4, 0.2, 2.6, 4.0, '#3d2d22'); P.clock(W - 2.1, 12.1, 0.8); }
      P.cornice(0, H - 1.0, W, 1.0, '#ece3cf'); P.noise(6, 205); P.weather(0.12);
    },
    extra: (f, L, H) => { kit.add(pediment(4.2, 1.4, 0.6), M.beige, f.M(L - 2.1, Y0 + H, -0.2)); },
  });
  // Casa Padilla (25 de Mayo 36/50): italianizante de una planta, carmesí con pilastras blancas, parapeto con balaustrada, 3 puertas verdes en arco
  refBuilding('casa_padilla', {
    road: /^25 de Mayo/, H: 6.5,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#8f2333', 0.5); P.rect(0, 0, W, 0.6, '#7a1d2b', 0.55);
      bays(P, W, W / 5, (cx, i, nb) => { P.pilaster(cx - W / (2 * nb) - 0.15, 0.6, 0.3, 4.6, '#f2eee4'); if (i % 2 === 1 || nb < 4) P.arch(cx - 0.8, 0.2, 1.6, 3.6, '#2f6b46', 0.3); else P.window(cx - 0.6, 1.2, 1.2, 2.4, { arched: true, frame: '#f2eee4', bars: true }); });
      P.cornice(0, 5.0, W, 0.4, '#f2eee4'); P.balustrade(0.2, 5.4, W - 0.4, 0.9, '#f2eee4'); P.noise(5, 206);
    },
  });
  // Museo Timoteo Navarro (9 de Julio 44, ex banco de 1908): dos plantas, blanco sobre basamento gris almohadillado, acceso con columnas y balcón
  refBuilding('timoteo_navarro', {
    road: /^9 de Julio/, H: 10.5,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#f1eee6', 0.5); P.rustic(0, 0, W, 4.4, '#9a9994', 0.55); P.cornice(0, 4.4, W, 0.4, '#faf8f2');
      P.door(W / 2 - 1.0, 0.2, 2.0, 3.8, '#3b2e25'); for (const sd of [-1, 1]) P.pilaster(W / 2 + sd * 1.6 - 0.2, 0.2, 0.4, 4.2, '#bdbcb6');
      bays(P, W, 3.3, (cx) => { if (Math.abs(cx - W / 2) > 1.8) P.window(cx - 0.7, 1.2, 1.4, 2.5, { arched: true, frame: '#c9c8c2', bars: true }); P.window(cx - 0.7, 5.3, 1.4, 2.8, { pediment: 'seg', frame: '#faf8f2', balcony: Math.abs(cx - W / 2) < 1.8 }); });
      P.cornice(0, H - 1.1, W, 0.7, '#faf8f2'); P.balustrade(0.3, H - 0.5, W - 0.6, 0.5, '#faf8f2'); P.noise(5, 207);
    },
  });
  // Palacio de Correos (25 de Mayo y Córdoba, 1939): ladrillo rojo con molduras crema y torre almenada con reloj de cuatro caras
  refBuilding('correo', {
    road: /^C.rdoba/, H: 14, sideStyle: 'fachada',
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#9a4a36', 0.5); P.bricks?.(0, 0, W, H); for (let y = 0.3; y < H; y += 0.26) P.rect(0, y, W, 0.025, 'rgba(60,30,20,0.35)', 0.48);
      P.rect(0, 0, W, 1.0, '#e2d5bb', 0.56); P.cornice(0, 4.6, W, 0.35, '#e2d5bb'); P.cornice(0, H - 1.0, W, 0.6, '#e2d5bb');
      bays(P, W, 3.6, (cx) => { P.window(cx - 0.8, 1.4, 1.6, 2.7, { arched: true, frame: '#e2d5bb' }); P.window(cx - 0.75, 5.5, 1.5, 2.7, { frame: '#e2d5bb', sill: true }); P.window(cx - 0.7, 9.4, 1.4, 2.3, { frame: '#e2d5bb', sill: true }); });
      for (let x = 0; x < W; x += 1.2) P.rect(x, H - 0.4, 0.6, 0.4, '#e2d5bb', 0.6); P.noise(6, 208);
    },
    extra: (f, L, H, ring) => { // torre en la esquina de 25 de Mayo y Córdoba
      const dRoad = (p, re) => { let d = 1e9; for (const e of map.edges) { if (!re.test(e.name)) continue; for (const q of e.pts) d = Math.min(d, Math.hypot(q[0] - p[0], q[1] - p[1])); } return d; };
      let best = ring[0], bd = 1e9; for (const p of ring) { const d = dRoad(p, /^25 de Mayo/) + dRoad(p, /^C.rdoba/); if (d < bd) { bd = d; best = p; } }
      const cc = ringCentroid(ring); const dx = cc[0] - best[0], dz = cc[1] - best[1], dl = Math.hypot(dx, dz) || 1; const c = [best[0] + dx / dl * 4.2, best[1] + dz / dl * 4.2]; const T0 = (y) => T(c[0], Y0 + y, c[1]);
      const brick = matStd({ color: 0x9a4a36, roughness: 0.85 }); const clockP = new Painter(2.6, 2.6, 60); clockP.rect(0, 0, 2.6, 2.6, '#9a4a36'); clockP.clock(1.3, 1.3, 1.15); const clockM = facadeMat(clockP);
      kit.add(box(6, 12, 6), brick, T0(H + 6)); kit.add(box(6.6, 0.5, 6.6), M.cream, T0(H + 12.2));
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; kit.add(new THREE.PlaneGeometry(2.6, 2.6), clockM, T(c[0] + Math.sin(a) * 3.02, Y0 + H + 9.5, c[1] + Math.cos(a) * 3.02).multiply(new THREE.Matrix4().makeRotationY(a))); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; kit.add(box(0.8, 1.0, 0.5), M.cream, T(c[0] + Math.cos(a) * 3.0, Y0 + H + 12.95, c[1] + Math.sin(a) * 3.0)); }
    },
  });
  // Palacio de Tribunales (1939, al sur de Plaza Yrigoyen): bloque largo y pálido, neoclásico despojado de 3 pisos, accesos con columnas y cúpula art déco escalonada
  refBuilding('tribunales', {
    faceAt: [-150, 740], H: 15, sideStyle: 'fachada',
    paint: (P, W, H, main) => {
      P.rect(0, 0, W, H, '#e7e1d3', 0.5); P.rect(0, 0, W, 1.2, '#d8d1c0', 0.56); P.cornice(0, H - 1.2, W, 1.2, '#f1ece2');
      bays(P, W, 3.8, (cx) => { P.window(cx - 0.8, 1.8, 1.6, 2.6, { frame: '#f1ece2' }); P.window(cx - 0.8, 6.2, 1.6, 2.8, { frame: '#f1ece2' }); P.window(cx - 0.75, 10.4, 1.5, 2.2, { frame: '#f1ece2' }); });
      if (main) { P.rect(W / 2 - 9, 0, 18, 12.6, '#efe9dd', 0.6); for (let k = 0; k < 3; k++) P.door(W / 2 - 5.2 + k * 4.2, 0.4, 2.2, 5.0, '#3a2e26'); }
      P.noise(5, 209);
    },
    extra: (f, L, H) => {
      for (let k = 0; k < 6; k++) kit.add(column(11.6, 0.42, 'doric', 12), M.cream, f.M(L / 2 - 7.5 + k * 3, Y0 + 0.2, -1.6));
      kit.add(box(17.5, 1.2, 3.2), M.cream, f.M(L / 2, Y0 + 12.4, -1.0));
      const D = 16; let y = Y0 + H, r = 7;
      for (let k = 0; k < 3; k++) { const g = new THREE.CylinderGeometry(r * 0.94, r, 2.2, 8); g.rotateY(Math.PI / 8); kit.add(g, M.cream, f.M(L / 2, y + 1.1, D)); y += 2.2; r *= 0.72; }
      kit.add(dome(r * 1.05, r * 1.1, 'hemi', 16), M.copper, f.M(L / 2, y, D));
    },
  });
  // Colegio Nacional Bartolomé Mitre (1907–14): italianizante; acceso por Muñecas con tres puertas entre medias columnas toscanas; cúpula del observatorio
  refBuilding('colegio_nacional', {
    road: /Mu.ecas/, H: 11, sideStyle: 'fachada',
    paint: (P, W, H, main) => {
      P.rect(0, 0, W, H, '#e3cf9f', 0.5); P.rect(0, 0, W, 0.9, '#c9b381', 0.55); P.cornice(0, 5.2, W, 0.4, '#f1e6c8');
      bays(P, W, 3.8, (cx, i) => { P.pilaster(cx - 1.9, 0.9, 0.35, 9.2, '#f1e6c8'); P.window(cx - 0.75, 1.5, 1.5, 2.8, { arched: true, frame: '#f1e6c8', bars: true }); P.window(cx - 0.7, 6.0, 1.4, 2.8, { arched: true, keystone: true, frame: '#f1e6c8' }); });
      if (main) { P.rect(W / 2 - 6, 0, 12, 10.4, '#ecdcb2', 0.6); for (let k = -1; k <= 1; k++) { P.arch(W / 2 + k * 3.6 - 1.0, 0.3, 2.0, 4.2, '#40352a', 0.3); } for (let k = 0; k < 4; k++) P.pilaster(W / 2 - 5.6 + k * 3.6, 0.3, 0.45, 9.8, '#f6eed6'); }
      P.cornice(0, H - 1.0, W, 1.0, '#f1e6c8'); P.noise(5, 210); P.weather(0.1);
    },
    extra: (f, L, H) => { kit.add(pediment(13, 2.2, 0.8), M.cream, f.M(L / 2, Y0 + H, 0.3)); kit.add(cyl(2.6, 2.6, 2.4, 20), M.cream, f.M(L * 0.7, Y0 + H + 1.2, 18)); kit.add(dome(2.8, 2.6, 'hemi', 20), M.copper, f.M(L * 0.7, Y0 + H + 2.4, 18)); },
  });

  // Edificio La Continental (Laprida 110 y San Martín, 1938-39, Togneri y Roca): racionalista, locales en PB + 7 pisos de departamentos.
  // Sin foto libre: fachada lisa clara con ventanas apaisadas y persianas, losas marcadas (aproximado).
  refBuilding('la_continental', {
    road: /^San Mart/, H: 26, sideStyle: 'fachada',
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#e8e2d4', 0.5); P.rect(0, 0, W, 4.3, '#cfc8b8', 0.55);
      bays(P, W, 3.6, (cx) => { P.rect(cx - 1.6, 0.25, 3.2, 3.2, '#39434a', 0.2); P.glass(cx - 1.5, 0.3, 3.0, 3.0, false, '#34424c'); P.rect(cx - 1.75, 3.55, 3.5, 0.55, '#f2eee4', 0.75); });
      for (let fl = 0; fl < 7; fl++) {
        const y = 4.3 + fl * 3.0; P.rect(0, y + 2.85, W, 0.15, '#f4f1e9', 0.7);
        bays(P, W, 3.6, (cx, i) => { P.window(cx - 1.05, y + 0.95, 2.1, 1.45, { frame: '#f4f1e9', fw: 0.08, tone: '#2e3a42' }); P.rect(cx - 1.05, y + 1.95 - (i % 3) * 0.25, 2.1, 0.45 + (i % 3) * 0.25, '#b9b4a8', 0.4); });
      }
      P.cornice(0, H - 0.6, W, 0.6, '#f4f1e9'); P.noise(4, 211); P.weather(0.1);
    },
  });
  // Casa Nougués (Ente Tucumán Turismo): fachada pintada sólo si falta la foto
  refBuilding('ente_turismo', {
    road: /^24 de Setiembre/, H: 14,
    paint: (P, W, H) => {
      P.rect(0, 0, W, H, '#d9d0c1', 0.5); P.rect(0, 0, W, 4.2, '#f1eee7', 0.55); P.cornice(0, 4.2, W, 0.35, '#ebe4d6');
      bays(P, W, 4.2, (cx) => { P.window(cx - 0.8, 1.0, 1.6, 2.6, { frame: '#e8e2d6' }); P.window(cx - 0.75, 5.2, 1.5, 3.0, { arched: true, frame: '#e8e2d6', balcony: '#2a2a2a' }); P.window(cx - 0.7, 9.4, 1.4, 2.6, { frame: '#e8e2d6', balcony: '#2a2a2a' }); });
      P.cornice(0, H - 0.8, W, 0.8, '#ebe4d6'); P.noise(5, 212);
    },
  });
  // Ex Gran Hotel Corona (24 de Septiembre y 9 de Julio, frente a la plaza): 10 pisos = basamento de 2 niveles + torre de 8.
  // Sin foto libre usable (la de 2012 la tapa un árbol en parte): modelo según esa foto y La Gaceta (2004). Basamento en toda la
  // esquina: PB vidriada retirada entre columnas, primer piso saliente revocado gris beige con una logia oscura hacia 9 de Julio;
  // torre del lado este (pegada a la Casa Nougués), apenas retirada, con placas claras y filas de ventanas de aluminio oscuro.
  (() => {
    const ring = take('hotel_corona'); if (!ring) return;
    const fi = edgeFacingRoad(map, ring, /^24 de Setiembre/); const f = frame(ring, fi); const L = f.L;
    const HP = 7.6, NF = 8, FH = 3.05, HT = NF * FH, SET = 3.0, TD = 15;
    const TW = Math.min(20, L - 4), eastAtP1 = (f.p1[0] - f.p0[0]) * 0.9799 + (f.p1[1] - f.p0[1]) * 0.1995 > 0;
    const podium = (W, front) => {
      const P = new Painter(W, HP, 18); P.rect(0, 0, W, HP, '#c9c3b6', 0.5);
      P.rect(0, 0, W, 4.2, '#2d353b', 0.15); for (let x = 0.3; x < W - 1; x += 2.2) P.glass(x, 0.3, 1.9, 3.6, false, '#27313a');
      for (let x = 1.5; x < W - 0.5; x += 3.0) P.rect(x - 0.22, 0, 0.44, 4.2, '#d8d4cb', 0.7); // columnas (pilotis)
      P.rect(0, 4.2, W, 3.4, '#cbc4b5', 0.62);
      if (front) { // logia del primer piso hacia la esquina (derecha, vista desde la calle) y paño liso del lado de la Casa Nougués
        const x0 = W * 0.5; P.rect(x0, 4.5, W - x0 - 0.4, 2.8, '#3a4046', 0.2); for (let x = x0 + 0.2; x < W - 0.5; x += 3.0) P.rect(x, 4.5, 0.4, 2.8, '#d3cdc1', 0.7);
      } else for (let x = 0.8; x < W - 2.5; x += 3.2) P.window(x, 5.0, 2.2, 1.7, { frame: '#e3dfd6', fw: 0.08, tone: '#303b43', sill: false });
      P.rect(0, HP - 0.3, W, 0.3, '#e3dfd6', 0.75); P.noise(5, 213); return facadeMat(P, {}, 0);
    };
    const tower = (W, withWindows) => {
      const P = new Painter(W, HT, 16); P.rect(0, 0, W, HT, '#e4e3de', 0.5);
      for (let k = 0; k < NF; k++) {
        const y = k * FH; P.rect(0, y + FH - 0.04, W, 0.04, 'rgba(0,0,0,0.12)'); for (let x = 0; x < W; x += 1.2) P.rect(x, y, 0.02, FH, 'rgba(0,0,0,0.08)'); // juntas de placas
        if (withWindows) for (let x = 0.5; x < W - 1.2; x += 2.4) { P.rect(x - 0.06, y + 1.05, 1.52, 1.62, '#8d9296', 0.35); P.glass(x, y + 1.1, 1.4, 1.5, false, '#2a333b'); }
      }
      // placas faltantes o manchadas (se ven en la foto de 2012)
      let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < W * HT / 60; i++) P.rect(Math.floor(r() * W / 1.2) * 1.2, Math.floor(r() * NF) * FH + (r() < 0.5 ? 0 : 2.7), 1.2, 0.35, 'rgba(120,120,115,0.35)');
      P.noise(4, 214); return facadeMat(P, {}, 0);
    };
    const road9 = (a, b) => { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let d = 1e9; for (const e of map.edges) { if (!/^9 de Julio/.test(e.name)) continue; for (let k = 1; k < e.pts.length; k++) { const p = e.pts[k - 1], q = e.pts[k]; const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz || 1; let u = ((mx - p[0]) * dx + (mz - p[1]) * dz) / L2; u = Math.max(0, Math.min(1, u)); d = Math.min(d, Math.hypot(p[0] + u * dx - mx, p[1] + u * dz - mz)); } } return d < 16; };
    const mPf = podium(L, true), mPs = podium(12, false), mT = tower(TW, true), mTs = tower(12, true), mTb = tower(12, false), mMed = medianera(HP);
    walls(kit, ring, Y0, Y0 + HP, (i, Li) => (i === fi ? mPf : (road9(ring[i], ring[(i + 1) % ring.length]) || Li < 5) ? mPs : mMed)); flatRoof(kit, [ring], Y0 + HP, M.roof);
    // torre: del lado este (junto a la Casa Nougués), retirada SET m del frente
    const ua = eastAtP1 ? L - 0.6 - TW : 0.6, ub = ua + TW;
    const tr = [f.W(ua, SET), f.W(ub, SET), f.W(ub, SET + TD), f.W(ua, SET + TD)];
    walls(kit, tr, Y0 + HP, Y0 + HP + HT, (i) => { const a = tr[i], b = tr[(i + 1) % 4]; const Li = Math.hypot(b[0] - a[0], b[1] - a[1]); return Li > TD + 1 ? mT : mTb; });
    flatRoof(kit, [tr], Y0 + HP + HT, M.roof);
    kit.add(boxUV(6, 3, 5), M.white, f.M((ua + ub) / 2, Y0 + HP + HT + 1.5, SET + 8)); // sala de máquinas
    kit.add(cyl(0.06, 0.04, 6, 6), M.iron, f.M(ua + 3, Y0 + HP + HT + 3, SET + 5)); // antena
    // baranda de la terraza del basamento, delante de la torre
    kit.add(box(L - 0.4, 0.05, 0.05), M.iron, f.M(L / 2, Y0 + HP + 1.05, 0.3)); for (let u = 0.3; u < L; u += 1.6) kit.add(box(0.05, 1.05, 0.05), M.iron, f.M(u, Y0 + HP + 0.52, 0.3));
  })();

  kit.build(group);
  return { group, replaced, setNight: () => { } };
}
