// Física arcade de vehículos (modelo "bicicleta" con agarre lateral limitado → derrapes),
// colisiones por círculos con impulso lineal y angular, daño y suspensión visual.
import { SPECS } from './specs.js';
import { clamp, wrapAngle } from '../core/util.js';

let NEXT_ID = 1;
const G = 9.81;

export class Vehicle {
  constructor(type, x, z, h, color = null) {
    this.id = NEXT_ID++;
    this.type = type; this.spec = SPECS[type];
    const s = this.spec;
    this.x = x; this.z = z; this.h = h; this.vx = 0; this.vz = 0; this.w = 0;
    this.y = 0; this.gy = 0; this.pitch = 0; this.roll = 0; this.vy = 0; this.pitchV = 0; this.rollV = 0;
    this.mass = s.mass; this.I = s.mass * (s.len * s.len + s.wid * s.wid) / 12;
    this.radius = s.wid * 0.5;
    const n = s.circles; this.circleOff = [];
    for (let i = 0; i < n; i++) this.circleOff.push(n === 1 ? 0 : (-s.len / 2 + this.radius) + i * (s.len - 2 * this.radius) / (n - 1));
    this.boundR = s.len / 2;
    this.color = color; this.health = 1000; this.dead = false;
    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    this.steerAngle = 0; this.wheelSpin = 0; this.slip = 0; this.speed = 0; this.vF = 0; this.vR = 0;
    this.mode = 'physics'; // 'physics' | 'rail' (IA sobre carril) | 'parked'
    this.driver = null; // 'player' | 'ai' | null
    this.lights = false; this.brakeLight = 0; this.siren = false; this.horn = 0;
    this.lastHit = 0; this.impact = 0; this.smoke = 0; this.onFire = 0;
    this.slot = -1; // índice de render instanciado
    this.stuckT = 0; this.flipped = false; this.airborne = 0;
    this.dmg = [0, 0, 0, 0]; // abolladuras: frente, cola, lado izquierdo (+x local), lado derecho
  }
  get fx() { return Math.sin(this.h); } get fz() { return Math.cos(this.h); }
  get rx() { return -Math.cos(this.h); } get rz() { return Math.sin(this.h); }
  // Integración (substep)
  step(dt, world) {
    const s = this.spec, inp = this.input;
    const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
    let vF = this.vx * fx + this.vz * fz, vR = this.vx * rx + this.vz * rz;
    const dead = this.dead || this.health <= 0;
    const thr = dead ? 0 : inp.throttle, brk = dead ? 0 : inp.brake, hb = dead ? 1 : inp.handbrake;
    const onSidewalkPenalty = 1;
    // Longitudinal
    let a = 0;
    if (thr > 0) {
      if (vF > -0.8) { const k = clamp(vF / s.vmax, 0, 1); a += thr * s.engine * (1 - k * k * 0.92) * (vF < 8 ? 1.0 : 0.9) * onSidewalkPenalty; }
      else a += thr * s.brake;
    }
    if (brk > 0) {
      if (vF > 0.8) a -= brk * s.brake;
      else if (vF > -s.vmax * 0.25) a -= brk * s.engine * 0.65;
    }
    a -= 0.012 * G * Math.sign(vF) + s.drag * 0.003 * vF * Math.abs(vF);
    if (hb) a -= Math.sign(vF) * Math.min(Math.abs(vF) / dt, 5.5 * hb);
    let nvF = vF + a * dt;
    if (thr === 0 && brk === 0 && Math.abs(nvF) < 0.25) nvF = 0;
    if (Math.sign(nvF) !== Math.sign(vF) && vF !== 0 && thr === 0 && !(brk > 0 && vF <= 0.8)) nvF = 0;
    vF = nvF;
    // Lateral (agarre)
    const pl = this.driver === 'player'; // el jugador maneja con asistencia arcade (dobla más rápido y agarra más)
    const grip = s.grip * G * (pl ? 1.22 : 1) * (hb ? 0.42 : 1) * (this.airborne > 0 ? 0.05 : 1);
    const need = -vR / dt; const latA = clamp(need, -grip, grip);
    this.slip = Math.abs(need) > grip ? Math.min(1, (Math.abs(vR) - grip * dt) / 6) : 0;
    vR += latA * dt;
    // Dirección
    const spd = Math.abs(vF);
    const maxSteer = s.steer * (1 - clamp(spd / (pl ? 46 : 38), 0, 1) * (pl ? 0.5 : 0.62)) * (pl ? 1.12 : 1);
    const targetSteer = inp.steer * maxSteer;
    const sRate = pl ? 5.2 : 3.2;
    this.steerAngle += clamp(targetSteer - this.steerAngle, -sRate * dt, sRate * dt);
    let targetW = -(vF / s.wb) * Math.tan(this.steerAngle) * (pl ? 1.4 : 1);
    // limitar la guiñada a lo que permite el agarre (evita trompos al girar a alta velocidad)
    const wMax = (s.grip * G / Math.max(spd, 3)) * (hb ? 2.0 : (pl ? 1.55 : 1.08));
    targetW = clamp(targetW, -wMax, wMax);
    if (hb && spd > 6) targetW *= 1.2;
    const resp = (this.slip > 0.3 ? (pl ? 6 : 4.5) : (pl ? 14 : 9)) * (this.airborne > 0 ? 0.1 : 1);
    this.w += (targetW - this.w) * Math.min(1, resp * dt);
    this.h += this.w * dt;
    this.vx = fx * vF + rx * vR; this.vz = fz * vF + rz * vR;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.vF = vF; this.vR = vR; this.speed = Math.hypot(this.vx, this.vz);
    this.wheelSpin += vF * dt / 0.33;
    // Colisiones estáticas
    if (world) this.collideStatic(world);
  }
  collideStatic(world) {
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    for (let it = 0; it < 2; it++) {
      let any = false;
      for (const off of this.circleOff) {
        const cx = this.x + fx * off, cz = this.z + fz * off;
        const n = world.circleContacts(cx, cz, this.radius, 1.2);
        for (let k = 0; k < n; k++) {
          const c = world.q[k];
          if (c.kind >= 10 && c.ref && c.ref.breakable && this.speed > (c.ref.breakSpeed ?? 7)) {
            const k = c.ref; k.alive = false; k.hitBy = this; const loss = k.breakLoss ?? 0.15; this.vx *= 1 - loss; this.vz *= 1 - loss;
            this.registerHit(this.speed * loss * 0.9); world.onBreak?.(k, this); continue;
          }
          this.x += c.nx * c.depth; this.z += c.nz * c.depth;
          this.applyImpulseAt(c.px, c.pz, c.nx, c.nz, c.kind >= 10 ? 0.55 : 0.42, Infinity); // rebote (postes y árboles algo más)
          any = true;
        }
      }
      if (!any) break;
    }
  }
  // Impulso contra un cuerpo de masa infinita (o masa invM2)
  applyImpulseAt(px, pz, nx, nz, e = 0.25, otherMass = Infinity) {
    const rxp = px - this.x, rzp = pz - this.z;
    const vpx = this.vx + this.w * rzp, vpz = this.vz - this.w * rxp;
    const vn = vpx * nx + vpz * nz; if (vn >= 0) return 0;
    const rn = rzp * nx - rxp * nz;
    const invM = 1 / this.mass + (otherMass === Infinity ? 0 : 1 / otherMass);
    const j = -(1 + e) * vn / (invM + rn * rn / this.I);
    this.vx += nx * j / this.mass; this.vz += nz * j / this.mass; this.w += rn * j / this.I * 0.6;
    // fricción tangencial
    const tx = -nz, tz = nx; const vt = vpx * tx + vpz * tz; const rt = rzp * tx - rxp * tz;
    let jt = -vt / (1 / this.mass + rt * rt / this.I); jt = clamp(jt, -0.16 * j, 0.16 * j); // poca fricción: se desliza y rebota
    this.vx += tx * jt / this.mass; this.vz += tz * jt / this.mass; this.w += rt * jt / this.I * 0.5;
    this.registerHit(Math.abs(j) / this.mass); this.addDamageAt(px, pz, Math.abs(j) / this.mass);
    return j;
  }
  // Abolladura visual en la zona del impacto (px, pz en mundo)
  addDamageAt(px, pz, dv) {
    if (dv < 3) return; const k = Math.min(0.5, (dv - 3) / 12);
    const dx = px - this.x, dz = pz - this.z, fx = Math.sin(this.h), fz = Math.cos(this.h);
    const lz = dx * fx + dz * fz, lx = dx * fz - dz * fx; // lz adelante, lx hacia +x local (izquierda)
    const s = this.spec, d = this.dmg;
    if (lz > s.len * 0.22) d[0] = Math.min(1, d[0] + k); else if (lz < -s.len * 0.22) d[1] = Math.min(1, d[1] + k);
    if (lx > s.wid * 0.25) d[2] = Math.min(1, d[2] + k * 0.8); else if (lx < -s.wid * 0.25) d[3] = Math.min(1, d[3] + k * 0.8);
    this.dmgDirty = true;
  }
  registerHit(dv) {
    if (dv > 4) { const dmg = (dv - 4) * (dv - 4) * 1.2 * (this.damageMul ?? 1); this.health -= dmg; this.impact = Math.max(this.impact, dv); if (this.health <= 0 && !this.dead) { this.health = 0; this.dead = true; this.onFire = 12; } }
  }
  // suspensión visual y altura por vereda
  updateVisual(dt, world) {
    const s = this.spec; const fx = Math.sin(this.h), fz = Math.cos(this.h), rx = -fz, rz = fx;
    const hl = s.wb / 2, hw = s.wid * 0.42;
    let target = 0, front = 0, back = 0, left = 0, right = 0;
    if (world) {
      const g1 = world.groundHeight(this.x + fx * hl + rx * hw, this.z + fz * hl + rz * hw), g2 = world.groundHeight(this.x + fx * hl - rx * hw, this.z + fz * hl - rz * hw);
      const g3 = world.groundHeight(this.x - fx * hl + rx * hw, this.z - fz * hl + rz * hw), g4 = world.groundHeight(this.x - fx * hl - rx * hw, this.z - fz * hl - rz * hw);
      target = (g1 + g2 + g3 + g4) / 4; front = (g1 + g2) / 2; back = (g3 + g4) / 2; right = (g1 + g3) / 2; left = (g2 + g4) / 2;
    }
    // resorte
    const k = 90, c = 13;
    this.vy += ((target - this.y) * k - this.vy * c) * dt; this.y += this.vy * dt;
    const accF = (this.vF - (this._pvF ?? this.vF)) / Math.max(dt, 1e-4); this._pvF = this.vF;
    const latAcc = this.vF * this.w;
    const tp = clamp(-accF * 0.006, -0.06, 0.06) + Math.atan2(back - front, s.wb);
    const tr = clamp(latAcc * 0.0045, -0.08, 0.08) * (s.bike ? -4 : 1) + Math.atan2(right - left, s.wid);
    this.pitchV += ((tp - this.pitch) * 60 - this.pitchV * 9) * dt; this.pitch += this.pitchV * dt;
    this.rollV += ((tr - this.roll) * 60 - this.rollV * 9) * dt; this.roll += this.rollV * dt;
    if (s.bike) this.roll = clamp(this.roll, -0.6, 0.6);
    this.impact = Math.max(0, this.impact - dt * 8);
    if (this.health < 350) this.smoke = 1 - this.health / 350;
    this.brakeLight = (this.input.brake > 0.1 && this.vF > 0.5) || this.input.handbrake ? 1 : 0;
  }
}

