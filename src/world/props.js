// Semáforos visibles (uno por acceso a cada cruce semaforizado de OSM), sincronizados con la lógica.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export class TrafficLights {
  constructor(game) {
    this.game = game; const net = game.net, sig = game.signals;
    this.items = [];
    const T = [0, 0, 0, 0];
    for (let n = 0; n < net.nodes.length; n++) {
      if (sig.nodeCtrl[n] < 0) continue;
      for (const inc of net.nodes[n].inc) {
        const e = inc.e, dir = inc.dir; if (e.len < 8) continue;
        const s = Math.max(1, e.len - net.jr[n] - 3.2);
        const sides = [1]; if (e.oneway && e.lanesF >= 3) sides.push(-1);
        for (const sd of sides) {
          // buscar la vereda (o cantero central) hacia afuera del borde de la calzada: nunca dejar el poste sobre el asfalto
          let ok = false;
          for (let k = 0; k <= 24 && !ok; k++) { const lat = sd * (e.width / 2 - 0.5 + k * 0.5); net.sample(e, dir, s, lat, T); if (game.col.groundHeight(T[0], T[1]) > 0.08) { net.sample(e, dir, s, lat + sd * 0.55, T); ok = game.col.groundHeight(T[0], T[1]) > 0.08; } }
          if (!ok) continue;
          const x = T[0], z = T[1]; const face = Math.atan2(-T[2], -T[3]); // mira hacia el tránsito que llega
          if (game.col.circleContacts(x, z, 0.2, 1) > 0 && game.col.q.some(c => c.kind === 0)) continue; // dentro de un edificio
          const idx = this.items.length; this.items.push({ x, z, face, n, e, dir, state: -1 });
          const c = game.col.addCircle(x, z, 0.12, 4); c.breakable = true; c.breakSpeed = 85 / 3.6; c.breakLoss = 0.18; c.signalPole = idx;
        }
      }
    }
    const N = this.items.length;
    const pole = new THREE.CylinderGeometry(0.06, 0.08, 3.3, 6); pole.translate(0, 1.65, 0);
    const head = new THREE.BoxGeometry(0.34, 0.95, 0.24); head.translate(0, 3.05, 0.02);
    const visor = new THREE.BoxGeometry(0.4, 1.02, 0.04); visor.translate(0, 3.05, -0.1);
    const body = mergeGeometries([pole.toNonIndexed(), head.toNonIndexed(), visor.toNonIndexed()]);
    this.poles = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.6, metalness: 0.3 }), N);
    this.poles.castShadow = true;
    const lamp = (y) => { const g = new THREE.CircleGeometry(0.1, 12); g.translate(0, y, 0.145); return g; };
    this.lamps = [3.35, 3.05, 2.75].map((y, i) => { const m = new THREE.InstancedMesh(lamp(y), new THREE.MeshBasicMaterial({ color: 0xffffff }), N); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); m.userData.idx = i; return m; });
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
    this.items.forEach((it, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.face); p.set(it.x, 0.15, it.z); M.compose(p, q, s); this.poles.setMatrixAt(i, M); for (const l of this.lamps) l.setMatrixAt(i, M); });
    game.scene.add(this.poles, ...this.lamps);
    this.c = new THREE.Color(); this._M = M; this._q = q; this._p = p; this._s = s;
    this.acc = 1;
  }
  // poste derribado: queda tumbado en el piso hacia donde iba el vehículo
  breakPole(i, dx, dz) {
    const it = this.items[i]; if (!it || it.broken) return; it.broken = true;
    const ax = new THREE.Vector3(dz, 0, -dx).normalize(); const q2 = new THREE.Quaternion().setFromAxisAngle(ax, 1.5).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.face));
    this._M.compose(this._p.set(it.x, 0.2, it.z), q2, this._s.set(1, 1, 1)); this.poles.setMatrixAt(i, this._M); this.poles.instanceMatrix.needsUpdate = true;
    const z0 = new THREE.Matrix4().makeScale(0, 0, 0); for (const l of this.lamps) { l.setMatrixAt(i, z0); l.instanceMatrix.needsUpdate = true; }
  }
  update(dt) {
    this.acc += dt; if (this.acc < 0.1) return; this.acc = 0;
    const sig = this.game.signals; const ON = [[5, 0.25, 0.15], [5, 3.2, 0.2], [0.3, 5, 1.5]], OFF = [[0.18, 0.04, 0.04], [0.18, 0.14, 0.03], [0.03, 0.14, 0.08]];
    let changed = false;
    this.items.forEach((it, i) => {
      const st = sig.stateFor(it.n, it.e, it.dir); if (st === it.state) return; it.state = st; changed = true;
      // st: 0 verde, 1 amarillo, 2 rojo -> lámparas [rojo, amarillo, verde]
      const on = [st === 2, st === 1, st === 0];
      this.lamps.forEach((m, k) => { const c = on[k] ? ON[k] : OFF[k]; m.setColorAt(i, this.c.setRGB(c[0], c[1], c[2])); });
    });
    if (changed) for (const m of this.lamps) m.instanceColor.needsUpdate = true;
  }
}

// Paradas de colectivo en las posiciones reales de OSM (refugio con banco y cartel)
export function buildBusStops(game) {
  const stops = game.map.busStops || []; if (!stops.length) return null;
  const parts = [];
  const add = (g, x, y, z) => { g.translate(x, y, z); parts.push(g.index ? g.toNonIndexed() : g); };
  add(new THREE.BoxGeometry(2.8, 0.08, 1.5), 0, 2.45, -0.15);          // techo
  add(new THREE.BoxGeometry(2.8, 1.6, 0.05), 0, 1.35, -0.85);          // panel trasero
  add(new THREE.BoxGeometry(0.06, 2.4, 0.06), -1.35, 1.2, -0.8);       // postes
  add(new THREE.BoxGeometry(0.06, 2.4, 0.06), 1.35, 1.2, -0.8);
  add(new THREE.BoxGeometry(2.2, 0.06, 0.4), 0, 0.5, -0.55);           // banco
  add(new THREE.BoxGeometry(0.06, 2.6, 0.06), 1.9, 1.3, 0.3);          // poste del cartel
  add(new THREE.BoxGeometry(0.05, 0.5, 0.35), 1.9, 2.5, 0.3);          // cartel
  const geo = mergeGeometries(parts);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3b5f7a, roughness: 0.5, metalness: 0.4 });
  const mesh = new THREE.InstancedMesh(geo, mat, stops.length); mesh.castShadow = true;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  stops.forEach((b, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.a); p.set(b.x, 0.15, b.z); M.compose(p, q, s); mesh.setMatrixAt(i, M); const bx = b.x - Math.sin(b.a) * 0.6, bz = b.z - Math.cos(b.a) * 0.6; game.col.addCircle(bx, bz, 0.9, 5); });
  game.scene.add(mesh); return mesh;
}
