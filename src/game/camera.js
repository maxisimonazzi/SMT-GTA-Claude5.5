// Cámara: persecución de vehículo (con vista libre temporal con el mouse), órbita a pie,
// colisión contra edificios y FOV dinámico según velocidad.
import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/util.js';

export class CameraRig {
  constructor(camera, game) {
    this.cam = camera; this.game = game;
    this.yaw = 0; this.pitch = 0.18; this.dist = 4.2; this.mode = 0; // 0 cerca, 1 lejos, 2 capó
    this.freeT = 0; this.pos = new THREE.Vector3(); this.target = new THREE.Vector3(); this.shake = 0;
    this.baseFov = 62; this.fov = 62; this.initialized = false;
  }
  cycle() { this.mode = (this.mode + 1) % 3; }
  update(dt, input, settings) {
    const G = this.game, P = G.player, sens = 0.0024 * (settings.mouseSens || 1), inv = settings.invertY ? -1 : 1;
    const v = P.vehicle;
    const lx = input.lookX * sens, ly = input.lookY * sens * inv;
    if (v) {
      const s = v.spec;
      const moving = v.speed > 1.5;
      const velYaw = moving ? Math.atan2(v.vx, v.vz) : v.h;
      // con marcha atrás mirar hacia el frente del auto igualmente
      const followYaw = (v.vF < -1) ? v.h : (moving ? dampAngle(v.h, velYaw, 1.5, 1) : v.h);
      if (Math.abs(lx) + Math.abs(ly) > 0.0005) { this.freeT = 1.6; this.yaw -= lx; this.pitch = clamp(this.pitch + ly, -0.2, 1.1); }
      else this.freeT -= dt;
      if (this.freeT <= 0) {
        this.yaw = dampAngle(this.yaw, followYaw + (input.lookBack ? Math.PI : 0), input.lookBack ? 30 : 4.2, dt);
        this.pitch = damp(this.pitch, 0.16, 2.5, dt);
      }
      const far = this.mode === 1;
      const d = (s.len * 0.62 + 3.6) * (far ? 1.45 : 1) + v.speed * 0.03;
      const hgt = s.hgt * 0.75 + 1.25 + (far ? 1.2 : 0);
      this.target.set(v.x, v.y + s.hgt * 0.72, v.z);
      if (this.mode === 2) { // cámara de capó
        const fx = Math.sin(v.h), fz = Math.cos(v.h);
        this.pos.set(v.x + fx * (s.len * 0.12), v.y + s.hgt * 0.82, v.z + fz * (s.len * 0.12));
        this.cam.position.copy(this.pos);
        this.cam.lookAt(v.x + fx * 30, v.y + s.hgt * 0.7, v.z + fz * 30);
        this.cam.rotateZ(-v.roll * 0.6);
        this.applyFov(dt, v.speed); this.yaw = v.h; return;
      }
      this.placeOrbit(dt, d, hgt, true);
      this.applyFov(dt, v.speed);
    } else {
      this.yaw -= lx; this.pitch = clamp(this.pitch + ly, -0.5, 1.2);
      this.target.set(P.x, P.y + 1.6, P.z);
      const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
      this.target.x += rx * -0.35; this.target.z += rz * -0.35; // hombro derecho
      this.placeOrbit(dt, 3.9, 0.35, false);
      this.applyFov(dt, 0);
    }
  }
  placeOrbit(dt, dist, hgt, vehicle) {
    const col = this.game.col;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const bx = -Math.sin(this.yaw) * cp, bz = -Math.cos(this.yaw) * cp;
    let d = dist;
    const tx = this.target.x, tz = this.target.z;
    let wx = tx + bx * d, wz = tz + bz * d; const wy = this.target.y + sp * d + hgt * (vehicle ? 0.35 : 0);
    // colisión con paredes más altas que la cámara
    const t = col.raycast(tx, tz, wx, wz, Math.max(1.5, wy - 0.3));
    if (t < 1) { d = Math.max(0.8, d * t - 0.45); wx = tx + bx * d; wz = tz + bz * d; }
    const desired = new THREE.Vector3(wx, Math.max(this.target.y + sp * d + (vehicle ? hgt * 0.35 : 0), 0.6), wz);
    if (!this.initialized) { this.pos.copy(desired); this.initialized = true; }
    const k = vehicle ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-22 * dt);
    this.pos.lerp(desired, k);
    // si la interpolación dejaría la cámara detrás de una pared, saltar
    if (col.raycast(tx, tz, this.pos.x, this.pos.z, Math.max(1.5, this.pos.y - 0.3)) < 1) this.pos.copy(desired);
    this.cam.position.copy(this.pos);
    if (this.shake > 0.001) { this.cam.position.x += (Math.random() - 0.5) * this.shake; this.cam.position.y += (Math.random() - 0.5) * this.shake; this.shake = damp(this.shake, 0, 8, dt); }
    this.cam.lookAt(this.target.x, this.target.y + (vehicle ? 0.35 : 0), this.target.z);
  }
  applyFov(dt, speed) {
    const target = this.baseFov + clamp((speed - 12) * 0.35, 0, 14);
    this.fov = damp(this.fov, target, 3, dt);
    if (Math.abs(this.cam.fov - this.fov) > 0.05) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
  // Rumbo horizontal de la cámara (para mover al jugador a pie)
  get forwardYaw() { return this.yaw; }
}
export { wrapAngle };
