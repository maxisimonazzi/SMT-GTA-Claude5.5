// Entrada: teclado, mouse (pointer lock) y joystick (Gamepad API, mapeo estándar).
import { clamp } from './util.js';

export class Input {
  constructor(canvasGetter) {
    this.keys = new Set(); this.pressed = new Set(); this.canvasGetter = canvasGetter;
    this.mdx = 0; this.mdy = 0; this.wheel = 0; this.locked = false; this.mouseDown = new Set(); this.lastMouseMove = 0;
    this.gp = null; this.gpPrev = [];
    this.enabled = true;
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouseDown.clear(); });
    addEventListener('mousemove', (e) => { if (this.locked || (this.mouseDown.has(0) && this.dragLook && e.target && e.target.id === 'game-canvas')) { this.mdx += e.movementX; this.mdy += e.movementY; this.lastMouseMove = performance.now(); } });
    addEventListener('mousedown', (e) => { this.mouseDown.add(e.button); if (!this.locked && this.enabled && this.wantLock) this.lock(); });
    addEventListener('mouseup', (e) => this.mouseDown.delete(e.button));
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { this.locked = !!document.pointerLockElement; });
    this.wantLock = false; this.dragLook = true;
  }
  lock() { const c = this.canvasGetter(); if (c && c.requestPointerLock) { try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { /* */ } } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(...codes) { for (const c of codes) if (this.keys.has(c)) return true; return false; }
  hit(...codes) { for (const c of codes) if (this.pressed.has(c)) return true; return false; }
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    this.gp = null; for (const p of pads) if (p && p.connected) { this.gp = p; break; }
  }
  gpBtn(i) { return this.gp && this.gp.buttons[i] ? this.gp.buttons[i].value : 0; }
  gpHit(i) { const now = this.gpBtn(i) > 0.5; const was = this.gpPrev[i]; return now && !was; }
  gpAxis(i) { if (!this.gp) return 0; const v = this.gp.axes[i] || 0; return Math.abs(v) < 0.14 ? 0 : v; }
  // Estado abstracto por frame
  read() {
    this.pollGamepad();
    const k = (a) => this.down(...a) ? 1 : 0;
    const st = {
      moveX: k(['KeyD', 'ArrowRight']) - k(['KeyA', 'ArrowLeft']) + this.gpAxis(0),
      moveY: k(['KeyW', 'ArrowUp']) - k(['KeyS', 'ArrowDown']) - this.gpAxis(1),
      throttle: Math.max(k(['KeyW', 'ArrowUp']), this.gpBtn(7)),
      brake: Math.max(k(['KeyS', 'ArrowDown']), this.gpBtn(6)),
      steer: clamp(k(['KeyD', 'ArrowRight']) - k(['KeyA', 'ArrowLeft']) + this.gpAxis(0), -1, 1),
      handbrake: Math.max(k(['Space']), this.gpBtn(0) > 0.5 ? 1 : 0),
      sprint: this.down('ShiftLeft', 'ShiftRight') || this.gpBtn(0) > 0.5,
      walk: this.down('AltLeft', 'ControlLeft'),
      jump: this.hit('Space') || this.gpHit(2),
      enter: this.hit('KeyF', 'Enter') || this.gpHit(3),
      horn: this.down('KeyH') || this.gpBtn(10) > 0.5 || this.mouseDown.has(2) && false,
      camera: this.hit('KeyC', 'KeyV') || this.gpHit(8),
      map: this.hit('KeyM') || this.gpHit(9) && false,
      pause: this.hit('Escape', 'KeyP') || this.gpHit(9),
      reset: this.hit('KeyR'),
      mission: this.hit('KeyN'),
      lookX: this.mdx + this.gpAxis(2) * 14, lookY: this.mdy + this.gpAxis(3) * 10,
      mouseLook: (performance.now() - this.lastMouseMove) < 1400 || Math.abs(this.gpAxis(2)) + Math.abs(this.gpAxis(3)) > 0,
      lookBack: this.down('KeyB') || this.gpBtn(11) > 0.5,
    };
    st.moveX = clamp(st.moveX, -1, 1); st.moveY = clamp(st.moveY, -1, 1);
    this.mdx = 0; this.mdy = 0; this.pressed.clear();
    if (this.gp) this.gpPrev = this.gp.buttons.map(b => b.value > 0.5);
    return st;
  }
}
