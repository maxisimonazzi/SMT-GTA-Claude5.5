// Audio sintetizado con WebAudio (sin archivos): motor, derrape, choques, bocinas, sirena,
// ambiente urbano y jingles de misión.
import { clamp } from './util.js';

export class Audio {
  constructor(settings) { this.settings = settings; this.ctx = null; this.ready = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.settings.volume; this.master.connect(ctx.destination);
    this.comp = ctx.createDynamicsCompressor(); this.comp.connect(this.master);
    this.bus = ctx.createGain(); this.bus.gain.value = 0.9; this.bus.connect(this.comp);
    // ruido reutilizable
    const len = ctx.sampleRate * 2; const nb = ctx.createBuffer(1, len, ctx.sampleRate); const d = nb.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = i % 2 ? w * 0.5 : b * 3.5; }
    this.noise = nb;
    // motor
    this.eng = { o1: ctx.createOscillator(), o2: ctx.createOscillator(), f: ctx.createBiquadFilter(), g: ctx.createGain() };
    const E = this.eng; E.o1.type = 'sawtooth'; E.o2.type = 'square'; E.f.type = 'lowpass'; E.f.frequency.value = 600; E.f.Q.value = 2; E.g.gain.value = 0;
    const g2 = ctx.createGain(); g2.gain.value = 0.35; E.o1.connect(E.f); E.o2.connect(g2); g2.connect(E.f); E.f.connect(E.g); E.g.connect(this.bus); E.o1.start(); E.o2.start();
    // derrape
    this.skid = this.loopNoise('bandpass', 1800, 3, 0);
    // ambiente
    this.amb = this.loopNoise('lowpass', 420, 0.5, 0.05);
    // sirena
    this.sir = { o: ctx.createOscillator(), g: ctx.createGain() }; this.sir.o.type = 'sine'; this.sir.g.gain.value = 0; this.sir.o.connect(this.sir.g); this.sir.g.connect(this.bus); this.sir.o.start();
    // bocina del jugador
    this.hornN = { a: ctx.createOscillator(), b: ctx.createOscillator(), g: ctx.createGain(), f: ctx.createBiquadFilter() };
    const H = this.hornN; H.a.type = H.b.type = 'square'; H.a.frequency.value = 370; H.b.frequency.value = 466; H.f.type = 'lowpass'; H.f.frequency.value = 1800; H.g.gain.value = 0;
    H.a.connect(H.f); H.b.connect(H.f); H.f.connect(H.g); H.g.connect(this.bus); H.a.start(); H.b.start();
    this.ready = true; this.gear = 1; this.rpm = 0.2;
  }
  loopNoise(type, freq, q, gain) {
    const ctx = this.ctx; const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(); return { src, f, g };
  }
  setVolume(v) { if (this.master) this.master.gain.value = v; }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  // sonido espacial simple (distancia + paneo)
  spatial(x, z, game) {
    const cam = game.camera; const dx = x - cam.position.x, dz = z - cam.position.z; const d = Math.hypot(dx, dz);
    const yaw = game.rig.yaw; const right = -dx * Math.cos(yaw) + dz * Math.sin(yaw);
    return { vol: clamp(1 - d / 90, 0, 1) ** 2, pan: clamp(right / Math.max(d, 1), -1, 1) };
  }
  burst({ dur = 0.3, freq = 800, type = 'lowpass', gain = 0.5, pan = 0, q = 1, thump = 0 }) {
    if (!this.ready) return; const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(f); f.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(this.bus); } else g.connect(this.bus);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    if (thump) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.25); const og = ctx.createGain(); og.gain.setValueAtTime(thump, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og); og.connect(this.bus); o.start(t); o.stop(t + 0.32); }
  }
  tone(freqs, dur = 0.15, type = 'triangle', gain = 0.18, gap = 0.11) {
    if (!this.ready) return; const ctx = this.ctx; let t = ctx.currentTime;
    for (const f of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + dur + 0.02); t += gap; }
  }
  crash(v, imp) { if (!this.game) return; const s = this.spatial(v.x, v.z, this.game); if (s.vol < 0.02) return; this.burst({ dur: 0.35 + imp * 0.02, freq: 900 + imp * 60, gain: clamp(imp * 0.08, 0.1, 0.9) * s.vol, pan: s.pan, thump: clamp(imp * 0.05, 0, 0.7) * s.vol }); }
  thud(p, rel) { if (!this.game) return; const s = this.spatial(p.x, p.z, this.game); this.burst({ dur: 0.2, freq: 380, gain: clamp(rel * 0.05, 0.1, 0.6) * s.vol, pan: s.pan, thump: 0.5 * s.vol }); }
  scream() { }
  horn(v, dur = 0.5) {
    if (!this.ready || !this.game) return; const s = this.spatial(v.x, v.z, this.game); if (s.vol < 0.03) return;
    const ctx = this.ctx, t = ctx.currentTime; const base = 300 + (v.id % 5) * 40;
    for (const f of [base, base * 1.26]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * s.vol, t + 0.02); g.gain.setValueAtTime(0.06 * s.vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05); const p = ctx.createStereoPanner(); p.pan.value = s.pan; o.connect(lp); lp.connect(g); g.connect(p); p.connect(this.bus); o.start(t); o.stop(t + dur + 0.08); }
  }
  enterVehicle() { this.burst({ dur: 0.12, freq: 1400, type: 'bandpass', gain: 0.25, q: 3 }); }
  exitVehicle() { this.burst({ dur: 0.15, freq: 900, type: 'bandpass', gain: 0.3, q: 2 }); }
  missionStart() { this.tone([392, 523, 659, 784], 0.22, 'triangle', 0.16, 0.1); }
  missionPass() { this.tone([523, 659, 784, 1047, 1319], 0.35, 'triangle', 0.17, 0.09); }
  missionFail() { this.tone([392, 330, 262, 196], 0.4, 'sawtooth', 0.08, 0.16); }
  coin() { this.tone([988, 1319], 0.12, 'square', 0.07, 0.07); }
  checkpoint() { this.tone([880, 1175], 0.14, 'triangle', 0.14, 0.07); }
  tick() { this.tone([1200], 0.05, 'square', 0.05, 0); }
  update(dt, game) {
    if (!this.ready) return; this.game = game; const P = game.player, v = P.vehicle; const t = this.ctx.currentTime;
    const E = this.eng;
    if (v && !v.dead) {
      const spd = Math.abs(v.vF); const bike = v.spec.bike; const bus = v.type === 'bus';
      // cambios simulados
      const top = v.spec.vmax; const gears = bike ? 5 : 5; const gspan = top / gears;
      let gear = clamp(Math.floor(spd / gspan) + 1, 1, gears); if (v.vF < -0.5) gear = 1;
      const within = (spd - (gear - 1) * gspan) / gspan; const thr = v.input.throttle;
      const target = clamp(0.18 + within * 0.75 + thr * 0.1, 0.15, 1);
      this.rpm += (target - this.rpm) * Math.min(1, dt * 8);
      const base = bike ? 70 : bus ? 28 : 42; const f = base + this.rpm * (bike ? 240 : bus ? 60 : 150);
      E.o1.frequency.setTargetAtTime(f, t, 0.03); E.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
      E.f.frequency.setTargetAtTime(400 + this.rpm * 1800 + thr * 600, t, 0.05);
      E.g.gain.setTargetAtTime((0.06 + thr * 0.08 + this.rpm * 0.05) * (bus ? 1.3 : 1), t, 0.05);
      this.skid.g.gain.setTargetAtTime(clamp(v.slip * 0.5 + (v.input.handbrake && spd > 5 ? 0.15 : 0), 0, 0.45), t, 0.05);
      this.hornN.g.gain.setTargetAtTime(v.horn ? 0.07 : 0, t, 0.01);
    } else { E.g.gain.setTargetAtTime(0, t, 0.08); this.skid.g.gain.setTargetAtTime(0, t, 0.05); this.hornN.g.gain.setTargetAtTime(0, t, 0.02); }
    // sirena: patrulleros cercanos con baliza
    let sv = 0, sp = 0; if (game.police) for (const c of game.police.cars) if (c.siren) { const s = this.spatial(c.x, c.z, game); if (s.vol > sv) { sv = s.vol; sp = s.pan; } }
    const wail = 0.5 + 0.5 * Math.sin(t * 2.2); this.sir.o.frequency.setTargetAtTime(620 + wail * 520, t, 0.05); this.sir.g.gain.setTargetAtTime(sv * 0.08, t, 0.1); void sp;
    // ambiente: más ruido en el microcentro
    const core = clamp(1 - Math.hypot(P.x, P.z) / 2000, 0.2, 1); this.amb.g.gain.setTargetAtTime(0.03 + core * 0.05, t, 0.5);
  }
}
