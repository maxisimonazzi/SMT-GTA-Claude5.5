// Peatones: caminan por las veredas (anillos de manzana), cruzan por las esquinas respetando
// semáforos, pasean por plazas, esquivan autos, huyen si hay peligro y pueden ser atropellados.
import { Polyline, clamp, pick, randRange, damp, dampAngle, pointInRing, segSegT } from '../core/util.js';
import { randomLook } from '../peds/pedRender.js';

const TMP = [0, 0, 0, 0];
let PID = 1;


export class Peds {
  constructor(game) {
    this.game = game; this.list = []; this.net = game.net; this.col = game.col;
    // anillos de vereda cerrados
    this.loops = game.map.pedLoops.map(r => new Polyline(r.concat([r[0]])));
    this.cell = 50; this.grid = new Map();
    this.loops.forEach((pl, li) => { for (let k = 0; k < pl.pts.length - 1; k++) { const p = pl.pts[k]; const key = Math.floor(p[0] / this.cell) + ',' + Math.floor(p[1] / this.cell); let a = this.grid.get(key); if (!a) { a = []; this.grid.set(key, a); } if (a[a.length - 1] !== li) a.push(li); } });
    this.buildCrossings();
    // plazas / parques para pasear
    this.parks = game.map.areas.filter(a => (a.kind === 'park' || a.kind === 'plaza' || a.kind === 'plazaVerde') && Math.abs(areaOf(a.rings[0])) > 900);
    this.target = Math.round(95 * game.settings.pedDensity);
    this.density = 1; this.spawnMin = 35; this.spawnMax = 150; this.despawn = 185;
  }
  // Cruces peatonales en esquinas: puntos más cercanos de cada anillo alrededor de un nodo
  buildCrossings() {
    const net = this.net; this.cross = new Map(); // loopIdx -> [{s, to:{loop,s}, node, edge}]
    let count = 0;
    for (const n of net.nodes) {
      if (n.deg < 3) continue; const R = net.jr[n.i] + 7;
      const cand = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = this.grid.get((Math.floor(n.x / this.cell) + i) + ',' + (Math.floor(n.z / this.cell) + j)); if (!a) continue;
        for (const li of a) { if (cand.some(c => c.li === li)) continue; const pr = this.loops[li].project(n.x, n.z); if (pr.d2 < R * R) { this.loops[li].sample(pr.s, TMP); cand.push({ li, s: pr.s, x: TMP[0], z: TMP[1], ang: Math.atan2(TMP[1] - n.z, TMP[0] - n.x) }); } }
      }
      if (cand.length < 2) continue;
      cand.sort((a, b) => a.ang - b.ang);
      for (let k = 0; k < cand.length; k++) {
        const A = cand[k], B = cand[(k + 1) % cand.length]; if (A.li === B.li) continue;
        const d = Math.hypot(A.x - B.x, A.z - B.z); if (d > 2 * net.jr[n.i] + 10 || d < 3) continue;
        // arista cruzada: la que corta el segmento A-B
        let edge = null;
        for (const o of n.out.concat(n.inc)) { const e = o.e; const p = e.pts; for (let q = 1; q < Math.min(p.length, 4); q++) { const i0 = e.a === n.i ? q - 1 : p.length - q, i1 = e.a === n.i ? q : p.length - q - 1; if (i1 < 0 || i0 < 0) continue; if (segSegT(A.x, A.z, B.x, B.z, p[i0][0], p[i0][1], p[i1][0], p[i1][1]) >= 0) { edge = e; break; } } if (edge) break; }
        if (!edge) continue;
        if (this.col.raycast(A.x, A.z, B.x, B.z, 1.5) < 1) continue;
        const add = (X, Y) => { let l = this.cross.get(X.li); if (!l) { l = []; this.cross.set(X.li, l); } l.push({ s: X.s, to: { li: Y.li, s: Y.s, x: Y.x, z: Y.z }, node: n.i, edge }); };
        add(A, B); add(B, A); count++;
      }
    }
    this.crossCount = count;
  }
  nearLoops(x, z, r) {
    const out = new Set(); const c = this.cell; const R = Math.ceil(r / c);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const a = this.grid.get((Math.floor(x / c) + i) + ',' + (Math.floor(z / c) + j)); if (a) for (const li of a) out.add(li); }
    return [...out];
  }
  make(x, z, h) {
    const p = { id: PID++, x, y: this.col.groundHeight(x, z), z, h, speed: 0, look: randomLook(), anim: { phase: Math.random() * 6, amp: 0, lean: 0, fall: 0 }, slot: -1, hidden: false, state: 'walk', t: 0, vx: 0, vz: 0, vy: 0, spec: null, alive: true, walkSpeed: randRange(1.1, 1.6), scale: randRange(0.92, 1.06) };
    if (!this.game.prender.add(p)) return null;
    this.list.push(p); return p;
  }
  spawnOnLoop(px, pz) {
    const loops = this.nearLoops(px, pz, this.spawnMax); if (!loops.length) return;
    for (let tries = 0; tries < 6; tries++) {
      const li = pick(loops); const L = this.loops[li]; const s = Math.random() * L.length; L.sample(s, TMP);
      const d = Math.hypot(TMP[0] - px, TMP[1] - pz); if (d < this.spawnMin || d > this.spawnMax) continue;
      const p = this.make(TMP[0], TMP[1], 0); if (!p) return;
      p.li = li; p.s = s; p.dir = Math.random() < 0.5 ? 1 : -1; p.lat = randRange(-0.55, 0.55); p.state = 'walk';
      if (Math.random() < 0.06) { p.state = 'idle'; p.t = randRange(3, 12); }
      return p;
    }
  }
  spawnInPark(px, pz) {
    const parks = this.parks.filter(a => { const c = a.rings[0][0]; return Math.hypot(c[0] - px, c[1] - pz) < this.spawnMax + 200; });
    if (!parks.length) return;
    const a = pick(parks); const pt = randomPointIn(a.rings); if (!pt) return;
    if (Math.hypot(pt[0] - px, pt[1] - pz) > this.spawnMax || Math.hypot(pt[0] - px, pt[1] - pz) < this.spawnMin * 0.6) return;
    const p = this.make(pt[0], pt[1], Math.random() * 6.28); if (!p) return;
    p.state = 'wander'; p.park = a; p.target = randomPointIn(a.rings); p.t = 0;
  }
  attachRider(v) {
    const p = this.make(v.x, v.z, v.h); if (!p) return; p.state = 'ride'; p.vehicle = v; v.rider = p; p.look.shirt = pick(['#1d1d1f', '#2a3b5c', '#8a1d1d', '#e0e0dc', '#3d5a40']); p.look.kid = false; p.look.coat = false; if (p.look.legs === 'skirt') p.look.legs = 'long';
    if (Math.random() < 0.6) { p.look.hairStyle = 'helmet'; p.look.capColor = pick(['#111214', '#e8e8e4', '#b3261e', '#1f3f78', '#f0c419']); }
    this.game.prender.refresh(p);
    p.anim.sit = 1; p.anim.armPose = -1.1; p.anim.amp = 0;
  }
  remove(p) { this.game.prender.remove(p); p.alive = false; }
  update(dt) {
    const G = this.game, P = G.player; const px = P.x, pz = P.z;
    const want = Math.round(this.target * this.density * (Math.hypot(px, pz) < 1200 ? 1.15 : 0.75));
    let walking = 0; for (const p of this.list) if (p.state !== 'ride' && !p.keep) walking++;
    for (let k = 0; k < 4 && walking < want; k++) { if (Math.random() < 0.18) this.spawnInPark(px, pz); else this.spawnOnLoop(px, pz); walking++; }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.state === 'ride') { if (!p.vehicle || p.vehicle.slot < 0 || !G.vehicles.includes(p.vehicle)) { this.remove(p); this.list.splice(i, 1); continue; } }
      else if (!p.keep && (Math.hypot(p.x - px, p.z - pz) > this.despawn || p.dead && p.t > 25)) { this.remove(p); this.list.splice(i, 1); continue; }
      this.updatePed(p, dt);
    }
  }
  updatePed(p, dt) {
    const G = this.game;
    if (p.frozen > 0 && p.state !== 'ko' && p.state !== 'ride') { // paralizado frente al auto
      p.frozen -= dt; p.speed = 0; this.avoidCars(p, dt); const a = p.anim; a.amp = damp(a.amp, 0, 10, dt); a.armPose = p.frozen > 0 ? -0.5 : null; return;
    }
    switch (p.state) {
      case 'walk': this.walk(p, dt); break;
      case 'idle': p.t -= dt; p.speed = 0; if (p.t <= 0) p.state = p.li != null ? 'walk' : 'wander'; break;
      case 'wait': this.waitCross(p, dt); break;
      case 'cross': this.crossStep(p, dt); break;
      case 'wander': this.wander(p, dt); break;
      case 'flee': this.flee(p, dt); break;
      case 'ko': this.ragdoll(p, dt); break;
      case 'ride': this.ride(p, dt); return;
    }
    if (p.state !== 'ko' && p.state !== 'ride') { if (!p.noDodge) this.avoidCars(p, dt); p.y = damp(p.y, G.col.groundHeight(p.x, p.z), 20, dt); }
    const a = p.anim; const sp = p.speed;
    if (p.state !== 'ko') { a.phase += 4.9 * Math.pow(sp, 0.45) * dt; a.amp = damp(a.amp, Math.min(0.8, sp * 0.16), 8, dt); a.lean = damp(a.lean, sp > 3 ? 0.14 : 0, 5, dt); }
  }
  walk(p, dt) {
    const L = this.loops[p.li]; const v = p.walkSpeed * this.game.pedSpeedMul;
    const prevS = p.s; p.s += p.dir * v * dt; if (p.s < 0) p.s += L.length; if (p.s > L.length) p.s -= L.length;
    // ¿pasa por un cruce?
    const cr = this.cross.get(p.li);
    if (cr) for (const c of cr) {
      const passed = p.dir > 0 ? (prevS <= c.s && p.s >= c.s) : (prevS >= c.s && p.s <= c.s);
      if (passed && Math.random() < 0.45) { p.crossing = c; p.state = 'wait'; p.t = 0; break; }
    }
    L.sample(p.s, TMP); const hx = TMP[2] * p.dir, hz = TMP[3] * p.dir;
    const lx = -TMP[3] * p.lat, lz = TMP[2] * p.lat;
    const tx = TMP[0] + lx, tz = TMP[1] + lz;
    p.x = damp(p.x, tx, 12, dt); p.z = damp(p.z, tz, 12, dt);
    p.h = dampAngle(p.h, Math.atan2(hx, hz), 10, dt); p.speed = v;
    if (Math.random() < dt * 0.02) { p.state = 'idle'; p.t = randRange(2, 7); }
    if (Math.random() < dt * 0.01) p.dir = -p.dir;
  }
  waitCross(p, dt) {
    const c = p.crossing; const G = this.game; p.speed = 0; p.t += dt;
    const ok = G.signals.pedCanCross(c.node, c.edge);
    // sin semáforo: mirar que no venga nadie cerca
    let clear = ok;
    if (G.signals.nodeCtrl[c.node] < 0) {
      clear = true; for (const v of G.nearbyVehicles((p.x + c.to.x) / 2, (p.z + c.to.z) / 2, 16)) if (v.speed > 2) { clear = false; break; }
    }
    p.h = dampAngle(p.h, Math.atan2(c.to.x - p.x, c.to.z - p.z), 6, dt);
    if (clear || p.t > 25) { p.state = 'cross'; p.from = [p.x, p.z]; p.crossT = 0; p.crossLen = Math.hypot(c.to.x - p.x, c.to.z - p.z); }
  }
  crossStep(p, dt) {
    const c = p.crossing; const v = p.walkSpeed * 1.25 * this.game.pedSpeedMul;
    p.crossT += v * dt / Math.max(1, p.crossLen);
    const t = Math.min(1, p.crossT);
    p.x = p.from[0] + (c.to.x - p.from[0]) * t; p.z = p.from[1] + (c.to.z - p.from[1]) * t;
    p.h = Math.atan2(c.to.x - p.from[0], c.to.z - p.from[1]); p.speed = v;
    if (t >= 1) { p.li = c.to.li; p.s = c.to.s; p.dir = Math.random() < 0.5 ? 1 : -1; p.state = 'walk'; p.crossing = null; }
  }
  wander(p, dt) {
    if (!p.target) { p.target = randomPointIn(p.park.rings); if (!p.target) { p.state = 'idle'; p.t = 3; return; } }
    const dx = p.target[0] - p.x, dz = p.target[1] - p.z; const d = Math.hypot(dx, dz);
    if (d < 0.8) { p.target = null; p.state = 'idle'; p.t = randRange(2, 9); p.speed = 0; return; }
    const v = p.walkSpeed * 0.85 * this.game.pedSpeedMul; p.x += dx / d * v * dt; p.z += dz / d * v * dt; p.h = dampAngle(p.h, Math.atan2(dx, dz), 6, dt); p.speed = v;
    this.pushWalls(p);
  }
  flee(p, dt) {
    p.t -= dt; const v = 5.2; p.x += Math.sin(p.fleeH) * v * dt; p.z += Math.cos(p.fleeH) * v * dt; p.h = dampAngle(p.h, p.fleeH, 12, dt); p.speed = v;
    if (this.pushWalls(p)) p.fleeH += randRange(-1.2, 1.2);
    if (p.t <= 0) { // volver a la vereda más cercana
      const loops = this.nearLoops(p.x, p.z, 60); let best = null, bd = 1e9;
      for (const li of loops) { const pr = this.loops[li].project(p.x, p.z); if (pr.d2 < bd) { bd = pr.d2; best = { li, s: pr.s }; } }
      if (best && bd < 900) { p.li = best.li; p.s = best.s; p.dir = Math.random() < 0.5 ? 1 : -1; p.lat = randRange(-0.5, 0.5); p.state = 'walk'; }
      else { p.state = 'idle'; p.t = 5; }
    }
  }
  pushWalls(p) {
    const n = this.col.circleContacts(p.x, p.z, 0.3, 1.5); for (let k = 0; k < n; k++) { const c = this.col.q[k]; p.x += c.nx * c.depth; p.z += c.nz * c.depth; }
    return n > 0;
  }
  // bocinazo: los peatones que están adelante del vehículo se apartan
  honk(v) {
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    for (const p of this.list) { if (p.state === 'ko' || p.state === 'ride' || p.keep) continue; const dx = p.x - v.x, dz = p.z - v.z; const lon = dx * fx + dz * fz, lat = dx * -fz + dz * fx; if (lon > 0 && lon < 18 && Math.abs(lat) < 5) { p.state = 'flee'; p.t = 2 + Math.random() * 2; p.fleeH = Math.atan2(-fz * Math.sign(lat || 1), fx * Math.sign(lat || 1)); } }
  }
  panic(x, z, r = 18) {
    for (const p of this.list) { if (p.state === 'ko' || p.state === 'ride') continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r) { p.state = 'flee'; p.t = randRange(3, 7); p.fleeH = Math.atan2(p.x - x, p.z - z) + randRange(-0.5, 0.5); } }
  }
  // Esquivar autos que se acercan: una sola decisión por auto. Muchos se paralizan o reaccionan tarde,
  // así que atropellar es posible; con el auto del jugador casi nadie llega a salvarse.
  avoidCars(p, dt) {
    const G = this.game;
    if (p.dodgeT > 0) { p.dodgeT -= dt; if (p.dodgeT <= 0 && p.dodgeDir != null) { p.state = 'flee'; p.t = randRange(1.2, 2.5); p.fleeH = p.dodgeDir; p.dodgeDir = null; G.audio?.scream(p); } return; }
    for (const v of G.nearbyVehicles(p.x, p.z, 11)) {
      if (v.speed < 3 || p.state === 'flee') continue;
      const dx = p.x - v.x, dz = p.z - v.z; const d = Math.hypot(dx, dz);
      const vn = (v.vx * dx + v.vz * dz) / Math.max(d, 0.1);
      const ttc = (d - v.spec.len / 2) / Math.max(vn, 0.1);
      if (vn > 3 && ttc < 1.4 && p.lastDodgeV !== v.id) {
        p.lastDodgeV = v.id;
        const chance = (v.driver === 'player' ? 0.15 : 0.7) * (G.pedDodge ?? 1);
        if (Math.random() < chance) {
          const rx = -v.vz, rz = v.vx; const side = (dx * rx + dz * rz) > 0 ? 1 : -1; const L = Math.hypot(rx, rz) || 1;
          p.dodgeDir = Math.atan2(rx / L * side, rz / L * side); p.dodgeT = randRange(0.25, 0.55); // reacción humana
        } else if (Math.random() < 0.5) { p.frozen = randRange(0.6, 1.4); } // se queda paralizado
      }
    }
  }
  ride(p, dt) {
    const v = p.vehicle; p.x = v.x - Math.sin(v.h) * 0.25; p.z = v.z - Math.cos(v.h) * 0.25; p.y = v.y + 0.18; p.h = v.h; p.anim.lean = v.pitch; p.hidden = v.hidden;
    // se cae si hay un impacto fuerte
    if (v.impact > 6 && v.driver !== 'player') { this.eject(p, v); }
    void dt;
  }
  eject(p, v) {
    p.state = 'ko'; p.vehicle = null; if (v) v.rider = null; p.anim.sit = 0; p.anim.armPose = null;
    p.vx = (v ? v.vx : 0) * 0.8; p.vz = (v ? v.vz : 0) * 0.8; p.vy = 3; p.t = 0; p.dead = true; p.hit = true;
  }
  // Atropello
  hit(p, v, relSpeed) {
    const G = this.game; if (p.state === 'ko') { p.vx += v.vx * 0.3; p.vz += v.vz * 0.3; return; }
    p.state = 'ko'; p.t = 0; p.dead = true;
    p.vx = v.vx * randRange(0.9, 1.25); p.vz = v.vz * randRange(0.9, 1.25); p.vy = 2 + relSpeed * 0.18; p.spin = randRange(-4, 4);
    p.anim.fallDir = Math.random() < 0.7 ? 1 : -1; p.anim.spread = 0.5;
    this.panic(p.x, p.z, 22);
    G.onPedHit(p, v, relSpeed);
  }
  ragdoll(p, dt) {
    p.t += dt; const g = this.col.groundHeight(p.x, p.z);
    p.vy -= 18 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.h += (p.spin || 0) * dt;
    if (p.y <= g) { p.y = g; p.vy = Math.abs(p.vy) > 3 ? -p.vy * 0.25 : 0; const f = Math.exp(-4 * dt); p.vx *= f; p.vz *= f; p.spin = (p.spin || 0) * f; }
    const n = this.col.circleContacts(p.x, p.z, 0.3, 1); for (let k = 0; k < n; k++) { const c = this.col.q[k]; p.x += c.nx * c.depth; p.z += c.nz * c.depth; const vn = p.vx * c.nx + p.vz * c.nz; if (vn < 0) { p.vx -= 1.4 * vn * c.nx; p.vz -= 1.4 * vn * c.nz; } }
    p.anim.fall = Math.min(1, p.anim.fall + dt * 3.5); p.anim.amp = 0; p.speed = 0;
  }
  // colisiones auto-peatón (llamado por el juego)
  collideVehicle(v) {
    for (const p of this.list) {
      if (p.state === 'ride') continue;
      const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > (v.boundR + 1) ** 2) continue;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      for (const off of v.circleOff) {
        const cx = v.x + fx * off, cz = v.z + fz * off; const ex = p.x - cx, ez = p.z - cz; const rr = v.radius + 0.28; const d2 = ex * ex + ez * ez;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1e-3; const nx = ex / d, nz = ez / d; const rel = v.vx * nx + v.vz * nz;
          if (rel > 2.6 && p.state !== 'ko') this.hit(p, v, rel);
          else if (p.state === 'ko' && v.speed > 2) { p.vx += v.vx * 0.2; p.vz += v.vz * 0.2; p.vy = Math.max(p.vy, 1); }
          p.x += nx * (rr - d); p.z += nz * (rr - d);
          break;
        }
      }
    }
  }
  countNear(x, z, r) { let n = 0; for (const p of this.list) if (p.state !== 'ko' && p.state !== 'ride' && Math.hypot(p.x - x, p.z - z) < r) n++; return n; }
}
function areaOf(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function randomPointIn(rings) {
  const r = rings[0]; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of r) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  for (let i = 0; i < 20; i++) { const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0); if (pointInRing(x, z, r) && !rings.slice(1).some(h => pointInRing(x, z, h))) return [x, z]; }
  return null;
}
export { clamp };
