// Marcadores 3D de misión: cilindro luminoso + flecha flotante.
import * as THREE from 'three';

let gradTex = null;
function grad() {
  if (gradTex) return gradTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0.85)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 64); gradTex = new THREE.CanvasTexture(c); return gradTex;
}
export class Marker {
  constructor(scene, x, z, { color = '#ffc94a', radius = 2.6, height = 3.2, arrow = true, y = 0.15 } = {}) {
    this.scene = scene; this.group = new THREE.Group(); this.group.position.set(x, y, z);
    const mat = new THREE.MeshBasicMaterial({ color, map: grad(), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 32, 1, true), mat); cyl.position.y = height / 2; this.group.add(cyl);
    const ringM = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.92, radius, 40).rotateX(-Math.PI / 2), ringM); ring.position.y = 0.04; this.group.add(ring);
    if (arrow) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.1, 4), new THREE.MeshBasicMaterial({ color, fog: false })); a.rotation.x = Math.PI; a.position.y = height + 1.6; this.arrow = a; this.group.add(a);
    }
    this.cyl = cyl; this.t = Math.random() * 6; this.radius = radius;
    scene.add(this.group);
  }
  get x() { return this.group.position.x; } get z() { return this.group.position.z; }
  set(x, z) { this.group.position.set(x, 0.15, z); }
  update(dt) { this.t += dt; if (this.arrow) { this.arrow.position.y = this.cyl.geometry.parameters.height + 1.6 + Math.sin(this.t * 3) * 0.3; this.arrow.rotation.y += dt * 2; } this.cyl.scale.setScalar(1 + Math.sin(this.t * 4) * 0.03); }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