// Colisión vehículo-vehículo (círculos) con impulsos para ambos cuerpos
export function collideVehicles(A, B) {
  const dx = B.x - A.x, dz = B.z - A.z; const R = A.boundR + B.boundR;
  if (dx * dx + dz * dz > R * R) return 0;
  const afx = Math.sin(A.h), afz = Math.cos(A.h), bfx = Math.sin(B.h), bfz = Math.cos(B.h);
  let best = null;
  for (const oa of A.circleOff) for (const ob of B.circleOff) {
    const ax = A.x + afx * oa, az = A.z + afz * oa, bx = B.x + bfx * ob, bz = B.z + bfz * ob;
    const ex = bx - ax, ez = bz - az; const rr = A.radius + B.radius; const d2 = ex * ex + ez * ez;
    if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-4; const depth = rr - d; if (!best || depth > best.depth) best = { nx: ex / d, nz: ez / d, depth, px: ax + ex / d * A.radius, pz: az + ez / d * A.radius }; }
  }
  if (!best) return 0;
  // convertir IA sobre carril a cuerpo dinámico
  for (const V of [A, B]) if (V.mode === 'rail' || V.mode === 'parked') V.toPhysics?.();
  const { nx, nz, depth, px, pz } = best;
  const iA = 1 / A.mass, iB = 1 / B.mass; const tot = iA + iB;
  A.x -= nx * depth * iA / tot; A.z -= nz * depth * iA / tot; B.x += nx * depth * iB / tot; B.z += nz * depth * iB / tot;
  const rax = px - A.x, raz = pz - A.z, rbx = px - B.x, rbz = pz - B.z;
  const vax = A.vx + A.w * raz, vaz = A.vz - A.w * rax, vbx = B.vx + B.w * rbz, vbz = B.vz - B.w * rbx;
  const vn = (vbx - vax) * nx + (vbz - vaz) * nz; if (vn >= 0) return 0;
  const ra = raz * nx - rax * nz, rb = rbz * nx - rbx * nz;
  const e = 0.35; // rebote entre vehículos
  const j = -(1 + e) * vn / (iA + iB + ra * ra / A.I + rb * rb / B.I);
  A.vx -= nx * j * iA; A.vz -= nz * j * iA; A.w -= ra * j / A.I * 0.6;
  B.vx += nx * j * iB; B.vz += nz * j * iB; B.w += rb * j / B.I * 0.6;
  A.registerHit(j * iA); B.registerHit(j * iB); A.addDamageAt(px, pz, j * iA); B.addDamageAt(px, pz, j * iB);
  A.lastHit = B.lastHit = performance.now();
  return j;
}
export { wrapAngle };
