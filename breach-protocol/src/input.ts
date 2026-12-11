import * as THREE from 'three';
import type { Game, Unit } from './game';
import { CamCtl } from './camera';
import { Markers } from './markers';
import { sfx } from './audio';

interface P { id: number; x: number; y: number; sx: number; sy: number; button: number; touch: boolean; op: Unit | null; mode: 'tap' | 'maybeAim' | 'aim' | 'pan' | 'rtap' }
export interface Ctl { togglePause(): void; focusOp(u: Unit): void }

export class Input {
  ptrs = new Map<number, P>();
  pointer: { x: number; z: number } | null = null;
  keys = new Set<string>();
  enabled = false;
  private ray = new THREE.Raycaster(); private ndc = new THREE.Vector2(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); private hit = new THREE.Vector3();
  private pinch = 0; private mid = { x: 0, y: 0 };
  onHint: (t: string) => void = () => {};
  constructor(private g: Game, private cam: CamCtl, private el: HTMLCanvasElement, private mk: Markers, private ctl: Ctl) {
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (this.enabled) this.cam.zoomBy(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
    window.addEventListener('keydown', (e) => this.key(e, true)); window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.keys.clear());
  }
  ground(cx: number, cy: number): { x: number; z: number } | null {
    const r = this.el.getBoundingClientRect(); this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam.cam);
    return this.ray.ray.intersectPlane(this.plane, this.hit) ? { x: this.hit.x, z: this.hit.z } : null;
  }
  private opAt(g: { x: number; z: number }, tol: number): Unit | null {
    let best: Unit | null = null, bd = tol;
    for (const o of this.g.ops) { if (!o.alive) continue; const d = Math.hypot(o.x - g.x, o.z - g.z - 0.3); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  private down(e: PointerEvent) {
    if (!this.enabled) return; sfx.init(); this.el.setPointerCapture(e.pointerId);
    const touch = e.pointerType === 'touch', g = this.ground(e.clientX, e.clientY);
    const p: P = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, touch, op: null, mode: 'tap' };
    if (e.button === 1) p.mode = 'pan'; else if (e.button === 2) p.mode = 'rtap';
    else if (g && !this.g.throwMode) { p.op = this.opAt(g, touch ? 1.9 : 1.35); if (p.op) p.mode = 'maybeAim'; }
    this.ptrs.set(e.pointerId, p);
    if (this.ptrs.size === 2) { for (const q of this.ptrs.values()) { q.mode = 'pan'; this.g.aimPreview = null; } this.initPinch(); }
  }
  private initPinch() { const [a, b] = [...this.ptrs.values()]; this.pinch = Math.hypot(a.x - b.x, a.y - b.y); this.mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  private move(e: PointerEvent) {
    const g0 = this.ground(e.clientX, e.clientY); if (g0 && !e.pointerType.includes('touch')) this.pointer = g0; else if (g0) this.pointer = g0;
    const p = this.ptrs.get(e.pointerId); if (!p || !this.enabled) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    const moved = Math.hypot(p.x - p.sx, p.y - p.sy), H = this.el.clientHeight;
    if (this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (this.pinch > 0) this.cam.zoomBy(this.pinch / Math.max(1, d));
      this.cam.panPixels(m.x - this.mid.x, m.y - this.mid.y, H); this.pinch = d; this.mid = m; return;
    }
    if (p.mode === 'maybeAim' && moved > 10) { p.mode = 'aim'; if (p.op && !this.g.sel.includes(p.op)) this.g.sel = [p.op]; }
    if (p.mode === 'aim' && p.op && g0) { this.g.aimPreview = { u: p.op, ang: Math.atan2(g0.x - p.op.x, g0.z - p.op.z) }; return; }
    if (p.mode === 'tap' && p.touch && moved > 9) p.mode = 'pan';
    if (p.mode === 'rtap' && moved > 6) p.mode = 'pan';
    if (p.mode === 'pan') this.cam.panPixels(dx, dy, H);
  }
  private up(e: PointerEvent, cancel = false) {
    const p = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId); if (!p || !this.enabled) return;
    if (this.ptrs.size === 1) { for (const q of this.ptrs.values()) q.mode = 'pan'; }
    if (cancel) { this.g.aimPreview = null; return; }
    const g = this.ground(e.clientX, e.clientY);
    if (p.mode === 'aim' && p.op) { const ap = this.g.aimPreview; if (ap) { this.g.orderAim(p.op, ap.ang); sfx.radio(); this.onHint('Overwatch set. Operator will hold that facing.'); } this.g.aimPreview = null; return; }
    if (p.mode === 'maybeAim' && p.op) { this.select(p.op, e.shiftKey); return; }
    if (p.mode === 'rtap' && g) { for (const u of this.g.sel) if (u.alive) this.g.orderAim(u, Math.atan2(g.x - u.x, g.z - u.z)); if (this.g.sel.length) sfx.ui(); return; }
    if (p.mode === 'tap' && g) {
      if (this.g.throwMode) { if (this.g.orderFlash(g.x, g.z)) { this.g.throwMode = false; this.mk.ping(g.x, g.z); } return; }
      const sel = this.g.sel.filter((u) => u.alive);
      if (!sel.length) { this.onHint('Select an operator first.'); return; }
      const out = this.g.orderMove(sel, g.x, g.z);
      if (out.length) { this.mk.ping(out[0].x, out[0].z); if (this.g.paused) this.onHint('Orders queued. Press EXECUTE to go.'); } else { sfx.ui(); this.onHint('No route there.'); }
    }
  }
  select(u: Unit, add = false) {
    if (add && !this.g.sel.includes(u)) this.g.sel = [...this.g.sel, u]; else if (this.g.sel.length === 1 && this.g.sel[0] === u) this.ctl.focusOp(u); else this.g.sel = [u];
    sfx.ui();
  }
  selectAll() { this.g.sel = this.g.ops.filter((o) => o.alive); sfx.ui(); }
  toggleThrow() {
    if (this.g.flashes <= 0) { this.g.radio('Out of flashbangs.', 'warn', 'CMD', 'noflash', 2); return; }
    this.g.throwMode = !this.g.throwMode; sfx.ui(); if (this.g.throwMode) this.onHint('Flashbang ready: tap the target area.');
  }
  breach() { if (this.g.orderBreach()) sfx.ui(); }
  private key(e: KeyboardEvent, down: boolean) {
    if (!this.enabled) return;
    const k = e.code;
    if (down) sfx.init();
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) { if (down) this.keys.add(k); else this.keys.delete(k); e.preventDefault(); return; }
    if (!down) return;
    if (k === 'Digit1') { const o = this.g.ops[0]; if (o.alive) this.select(o); }
    else if (k === 'Digit2') { const o = this.g.ops[1]; if (o.alive) this.select(o); }
    else if (k === 'Tab') { e.preventDefault(); this.selectAll(); }
    else if (k === 'KeyQ') this.toggleThrow();
    else if (k === 'KeyE') this.breach();
    else if (k === 'Space') { e.preventDefault(); this.ctl.togglePause(); }
    else if (k === 'KeyM') sfx.setMuted(!sfx.muted);
    else if (k === 'Escape') { this.g.throwMode = false; this.g.aimPreview = null; }
    else if (k === 'KeyF') { const u = this.g.sel[0]; if (u) this.ctl.focusOp(u); }
    else if (k === 'Equal' || k === 'NumpadAdd') this.cam.zoomBy(0.88);
    else if (k === 'Minus' || k === 'NumpadSubtract') this.cam.zoomBy(1.14);
  }
  update(dt: number) {
    if (!this.enabled) return;
    const sp = this.cam.dist * 0.9 * dt; let dx = 0, dz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1; if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1; if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (dx || dz) this.cam.pan(dx * sp, dz * sp);
  }
}
