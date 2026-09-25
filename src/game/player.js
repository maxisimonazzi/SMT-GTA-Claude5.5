// Jugador: movimiento a pie, subir/bajar de vehículos (incluye "robar" autos de la IA).
import { clamp, damp, dampAngle, wrapAngle } from '../core/util.js';

export class Player {
  constructor(game, x, z) {
    this.game = game;
    this.x = x; this.z = z; this.y = 0.15; this.h = 0; this.vy = 0; this.vx = 0; this.vz = 0;
    this.radius = 0.34; this.slot = -1; this.hidden = false; this.isPlayer = true;
    this.look = { shirt: '#f1f0ea', pants: '#2e4467', skin: '#b98260', hair: '#1f1813' };
    this.anim = { phase: 0, amp: 0, lean: 0, fall: 0 };
    this.vehicle = null; this.transition = 0; this.health = 100; this.money = 0;
    this.onGround = true; this.speed = 0;
  }
  get inVehicle() { return !!this.vehicle; }
  update(dt, input, cam) {
    const G = this.game;
    if (this.vehicle) { this.driveUpdate(dt, input); return; }
    // --- a pie
    if (this.fallT > 0) { this.fallT -= dt; this.anim.fall = Math.min(1, (this.anim.fall || 0) + dt * 4); this.x += this.vx * dt; this.z += this.vz * dt; this.vx *= 0.9; this.vz *= 0.9; if (this.fallT <= 0) this.anim.fall = 0; return; }
    let mx = input.moveX, my = input.moveY; const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
    const yaw = cam.yaw; // yaw de cámara: adelante = (sin yaw, cos yaw)
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    const dx = fx * my + rx * mx, dz = fz * my + rz * mx;
    const target = input.sprint ? 7.0 : input.walk ? 1.6 : 4.3;
    const want = Math.min(1, Math.hypot(dx, dz));
    const tvx = dx * target, tvz = dz * target;
    const acc = this.onGround ? 14 : 3;
    this.vx = damp(this.vx, want > 0.05 ? tvx : 0, acc, dt); this.vz = damp(this.vz, want > 0.05 ? tvz : 0, acc, dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.speed = Math.hypot(this.vx, this.vz);
    if (this.speed > 0.3) this.h = dampAngle(this.h, Math.atan2(this.vx, this.vz), 12, dt);
    // salto y suelo
    const gh = G.col.groundHeight(this.x, this.z);
    if (input.jump && this.onGround) { this.vy = 4.6; this.onGround = false; }
    this.vy -= 18 * dt; this.y += this.vy * dt;
    if (this.y <= gh) { this.y = this.y < gh - 0.2 ? gh : Math.max(this.y, gh); if (this.y <= gh) { this.y = gh; this.vy = 0; this.onGround = true; } }
    // colisiones con paredes y postes
    for (let it = 0; it < 2; it++) {
      const n = G.col.circleContacts(this.x, this.z, this.radius, 1.5);
      for (let k = 0; k < n; k++) { const c = G.col.q[k]; this.x += c.nx * c.depth; this.z += c.nz * c.depth; const vn = this.vx * c.nx + this.vz * c.nz; if (vn < 0) { this.vx -= vn * c.nx; this.vz -= vn * c.nz; } }
    }
    // colisión con vehículos (empuje y atropello)
    for (const v of G.nearbyVehicles(this.x, this.z, 8)) {
      const fxv = Math.sin(v.h), fzv = Math.cos(v.h);
      for (const off of v.circleOff) {
        const cx = v.x + fxv * off, cz = v.z + fzv * off; const ex = this.x - cx, ez = this.z - cz; const rr = v.radius + this.radius; const d2 = ex * ex + ez * ez;
        if (d2 < rr * rr) {
          const d = Math.sqrt(d2) || 1e-3; const nx = ex / d, nz = ez / d;
          const rel = (v.vx - this.vx) * nx + (v.vz - this.vz) * nz;
          if (rel > 6 && v.driver !== 'player') { G.hurtPlayer(rel * 4, v); }
          this.x += nx * (rr - d); this.z += nz * (rr - d);
        }
      }
    }
    // animación
    const sp = this.speed; this.anim.phase += 4.9 * Math.pow(sp, 0.45) * dt; this.anim.amp = damp(this.anim.amp, Math.min(0.75, sp * 0.14), 10, dt); this.anim.lean = damp(this.anim.lean, sp > 5 ? 0.12 : 0, 6, dt);
    if (!this.onGround) this.anim.amp = 0.3;
    if (input.enter) this.tryEnter();
  }
  tryEnter() {
    const G = this.game; let best = null, bd = 1e9;
    for (const v of G.nearbyVehicles(this.x, this.z, 7)) {
      if (v.dead) continue;
      const d = Math.hypot(v.x - this.x, v.z - this.z) - v.boundR; if (d < 3.2 && d < bd) { bd = d; best = v; }
    }
    if (best) this.enterVehicle(best);
  }
  enterVehicle(v) {
    const G = this.game;
    if (v.driver === 'ai') G.carjack(v, this);
    if (v.mode !== 'physics') v.toPhysics?.();
    v.driver = 'player'; this.vehicle = v; this.hidden = !v.spec.bike; this.vx = this.vz = 0; this.fell = false;
    if (v.spec.bike) { this.anim.sit = 1; this.anim.armPose = -1.1; this.anim.amp = 0; }
    G.onEnterVehicle(v);
  }
  exitVehicle() {
    const v = this.vehicle; if (!v) return; const G = this.game;
    if (v.speed > 9) return; // demasiado rápido para bajarse
    const rx = -Math.cos(v.h), rz = Math.sin(v.h);
    // puerta del conductor: lado izquierdo (−derecha)
    let px = v.x - rx * (v.spec.wid / 2 + 0.55), pz = v.z - rz * (v.spec.wid / 2 + 0.55);
    if (G.col.circleContacts(px, pz, 0.3, 1.5) > 0) { px = v.x + rx * (v.spec.wid / 2 + 0.55); pz = v.z + rz * (v.spec.wid / 2 + 0.55); }
    this.x = px; this.z = pz; this.y = G.col.groundHeight(px, pz); this.h = v.h; this.hidden = false; this.anim.sit = 0; this.anim.armPose = null;
    v.driver = null; v.input.throttle = 0; v.input.brake = 0; v.input.steer = 0; v.input.handbrake = 1;
    this.vehicle = null; G.onExitVehicle(v);
  }
  fallOff() {
    const v = this.vehicle; if (!v) return; const G = this.game;
    this.fell = true; this.anim.sit = 0; this.anim.armPose = null;
    this.x = v.x + Math.sin(v.h) * 1.5; this.z = v.z + Math.cos(v.h) * 1.5; this.y = G.col.groundHeight(this.x, this.z); this.hidden = false;
    this.vx = v.vx * 0.5; this.vz = v.vz * 0.5; v.driver = null; v.input.throttle = 0; v.input.handbrake = 1; this.vehicle = null;
    this.health -= Math.min(40, v.impact * 3); this.fallT = 1.2;
    G.ui?.hud.toast('¡Te caíste de la moto!'); G.onExitVehicle(v); v.impact = 0;
    if (this.health <= 0) G.wasted('Accidente en moto');
  }
  driveUpdate(dt, input) {
    const v = this.vehicle; const G = this.game;
    if (v.spec.bike) { this.x = v.x - Math.sin(v.h) * 0.25; this.z = v.z - Math.cos(v.h) * 0.25; this.y = v.y + 0.18; this.h = v.h; this.anim.lean = v.pitch; }
    if (G.controlsLocked) { v.input.throttle = 0; v.input.brake = 0; v.input.steer = 0; v.input.handbrake = 1; }
    else {
      v.input.throttle = input.throttle; v.input.brake = input.brake;
      // dirección suavizada (teclado) — el joystick ya es analógico
      const target = input.steer;
      const rate = Math.abs(target) > Math.abs(this._steer || 0) ? 5.5 : 8;
      this._steer = (this._steer || 0) + clamp(target - (this._steer || 0), -rate * dt, rate * dt);
      v.input.steer = this._steer; v.input.handbrake = input.handbrake;
      v.horn = input.horn ? 1 : 0;
      if (v.horn && !this._horned) G.peds.honk(v); this._horned = !!v.horn;
    }
    if (!v.spec.bike) { this.x = v.x; this.z = v.z; this.y = v.y; this.h = v.h; }
    if (input.enter) this.exitVehicle();
    if (input.reset) G.resetVehicle(v);
    void wrapAngle;
  }
}
