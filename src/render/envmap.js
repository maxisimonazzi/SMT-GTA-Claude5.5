// Mapa de entorno para reflejos de autos (pintura y vidrios): cielo del horario elegido, sol, siluetas
// de edificios en el horizonte y suelo urbano. Se prefiltra con PMREM una vez por cambio de horario.
import * as THREE from 'three';

const hex = (c) => '#' + new THREE.Color(c).getHexString();
export function makeEnvMap(renderer, p, sunDir) {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const night = p.night || 0;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, hex(p.zenith)); g.addColorStop(0.42, hex(new THREE.Color(p.zenith).lerp(new THREE.Color(p.horizon), 0.75)));
  g.addColorStop(0.5, hex(p.horizon)); g.addColorStop(0.505, hex(new THREE.Color(p.ground).multiplyScalar(0.55)));
  g.addColorStop(1, hex(new THREE.Color(p.ground).multiplyScalar(0.3)));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // sol / luna
  if (sunDir && sunDir.y > -0.05) {
    const u = (Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5) * W, v = (0.5 - Math.asin(Math.min(1, sunDir.y)) / Math.PI) * H;
    const rg = x.createRadialGradient(u, v, 0, u, v, night > 0.5 ? 10 : 34);
    rg.addColorStop(0, night > 0.5 ? 'rgba(220,230,255,0.9)' : 'rgba(255,250,235,1)'); rg.addColorStop(1, 'rgba(255,240,210,0)');
    x.fillStyle = rg; x.fillRect(u - 40, v - 40, 80, 80);
  }
  // edificios en el horizonte (rompen el reflejo como en una ciudad)
  let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const bc = new THREE.Color(p.horizon).lerp(new THREE.Color(0x3a3c40), night > 0.5 ? 0.85 : 0.55);
  for (let px = 0; px < W;) {
    const w = 5 + r() * 22, h = 6 + r() * 34 * (r() < 0.2 ? 1.8 : 1);
    const k = 0.8 + r() * 0.4; x.fillStyle = hex(bc.clone().multiplyScalar(k)); x.fillRect(px, H / 2 - h, w, h + 1);
    if (night > 0.5) { x.fillStyle = 'rgba(255,200,120,0.85)'; for (let i = 0; i < w * h / 40; i++) x.fillRect(px + r() * (w - 2), H / 2 - h + r() * (h - 2), 1.5, 1.5); }
    px += w + r() * 2;
  }
  if (night > 0.5) { const hg = x.createLinearGradient(0, H / 2 - 30, 0, H / 2); hg.addColorStop(0, 'rgba(255,150,70,0)'); hg.addColorStop(1, 'rgba(255,150,70,0.35)'); x.fillStyle = hg; x.fillRect(0, H / 2 - 30, W, 30); }
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer); const rt = pm.fromEquirectangular(tex); pm.dispose(); tex.dispose();
  return rt; // WebGLRenderTarget: usar rt.texture
}
