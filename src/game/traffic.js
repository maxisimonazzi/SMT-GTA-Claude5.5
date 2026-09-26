// Tránsito: autos, taxis, camionetas, colectivos y motos que circulan por carriles según el
// sentido real de cada calle (OSM), frenan con modelo IDM, respetan semáforos y ceden en cruces.
// Al chocarlos pasan a física completa; si pueden, se reincorporan al carril.
import { Vehicle } from '../vehicles/vehicle.js';
import { CAR_COLORS, CLASSIC_COLORS } from '../vehicles/specs.js';
import { clamp, pick, wrapAngle, randRange } from '../core/util.js';

const TMP = [0, 0, 0, 0];

function bezier(p0, p1, p2, t, out) {
  const u = 1 - t; out[0] = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0]; out[1] = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
  const dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), dz = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]); const L = Math.hypot(dx, dz) || 1;
  out[2] = dx / L; out[3] = dz / L; return out;
}

export class Traffic {
  constructor(game) {
    this.game = game; this.net = game.net; this.cars = []; this.parked = []; this.t = 0;
    this.target = Math.round(46 * game.settings.trafficDensity); this.parkedTarget = Math.round(34 * game.settings.trafficDensity);
    this.spawnR = 330; this.despawnR = 420; this.minSpawn = 110;
    this.junctionUse = new Map(); // nodo -> Set de autos girando
    this.enabled = true; this.density = 1;
  }
  // ---------------------------------------------------------------- creación
  randomType(e) {
    const big = e.type === 'primary' || e.type === 'secondary' || e.type === 'tertiary';
    const r = Math.random(); const core = Math.hypot(e.pts[0][0], e.pts[0][1]) < 1300;
    if (big && r < 0.06) return 'bus';
    if (r < 0.2) return 'moto';
    if (r < (core ? 0.36 : 0.28)) return 'taxi';
    if (r < 0.47) return 'hatch';
    if (r < 0.54) return 'van';
    if (r < 0.63) return 'pickup';
    if (r < 0.66) return 'classic';
    if (r < 0.73) return 'suv';
    if (big && r < 0.77) return 'truck';
    return 'sedan';
  }
  spawnOn(e, dir, s, type) {
    const G = this.game; const net = this.net;
    const lanes = net.laneCount(e, dir); if (lanes < 1) return null;
    if ((type === 'bus' || type === 'truck') && e.width < 7.5) type = 'sedan';
    const lane = Math.floor(Math.random() * lanes);
    const lat = net.laneOffset(e, dir, lane);
    net.sample(e, dir, s, lat, TMP);
    // espacio libre
    for (const c of this.cars) if (Math.hypot(c.x - TMP[0], c.z - TMP[1]) < 14) return null;
    if (G.player && Math.hypot(G.player.x - TMP[0], G.player.z - TMP[1]) < 8) return null;
    const color = type === 'taxi' ? G.liveries.taxi : type === 'bus' ? pick(G.liveries.bus) : type === 'classic' ? pick(CLASSIC_COLORS) : (type === 'van' || type === 'truck') && Math.random() < 0.65 ? '#eeeeea' : pick(CAR_COLORS);
    const v = new Vehicle(type, TMP[0], TMP[1], Math.atan2(TMP[2], TMP[3]), color);
    v.mode = 'rail'; v.driver = 'ai';
    v.ai = { e, dir, s, lane, lat, curLat: lat, v: 0, turn: null, desire: randRange(0.82, 1.08), wait: 0, stuck: 0, honkT: 0 };
    v.ai.v = Math.min(this.speedLimit(e) * v.ai.desire * 0.7, 9);
    v.toPhysics = () => this.toPhysics(v);
    if (!G.addVehicle(v)) return null;
    v.y = 0; this.cars.push(v); v.lights = G.world.night > 0.3;
    if (type === 'moto') G.peds.attachRider(v);
    if (type === 'bus') v.ai.desire *= 0.85;
    return v;
  }
  speedLimit(e) { return (e.speed || 40) / 3.6 * (e.type === 'living_street' ? 0.8 : 1); }
  spawnParked(e) {
    const G = this.game; if (!e.parkL || !e.oneway || e.len < 30) return null;
    const s = randRange(12, e.len - 12);
    const lat = -e.width / 2 + e.parkL / 2 + 0.05;
    this.net.sample(e, 1, s, lat, TMP);
    for (const c of this.parked) if (Math.hypot(c.x - TMP[0], c.z - TMP[1]) < 6) return null;
    for (const c of this.cars) if (Math.hypot(c.x - TMP[0], c.z - TMP[1]) < 7) return null;
    const type = pick(['sedan', 'sedan', 'hatch', 'hatch', 'pickup', 'suv', 'classic']);
    const v = new Vehicle(type, TMP[0], TMP[1], Math.atan2(TMP[2], TMP[3]) + (Math.random() - 0.5) * 0.04, pick(type === 'classic' ? CLASSIC_COLORS : CAR_COLORS));
    v.mode = 'parked'; v.driver = null; v.input.handbrake = 1;
    v.toPhysics = () => { v.mode = 'physics'; };
    if (!G.addVehicle(v)) return null;
    this.parked.push(v); return v;
  }
  toPhysics(v) {
    if (v.mode !== 'rail') { v.mode = 'physics'; return; }
    const a = v.ai; v.mode = 'physics';
    v.vx = Math.sin(v.h) * a.v; v.vz = Math.cos(v.h) * a.v; v.w = 0;
    v.input.throttle = 0; v.input.brake = 1; v.input.steer = 0;
    a.recoverT = 0;
  }
  // ---------------------------------------------------------------- actualización
  update(dt) {
    const G = this.game, P = G.player; if (!this.enabled) return;
    this.t += dt;
    const px = P.x, pz = P.z;
    // despawn
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i]; const d = Math.hypot(v.x - px, v.z - pz);
      if ((d > this.despawnR && v.driver !== 'player' && !v.keep) || v.remove) { if (v.driver === 'player') continue; G.removeVehicle(v); this.cars.splice(i, 1); }
    }
    for (let i = this.parked.length - 1; i >= 0; i--) { const v = this.parked[i]; if ((Math.hypot(v.x - px, v.z - pz) > this.despawnR * 0.8 && v.driver !== 'player') || v.remove) { G.removeVehicle(v); this.parked.splice(i, 1); } else if (v.driver === 'player') { this.parked.splice(i, 1); } }
    // spawn (unos pocos por frame)
    const want = Math.round(this.target * this.density);
    for (let k = 0; k < 3 && this.cars.filter(c => c.driver === 'ai').length < want; k++) this.trySpawn(px, pz);
    for (let k = 0; k < 2 && this.parked.length < this.parkedTarget; k++) {
      const e = this.randomEdgeNear(px, pz, 60, this.spawnR * 0.7, true); if (e) this.spawnParked(e);
    }
    // IA
    this.junctionUse.clear();
    for (const v of this.cars) if (v.mode === 'rail' && v.ai.turn) { const n = v.ai.turn.node; let set = this.junctionUse.get(n); if (!set) { set = []; this.junctionUse.set(n, set); } set.push(v); }
    for (const v of this.cars) {
      if (v.driver !== 'ai') continue;
      if (v.mode === 'rail') this.drive(v, dt);
      else if (v.mode === 'physics') this.recover(v, dt);
    }
  }
  randomEdgeNear(px, pz, rMin, rMax, parking = false) {
    const edges = this.net.edges;
    for (let tries = 0; tries < 30; tries++) {
      const a = Math.random() * Math.PI * 2, r = randRange(rMin, rMax);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      const hit = this.net.nearestEdge(x, z, 40, parking ? (e) => e.parkL > 0 && e.oneway : (e) => e.type !== 'motorway' && e.type !== 'motorway_link');
      if (hit) return hit.e;
    }
    void edges; return null;
  }
  trySpawn(px, pz) {
    const G = this.game;
    const e = this.randomEdgeNear(px, pz, this.minSpawn, this.spawnR); if (!e || e.len < 16) return;
    const dirs = e.oneway ? [1] : [1, -1]; const dir = pick(dirs);
    const s = randRange(Math.min(6, e.len / 3), e.len - 6);
    // evitar spawnear en el campo visual cercano
    this.net.sample(e, dir, s, 0, TMP);
    const cam = G.camera; const dx = TMP[0] - cam.position.x, dz = TMP[1] - cam.position.z; const d = Math.hypot(dx, dz);
    const f = G.rig.yaw; const fx = Math.sin(f), fz = Math.cos(f);
    if (d < 180 && (dx * fx + dz * fz) / d > 0.55 && G.col.raycast(cam.position.x, cam.position.z, TMP[0], TMP[1], 2) >= 1) return;
    this.spawnOn(e, dir, s, this.randomType(e));
  }
  laneTrim(node) { return this.net.jr[node]; }
  chooseNext(v) {
    const a = v.ai; const opts = this.net.nextOptions(a.e, a.dir).filter(o => this.net.laneCount(o.e, o.dir) > 0 && o.e.type !== 'motorway');
    if (!opts.length) return null;
    // preferir seguir derecho; buses solo por calles anchas
    const w = opts.map(o => { const t = Math.abs(this.net.turnAngle(a.e, a.dir, o.e, o.dir)); let k = t < 0.5 ? 3 : t < 2.2 ? 1 : 0.05; if (v.type === 'bus' && o.e.width < 7.5) k *= 0.05; return k; });
    let sum = w.reduce((x, y) => x + y, 0), r = Math.random() * sum;
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; }
    return opts[0];
  }
  startTurn(v) {
    const a = v.ai, net = this.net;
    const next = a.next || this.chooseNext(v); a.next = null;
    if (!next) { a.v = 0; return; }
    const node = net.endNode(a.e, a.dir);
    const trimIn = this.laneTrim(node);
    const turn = net.turnAngle(a.e, a.dir, next.e, next.dir);
    const n2 = net.laneCount(next.e, next.dir);
    let lane2 = turn > 0.6 ? n2 - 1 : turn < -0.6 ? 0 : clamp(a.lane, 0, n2 - 1);
    if (next.e === a.e && next.dir === -a.dir) lane2 = n2 - 1;
    const lat2 = net.laneOffset(next.e, next.dir, lane2);
    const p0s = net.sample(a.e, a.dir, a.e.len - trimIn, a.curLat, [0, 0, 0, 0]);
    const s2 = Math.min(trimIn, next.e.len * 0.45);
    const p2s = net.sample(next.e, next.dir, s2, lat2, [0, 0, 0, 0]);
    // punto de control: intersección de tangentes (o punto medio)
    const d0 = [p0s[2], p0s[3]], d2 = [p2s[2], p2s[3]];
    const den = d0[0] * d2[1] - d0[1] * d2[0];
    let p1;
    const chord = Math.hypot(p2s[0] - p0s[0], p2s[1] - p0s[1]);
    if (Math.abs(den) > 0.15) {
      const t = ((p2s[0] - p0s[0]) * d2[1] - (p2s[1] - p0s[1]) * d2[0]) / den;
      p1 = t > 0 && t < chord * 1.5 ? [p0s[0] + d0[0] * t, p0s[1] + d0[1] * t] : [(p0s[0] + p2s[0]) / 2, (p0s[1] + p2s[1]) / 2];
    } else p1 = [(p0s[0] + p2s[0]) / 2 + d0[0] * chord * 0.2, (p0s[1] + p2s[1]) / 2 + d0[1] * chord * 0.2];
    // longitud aproximada
    let len = 0, prev = [p0s[0], p0s[1]]; const tmp = [0, 0, 0, 0];
    for (let i = 1; i <= 8; i++) { bezier([p0s[0], p0s[1]], p1, [p2s[0], p2s[1]], i / 8, tmp); len += Math.hypot(tmp[0] - prev[0], tmp[1] - prev[1]); prev = [tmp[0], tmp[1]]; }
    a.turn = { p0: [p0s[0], p0s[1]], p1, p2: [p2s[0], p2s[1]], len: Math.max(0.5, len), u: 0, next, lane2, lat2, s2, node, angle: turn, fromE: a.e };
  }
  // distancia hasta el obstáculo más cercano por delante (autos, peatones, jugador), en metros
  scanAhead(v, look) {
    const G = this.game; const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = -fz, rz = fx;
    let gap = Infinity, leadV = 0;
    const half = v.spec.len / 2, hw = v.spec.wid / 2;
    const list = G.queryDynamic(v.x + fx * look * 0.5, v.z + fz * look * 0.5, look * 0.5 + 6);
    for (const o of list) {
      if (o === v || o.hidden) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      const lon = dx * fx + dz * fz; if (lon <= 0 || lon > look + 10) continue;
      const lat = dx * rx + dz * rz;
      const oHalfW = o.spec ? o.spec.wid / 2 : 0.4, oHalfL = o.spec ? o.spec.len / 2 : 0.3;
      const turnWiden = v.ai.turn ? 1.0 : 0.35;
      if (Math.abs(lat) > hw + oHalfW + turnWiden) continue;
      const g = lon - half - oHalfL;
      if (g < gap) { gap = g; leadV = o.spec ? Math.max(0, (o.vx * fx + o.vz * fz)) : 0; if (!o.spec) leadV = 0; }
    }
    return { gap, leadV };
  }
  drive(v, dt) {
    const a = v.ai, net = this.net, G = this.game;
    const vmax = this.speedLimit(a.turn ? a.turn.next.e : a.e) * a.desire * (G.world.night > 0.9 ? 1.05 : 1);
    let v0 = vmax;
    // curva: velocidad reducida en giros
    if (a.turn) { const ang = Math.abs(a.turn.angle); v0 = Math.min(v0, ang > 1.2 ? 4.2 : ang > 0.5 ? 6.5 : vmax); }
    const look = 10 + a.v * 2.6;
    const { gap, leadV } = this.scanAhead(v, look);
    // ceder el paso a patrulleros con sirena que vienen detrás: correrse a la derecha y frenar
    let yieldSiren = false;
    if (G.police && G.police.level > 0) for (const c of G.police.cars) {
      if (!c.siren) continue; const dx = v.x - c.x, dz = v.z - c.z; const d = Math.hypot(dx, dz); if (d > 35) continue;
      if ((dx * Math.sin(c.h) + dz * Math.cos(c.h)) > 0) { yieldSiren = true; break; }
    }
    if (yieldSiren && !a.turn) { const n = net.laneCount(a.e, a.dir); a.lat = net.laneOffset(a.e, a.dir, n - 1) + 0.9; a.yieldT = 2.5; }
    else if (a.yieldT > 0) { a.yieldT -= dt; if (a.yieldT <= 0) a.lat = net.laneOffset(a.e, a.dir, a.lane); }
    let obstacle = gap, obsV = leadV;
    // semáforos / cruces: distancia a la línea de detención
    if (!a.turn) {
      const node = net.endNode(a.e, a.dir); const trim = this.laneTrim(node);
      const toEnd = a.e.len - trim - a.s;
      if (toEnd < 3 && !a.next) a.next = this.chooseNext(v);
      const st = G.signals.stateFor(node, a.e, a.dir);
      if (st >= 0) {
        const stopAt = toEnd - 3.2; // línea de detención antes de la senda
        const canStop = a.v * a.v / (2 * 4.5) < stopAt + 1;
        if ((st === 2 || (st === 1 && canStop)) && stopAt > -1.5) { if (stopAt < obstacle) { obstacle = Math.max(0, stopAt); obsV = 0; } }
      } else if (net.degree(node) >= 3 && toEnd < 14) {
        // cruce sin semáforo: esperar si otro auto de otra calle está cruzando
        const users = this.junctionUse.get(node);
        if (users && users.some(u => u !== v && u.ai && u.ai.turn && u.ai.turn.fromE !== a.e)) { const stopAt = toEnd - 1.5; if (stopAt < obstacle) { obstacle = Math.max(0, stopAt); obsV = 0; } }
        else v0 = Math.min(v0, 8.5);
      }
    }
    // IDM
    const s0 = 2.2, T = 1.1, amax = v.type === 'bus' ? 1.3 : 2.4, b = 3.2;
    const dv = a.v - obsV;
    const sStar = s0 + Math.max(0, a.v * T + a.v * dv / (2 * Math.sqrt(amax * b)));
    if (a.yieldT > 0) v0 = Math.min(v0, 1.5);
    let acc = amax * (1 - Math.pow(a.v / Math.max(0.1, v0), 4) - (obstacle < Infinity ? (sStar / Math.max(0.1, obstacle)) ** 2 : 0));
    acc = clamp(acc, -9, amax);
    a.v = Math.max(0, a.v + acc * dt);
    if (obstacle < 0.6) a.v = Math.min(a.v, 0.5);
    // bocina si está trabado por el jugador
    if (a.v < 0.5 && gap < 4) { a.stuck += dt; if (a.stuck > 3 && (a.honkT -= dt) < 0) { a.honkT = 4 + Math.random() * 5; G.audio?.horn(v, 0.5); } } else a.stuck = 0;
    // avance
    let ds = a.v * dt;
    if (a.turn) {
      const t = a.turn; t.u += ds / t.len;
      if (t.u >= 1) {
        // fin del giro
        const extra = (t.u - 1) * t.len; a.e = t.next.e; a.dir = t.next.dir; a.lane = t.lane2; a.lat = t.lat2; a.curLat = t.lat2; a.s = t.s2 + extra; a.turn = null;
      } else {
        bezier(t.p0, t.p1, t.p2, t.u, TMP);
        this.setPose(v, TMP[0], TMP[1], Math.atan2(TMP[2], TMP[3]), a.v, dt); return;
      }
    } else {
      a.s += ds;
      const node = net.endNode(a.e, a.dir); const trim = this.laneTrim(node);
      if (a.s >= a.e.len - trim) {
        if (trim < 0.5) {
          // nodo de paso (grado 2): continuar sin giro
          const nx = a.next || this.chooseNext(v); a.next = null;
          if (!nx) { a.s = a.e.len - trim; a.v = 0; }
          else { const over = a.s - a.e.len; const n2 = net.laneCount(nx.e, nx.dir); a.lane = clamp(a.lane, 0, n2 - 1); a.lat = net.laneOffset(nx.e, nx.dir, a.lane); a.e = nx.e; a.dir = nx.dir; a.s = Math.max(0, over); }
        } else { this.startTurn(v); if (a.turn) { bezier(a.turn.p0, a.turn.p1, a.turn.p2, 0, TMP); this.setPose(v, TMP[0], TMP[1], Math.atan2(TMP[2], TMP[3]), a.v, dt); return; } }
      }
    }
    a.curLat += clamp(a.lat - a.curLat, -1.2 * dt, 1.2 * dt);
    net.sample(a.e, a.dir, a.s, a.curLat, TMP);
    this.setPose(v, TMP[0], TMP[1], Math.atan2(TMP[2], TMP[3]), a.v, dt);
  }
  setPose(v, x, z, h, speed, dt) {
    const dh = wrapAngle(h - v.h);
    v.w = dt > 0 ? dh / dt : 0; v.h = h; v.x = x; v.z = z;
    v.vx = Math.sin(h) * speed; v.vz = Math.cos(h) * speed; v.speed = speed; v.vF = speed;
    v.steerAngle = clamp(-v.w * v.spec.wb / Math.max(speed, 1) , -0.6, 0.6);
    v.wheelSpin += speed * dt / 0.33;
    v.input.brake = v.ai.v < v.ai.prevV - 0.02 ? 1 : 0; v.ai.prevV = v.ai.v;
  }
  // intentar volver al carril luego de un choque
  recover(v, dt) {
    const a = v.ai; if (!a || v.dead) return;
    if (v.speed < 0.6) a.recoverT = (a.recoverT || 0) + dt; else a.recoverT = 0;
    if (a.recoverT > 3.5) {
      const hit = this.net.nearestEdge(v.x, v.z, 5); if (!hit) return;
      const e = hit.e; const d = [e.pts[1][0] - e.pts[0][0], e.pts[1][1] - e.pts[0][1]];
      const eh = Math.atan2(d[0], d[1]);
      let dir = Math.abs(wrapAngle(v.h - eh)) < Math.PI / 2 ? 1 : -1; if (dir < 0 && e.oneway) return;
      const s = dir > 0 ? hit.s : e.len - hit.s;
      const lanes = this.net.laneCount(e, dir); if (!lanes) return;
      const tangentH = dir > 0 ? eh : eh + Math.PI; if (Math.abs(wrapAngle(v.h - tangentH)) > 0.7) return;
      v.mode = 'rail'; a.e = e; a.dir = dir; a.s = s; a.lane = Math.floor(lanes / 2); a.lat = this.net.laneOffset(e, dir, a.lane);
      // lateral actual
      this.net.sample(e, dir, s, 0, TMP); a.curLat = (v.x - TMP[0]) * -TMP[3] + (v.z - TMP[1]) * TMP[2];
      a.v = 0; a.turn = null; a.next = null; v.input.brake = 0; v.input.handbrake = 0;
    }
  }
}
