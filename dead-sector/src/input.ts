import * as THREE from 'three';
import type { Game } from './game';
import type { Weapon } from './player';
import { sfx } from './audio';

interface Stick { id: number; ox: number; oy: number; x: number; y: number; on: boolean; base: HTMLElement; knob: HTMLElement }
export class Input {
  keys = new Set<string>(); mouse = { x: 0, y: 0, down: false, has: false };
  touch: boolean; enabled = false;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.3); private hit = new THREE.Vector3();
  move: Stick; aim: Stick; aimAng = 0; cross: HTMLElement;
  constructor(private g: Game, private cam: THREE.PerspectiveCamera, private el: HTMLCanvasElement, private onPause: () => void) {
    this.touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    this.cross = document.getElementById('cross')!;
    const mk = (side: string): Stick => { const base = document.getElementById(side + 'Base')!, knob = document.getElementById(side + 'Knob')!; return { id: -1, ox: 0, oy: 0, x: 0, y: 0, on: false, base, knob }; };
    this.move = mk('l'); this.aim = mk('r');
    const tl = document.getElementById('touch')!;
    if (this.touch) document.body.classList.add('touch');
    tl.addEventListener('pointerdown', (e) => { if (!this.enabled) return; sfx.init(); e.preventDefault(); const s = e.clientX < innerWidth / 2 ? this.move : this.aim; if (s.on) return; s.on = true; s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = s.y = 0; tl.setPointerCapture(e.pointerId); this.drawStick(s); });
    tl.addEventListener('pointermove', (e) => { for (const s of [this.move, this.aim]) if (s.on && s.id === e.pointerId) { let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const l = Math.hypot(dx, dy), R = 60; if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; } s.x = dx / R; s.y = dy / R; this.drawStick(s); } });
    const up = (e: PointerEvent) => { for (const s of [this.move, this.aim]) if (s.on && s.id === e.pointerId) { s.on = false; s.x = s.y = 0; this.drawStick(s); } };
    tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', up);
    el.addEventListener('mousemove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.has = true; });
    el.addEventListener('mousedown', (e) => { if (e.button === 0) { this.mouse.down = true; sfx.init(); } });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.enabled) this.g.cycle(e.deltaY > 0 ? 1 : -1); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return; this.keys.add(e.code); sfx.init();
      const w: Record<string, Weapon> = { Digit1: 'pistols', Digit2: 'rifle', Digit3: 'shotgun' };
      if (w[e.code]) this.g.switchWeapon(w[e.code]);
      if (e.code === 'KeyQ') this.g.cycle(-1); if (e.code === 'KeyE') this.g.cycle(1);
      if (e.code === 'Escape' || e.code === 'KeyP') this.onPause();
      if (e.code === 'KeyM') sfx.setMuted(!sfx.muted);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });
  }
  private drawStick(s: Stick) {
    s.base.style.display = s.on ? 'block' : 'none'; s.knob.style.display = s.on ? 'block' : 'none';
    s.base.style.transform = `translate(${s.ox - 60}px,${s.oy - 60}px)`; s.knob.style.transform = `translate(${s.ox - 28 + s.x * 60}px,${s.oy - 28 + s.y * 60}px)`;
  }
  /** Converts screen-space input into world move vector + aim angle for the game. */
  update() {
    const g = this.g, cam = this.cam;
    const f = new THREE.Vector3(); cam.getWorldDirection(f); const fx = f.x, fz = f.z, fl = Math.hypot(fx, fz) || 1; const Fx = fx / fl, Fz = fz / fl, Rx = -Fz, Rz = Fx;
    let sx = 0, sy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) sy -= 1; if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) sy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) sx -= 1; if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) sx += 1;
    if (this.move.on) { sx = this.move.x; sy = this.move.y; }
    g.inp.mx = this.enabled ? Rx * sx - Fx * sy : 0; g.inp.mz = this.enabled ? Rz * sx - Fz * sy : 0;
    let firing = false;
    if (this.aim.on && Math.hypot(this.aim.x, this.aim.y) > 0.25) {
      const ax = Rx * this.aim.x - Fx * this.aim.y, az = Rz * this.aim.x - Fz * this.aim.y; this.aimAng = Math.atan2(ax, az); firing = Math.hypot(this.aim.x, this.aim.y) > 0.4;
    } else if (this.move.on && Math.hypot(sx, sy) > 0.3 && !this.mouse.has) {
      this.aimAng = Math.atan2(g.inp.mx, g.inp.mz);
    } else if (this.mouse.has && !this.touch) {
      const r = this.el.getBoundingClientRect(); this.ndc.set(((this.mouse.x - r.left) / r.width) * 2 - 1, -((this.mouse.y - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.ndc, cam); if (this.ray.ray.intersectPlane(this.plane, this.hit)) this.aimAng = Math.atan2(this.hit.x - g.p.x, this.hit.z - g.p.z);
      firing = this.mouse.down;
    }
    g.inp.aim = this.aimAng; g.inp.firing = this.enabled && firing;
    this.cross.style.display = this.enabled && this.mouse.has && !this.touch ? 'block' : 'none';
    this.cross.style.transform = `translate(${this.mouse.x - 18}px,${this.mouse.y - 18}px)`;
  }
}
