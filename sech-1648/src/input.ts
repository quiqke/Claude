import * as THREE from 'three';
import type { Game } from './game';
import { Unit, Building, type Formation } from './entities';
import type { Markers } from './markers';
import { HALF, terrainY, groundY, fixTarget } from './map';
import { BUILDINGS, type BuildingKind } from './config';
import { sfx } from './audio';
import { formationSlots } from './formation';

export class CameraCtl {
  tx: number; tz: number;
  dist = 92; tDist = 92;
  ty = 3;
  keys = new Set<string>();
  edge = { x: 0, y: 0 };
  shake = 0;
  constructor(public camera: THREE.PerspectiveCamera, x: number, z: number) { this.tx = x; this.tz = z; }
  get pitch() {
    const t = (this.dist - 26) / (175 - 26);
    return (30 + Math.max(0, Math.min(1, t)) * 30) * Math.PI / 180;
  }
  update(dt: number) {
    this.dist += (this.tDist - this.dist) * Math.min(1, dt * 8);
    const sp = (30 + this.dist * 0.9) * dt;
    let dx = 0, dz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyA_pan')) dx -= 1;
    dx += this.edge.x; dz += this.edge.y;
    this.tx = Math.max(-HALF, Math.min(HALF, this.tx + dx * sp));
    this.tz = Math.max(-HALF + 10, Math.min(HALF + 20, this.tz + dz * sp));
    const gy = Math.max(terrainY(this.tx, this.tz), 0.5);
    this.ty += (gy - this.ty) * Math.min(1, dt * 3);
    const p = this.pitch;
    const sh = this.shake > 0 ? this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.camera.position.set(this.tx + (Math.random() - 0.5) * sh, this.ty + Math.sin(p) * this.dist + (Math.random() - 0.5) * sh, this.tz + Math.cos(p) * this.dist);
    this.camera.lookAt(this.tx, this.ty, this.tz);
  }
  zoom(delta: number) {
    this.tDist = Math.max(26, Math.min(175, this.tDist * Math.pow(1.12, delta)));
  }
}

export interface Selection { units: Unit[]; building: Building | null }

export class Input {
  sel: Selection = { units: [], building: null };
  mode: 'normal' | 'place' | 'amove' = 'normal';
  placeKind: BuildingKind | null = null;
  mouse = { x: 0, y: 0, inside: false };
  private lmb: { x: number; y: number } | null = null;
  private rmb: { x: number; y: number; gx: number; gz: number } | null = null;
  private mmb: { x: number; y: number; tx: number; tz: number } | null = null;
  private lastClick = { t: 0, x: 0, y: 0 };
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private v = new THREE.Vector3();
  boxEl: HTMLElement;
  onSelectionChange: () => void = () => {};
  ground = { x: 0, z: 0, ok: false };
  hover: Unit | Building | null = null;
  paused = false;
  onPause: (p: boolean) => void = () => {};

  constructor(private game: Game, private cam: CameraCtl, private canvas: HTMLCanvasElement, private markers: Markers) {
    this.boxEl = document.getElementById('selbox')!;
    canvas.addEventListener('mousedown', (e) => this.down(e));
    window.addEventListener('mousemove', (e) => this.move(e));
    window.addEventListener('mouseup', (e) => this.up(e));
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.zoom(Math.sign(e.deltaY)); }, { passive: false });
    canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; this.cam.edge.x = this.cam.edge.y = 0; });
    canvas.addEventListener('mouseenter', () => { this.mouse.inside = true; });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.cam.keys.clear());
  }

  // ---------- пикинг ----------
  groundAt(sx: number, sy: number): { x: number; z: number } | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    let t = 0, prev = 0;
    for (let i = 0; i < 600; i++) {
      t += 1.0;
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < groundY(x, z)) {
        let lo = prev, hi = t;
        for (let k = 0; k < 10; k++) {
          const m = (lo + hi) / 2;
          const mx = o.x + d.x * m, my = o.y + d.y * m, mz = o.z + d.z * m;
          if (my < groundY(mx, mz)) hi = m; else lo = m;
        }
        return { x: o.x + d.x * hi, z: o.z + d.z * hi };
      }
      prev = t;
    }
    return null;
  }

  toScreen(x: number, y: number, z: number): { x: number; y: number; vis: boolean } {
    this.v.set(x, y, z).project(this.cam.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (this.v.x + 1) / 2 * r.width, y: r.top + (1 - this.v.y) / 2 * r.height, vis: this.v.z < 1 && this.v.z > -1 };
  }

  unitAt(sx: number, sy: number, filter?: (u: Unit) => boolean): Unit | null {
    let best: Unit | null = null, bd = Infinity;
    const H = this.canvas.clientHeight;
    const k = H / 2 / Math.tan((this.cam.camera.fov * Math.PI) / 360);
    for (const u of this.game.units) {
      if (u.dead || (filter && !filter(u))) continue;
      const hgt = u.kind === 'cavalry' ? 1.6 : u.kind === 'cannon' ? 0.8 : 1.0;
      const p = this.toScreen(u.x, u.y + hgt, u.z);
      if (!p.vis) continue;
      const depth = this.cam.camera.position.distanceTo(this.v.set(u.x, u.y, u.z));
      const rad = Math.max(9, (k / depth) * (u.kind === 'cavalry' || u.kind === 'cannon' ? 1.6 : 1.0));
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < rad && d < bd) { bd = d; best = u; }
    }
    return best;
  }

  buildingAt(sx: number, sy: number): Building | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam.camera);
    const objs = this.game.buildings.filter((b) => !b.dead).map((b) => b.body);
    const hit = this.ray.intersectObjects(objs, true)[0];
    if (hit) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.building) o = o.parent;
      if (o) return o.userData.building as Building;
    }
    const g = this.groundAt(sx, sy);
    return g ? this.game.buildingAt(g.x, g.z) : null;
  }

  // ---------- события ----------
  private down(e: MouseEvent) {
    sfx.init();
    if (e.button === 0) {
      this.lmb = { x: e.clientX, y: e.clientY };
    } else if (e.button === 2) {
      const g = this.groundAt(e.clientX, e.clientY);
      this.rmb = { x: e.clientX, y: e.clientY, gx: g?.x ?? 0, gz: g?.z ?? 0 };
    } else if (e.button === 1) {
      e.preventDefault();
      this.mmb = { x: e.clientX, y: e.clientY, tx: this.cam.tx, tz: this.cam.tz };
    }
  }

  private move(e: MouseEvent) {
    this.mouse.x = e.clientX; this.mouse.y = e.clientY;
    if (this.mmb) {
      const k = this.cam.dist * 0.0021;
      this.cam.tx = Math.max(-HALF, Math.min(HALF, this.mmb.tx - (e.clientX - this.mmb.x) * k));
      this.cam.tz = Math.max(-HALF + 10, Math.min(HALF + 20, this.mmb.tz - (e.clientY - this.mmb.y) * k * 1.3));
      return;
    }
    if (this.lmb && this.mode === 'normal') {
      const dx = e.clientX - this.lmb.x, dy = e.clientY - this.lmb.y;
      if (Math.hypot(dx, dy) > 5) {
        const s = this.boxEl.style;
        s.display = 'block';
        s.left = Math.min(e.clientX, this.lmb.x) + 'px'; s.top = Math.min(e.clientY, this.lmb.y) + 'px';
        s.width = Math.abs(dx) + 'px'; s.height = Math.abs(dy) + 'px';
      }
    }
    // прокрутка у края экрана
    const m = 6, W = window.innerWidth, H = window.innerHeight;
    if (this.mouse.inside && !this.lmb && !this.rmb) {
      this.cam.edge.x = e.clientX < m ? -1 : e.clientX > W - m ? 1 : 0;
      this.cam.edge.y = e.clientY < m ? -1 : e.clientY > H - m ? 1 : 0;
    }
  }

  private up(e: MouseEvent) {
    if (e.button === 1) { this.mmb = null; return; }
    if (e.button === 0 && this.lmb) {
      const start = this.lmb;
      this.lmb = null;
      const boxed = this.boxEl.style.display === 'block';
      this.boxEl.style.display = 'none';
      if (e.target !== this.canvas && !boxed) return;
      if (this.mode === 'place') { this.tryPlace(e.shiftKey); return; }
      if (this.mode === 'amove') {
        this.attackMoveAt(e.clientX, e.clientY);
        if (!e.shiftKey) this.mode = 'normal';
        return;
      }
      if (boxed) this.boxSelect(start.x, start.y, e.clientX, e.clientY, e.shiftKey);
      else this.clickSelect(e.clientX, e.clientY, e.shiftKey);
      return;
    }
    if (e.button === 2 && this.rmb) {
      const r = this.rmb;
      this.rmb = null;
      if (this.mode !== 'normal') { this.cancelMode(); return; }
      if (e.target !== this.canvas) return;
      const drag = Math.hypot(e.clientX - r.x, e.clientY - r.y);
      if (drag > 14 && this.sel.units.length) {
        const g = this.groundAt(e.clientX, e.clientY);
        if (g) { this.issueMove(r.gx, r.gz, false, { x: g.x - r.gx, z: g.z - r.gz }); return; }
      }
      this.contextCommand(r.x, r.y);
    }
  }

  private key(e: KeyboardEvent, down: boolean) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const code = e.code;
    if (['KeyW', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (down) this.cam.keys.add(code); else this.cam.keys.delete(code);
      e.preventDefault();
      return;
    }
    if (code === 'KeyA') {
      // A: камера влево (как часть WASD) и, если выделены войска, — режим «атака в движении»
      if (down) {
        this.cam.keys.add('KeyA_pan');
        const army = this.own().some((u) => u.st.military || u.kind === 'cannon');
        if (army && !e.repeat) this.startAttackMove();
      } else this.cam.keys.delete('KeyA_pan');
      return;
    }
    if (!down) return;
    sfx.init();
    if (code === 'Digit1') this.formation('line');
    else if (code === 'Digit2') this.formation('square');
    else if (code === 'Digit3') this.formation('loose');
    else if (code === 'KeyH') this.stop();
    else if (code === 'Escape') { if (this.mode !== 'normal') this.cancelMode(); else this.setSel([], null); }
    else if (code === 'Space') { this.centerOnSelection(); e.preventDefault(); }
    else if (code === 'KeyP') { this.paused = !this.paused; this.onPause(this.paused); }
    else if (code === 'KeyM') sfx.setMuted(!sfx.muted);
  }

  cancelMode() {
    this.mode = 'normal';
    this.placeKind = null;
    this.markers.setGhost(null);
    document.body.classList.remove('amove');
  }

  startPlace(kind: BuildingKind) {
    this.mode = 'place';
    this.placeKind = kind;
    this.markers.setGhost(kind);
    document.body.classList.remove('amove');
  }
  startAttackMove() {
    this.mode = 'amove';
    this.markers.setGhost(null);
    document.body.classList.add('amove');
  }

  private tryPlace(keep: boolean) {
    const kind = this.placeKind!;
    const g = this.ground;
    if (!g.ok) return;
    const builders = this.sel.units.filter((u) => u.kind === 'villager' && u.team === 0);
    if (!this.game.canPlace(kind, g.x, g.z)) { sfx.error(); this.game.onMessage('Здесь строить нельзя', 'warn'); return; }
    if (!this.game.canAfford(0, BUILDINGS[kind].cost)) { sfx.error(); this.game.onMessage('Не хватает ресурсов', 'warn'); this.cancelMode(); return; }
    const b = this.game.placeBuilding(kind, 0, g.x, g.z, builders);
    if (b) { sfx.chop(g.x, g.z); sfx.ack(); }
    if (!keep) this.cancelMode();
  }

  setSel(units: Unit[], b: Building | null) {
    this.sel.units = units;
    this.sel.building = b;
    if (this.mode === 'amove' && !units.length) this.cancelMode();
    this.onSelectionChange();
  }

  private clickSelect(sx: number, sy: number, shift: boolean) {
    const u = this.unitAt(sx, sy);
    const now = performance.now();
    const dbl = now - this.lastClick.t < 350 && Math.hypot(sx - this.lastClick.x, sy - this.lastClick.y) < 10;
    this.lastClick = { t: now, x: sx, y: sy };
    if (u) {
      if (dbl && u.team === 0) {
        // все юниты этого типа на экране
        const W = window.innerWidth, H = window.innerHeight;
        const same = this.game.units.filter((o) => {
          if (o.dead || o.team !== 0 || o.kind !== u.kind) return false;
          const p = this.toScreen(o.x, o.y + 1, o.z);
          return p.vis && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H - 160;
        });
        this.setSel(same, null);
      } else if (shift && u.team === 0 && this.sel.units.every((o) => o.team === 0)) {
        const has = this.sel.units.includes(u);
        this.setSel(has ? this.sel.units.filter((o) => o !== u) : [...this.sel.units, u], null);
      } else this.setSel([u], null);
      sfx.click();
      return;
    }
    const b = this.buildingAt(sx, sy);
    if (b) { this.setSel([], b); sfx.click(); return; }
    if (!shift) this.setSel([], null);
  }

  private boxSelect(x0: number, y0: number, x1: number, y1: number, shift: boolean) {
    const l = Math.min(x0, x1), r = Math.max(x0, x1), t = Math.min(y0, y1), b = Math.max(y0, y1);
    const inBox = (u: Unit) => {
      const p = this.toScreen(u.x, u.y + 1, u.z);
      return p.vis && p.x >= l && p.x <= r && p.y >= t && p.y <= b;
    };
    let units = this.game.units.filter((u) => !u.dead && u.team === 0 && inBox(u));
    // если в рамке есть войска — селян не берём
    if (units.some((u) => u.kind !== 'villager') && units.some((u) => u.kind === 'villager')) units = units.filter((u) => u.kind !== 'villager');
    if (shift) units = [...new Set([...this.sel.units.filter((u) => u.team === 0), ...units])];
    if (units.length) { this.setSel(units, null); sfx.click(); }
    else if (!shift) this.setSel([], null);
  }

  private own(): Unit[] { return this.sel.units.filter((u) => !u.dead && u.team === 0); }

  issueMove(x: number, z: number, attack: boolean, facing?: { x: number; z: number }) {
    const units = this.own();
    if (!units.length) return;
    this.game.commandMove(units, x, z, attack, facing);
    const pts = units.filter((u) => u.hasSlot).map((u) => ({ x: u.slotX, z: u.slotZ }));
    let fx = 0, fz = 0;
    if (facing) { fx = facing.x; fz = facing.z; }
    else { let cx = 0, cz = 0; for (const u of units) { cx += u.x; cz += u.z; } fx = x - cx / units.length; fz = z - cz / units.length; }
    const l = Math.hypot(fx, fz) || 1;
    const p = fixTarget(x, z);
    this.markers.addOrder(pts, p.x, p.z, fx / l, fz / l, attack);
    sfx.ack();
  }

  private attackMoveAt(sx: number, sy: number) {
    const enemy = this.unitAt(sx, sy, (u) => u.team !== 0);
    if (enemy) { this.game.commandAttack(this.own(), enemy); this.markers.addOrder([], enemy.x, enemy.z, 0, 1, true); return; }
    const g = this.groundAt(sx, sy);
    if (g) this.issueMove(g.x, g.z, true);
  }

  private contextCommand(sx: number, sy: number) {
    const b0 = this.sel.building;
    const units = this.own();
    const g = this.groundAt(sx, sy);
    if (!units.length) {
      if (b0 && b0.team === 0 && b0.st.trains.length && g) {
        b0.rallyX = g.x; b0.rallyZ = g.z;
        sfx.ack();
        this.markers.addOrder([{ x: g.x, z: g.z }], g.x, g.z, 0, 1, false);
      }
      return;
    }
    const enemy = this.unitAt(sx, sy, (u) => u.team !== 0);
    if (enemy) {
      this.game.commandAttack(units, enemy);
      this.markers.addOrder([{ x: enemy.x, z: enemy.z }], enemy.x, enemy.z, 0, 1, true);
      return;
    }
    const b = this.buildingAt(sx, sy);
    if (b && b.team !== 0) {
      this.game.commandAttack(units, b);
      this.markers.addOrder([{ x: b.x, z: b.z }], b.x, b.z, 0, 1, true);
      return;
    }
    const vills = units.filter((u) => u.kind === 'villager');
    const others = units.filter((u) => u.kind !== 'villager');
    if (b && b.team === 0 && !b.complete && vills.length) {
      this.game.commandBuild(vills, b);
      sfx.ack();
      if (others.length) this.issueMoveFor(others, b.x, b.z + b.st.radius + 4);
      return;
    }
    if (g && vills.length) {
      const mine = this.game.mineAt(g.x, g.z);
      const field = this.game.fieldAt(g.x, g.z, 0);
      const tree = this.game.forest.nearest(g.x, g.z, 2.2);
      if (b && b.team === 0 && b.field && !mine) {
        this.game.commandGather(vills, b.field, 'field');
      } else if (mine) this.game.commandGather(vills, mine, 'mine');
      else if (tree) this.game.commandGather(vills, tree, 'tree');
      else if (field) this.game.commandGather(vills, field, 'field');
      else { this.issueMove(g.x, g.z, false); return; }
      sfx.ack();
      this.markers.addOrder([{ x: g.x, z: g.z }], g.x, g.z, 0, 1, false);
      if (others.length) this.issueMoveFor(others, g.x, g.z);
      return;
    }
    if (g) this.issueMove(g.x, g.z, false);
  }

  private issueMoveFor(units: Unit[], x: number, z: number) {
    this.game.commandMove(units, x, z, false);
  }

  formation(f: Formation) {
    const units = this.own();
    if (units.filter((u) => u.kind !== 'villager').length < 2) return;
    this.game.setFormation(units, f);
    const pts = units.filter((u) => u.hasSlot).map((u) => ({ x: u.slotX, z: u.slotZ }));
    if (pts.length) {
      let cx = 0, cz = 0;
      for (const p of pts) { cx += p.x; cz += p.z; }
      this.markers.addOrder(pts, cx / pts.length, cz / pts.length, Math.sin(units[0].faceRot ?? 0), Math.cos(units[0].faceRot ?? 0), false);
    }
    sfx.ack();
    void formationSlots;
  }

  stop() { this.game.commandStop(this.own()); sfx.ack(); }

  centerOnSelection() {
    const u = this.sel.units.find((x) => !x.dead);
    if (u) { this.cam.tx = u.x; this.cam.tz = u.z + 8; return; }
    if (this.sel.building) { this.cam.tx = this.sel.building.x; this.cam.tz = this.sel.building.z + 8; return; }
    const th = this.game.buildings.find((b) => b.team === 0 && b.kind === 'townhall' && !b.dead);
    if (th) { this.cam.tx = th.x; this.cam.tz = th.z + 10; }
  }

  /** Обновление каждый кадр: призрак здания, наведение, курсор. */
  update() {
    // очистка выделения от павших/захваченных
    const alive = this.sel.units.filter((u) => !u.dead && (u.team === 0 || this.sel.units.length === 1));
    if (alive.length !== this.sel.units.length) { this.sel.units = alive; this.onSelectionChange(); }
    if (this.sel.building && this.sel.building.dead) { this.sel.building = null; this.onSelectionChange(); }
    const g = this.mouse.inside ? this.groundAt(this.mouse.x, this.mouse.y) : null;
    this.ground.ok = !!g;
    if (g) { this.ground.x = g.x; this.ground.z = g.z; }
    if (this.mode === 'place' && this.placeKind && g) {
      this.markers.moveGhost(g.x, g.z, this.game.canPlace(this.placeKind, g.x, g.z) && this.game.canAfford(0, BUILDINGS[this.placeKind].cost));
    }
    // курсор
    let cur = '';
    if (this.mode === 'amove') cur = 'c-attack';
    else if (this.mode === 'place') cur = 'c-build';
    else if (this.mouse.inside && !this.lmb) {
      const ownSel = this.own().length > 0;
      const h = this.unitAt(this.mouse.x, this.mouse.y);
      this.hover = h;
      if (h && h.team !== 0 && ownSel) cur = 'c-attack';
      else if (h) cur = 'c-select';
      else if (ownSel && g) {
        const vills = this.own().some((u) => u.kind === 'villager');
        if (vills && (this.game.mineAt(g.x, g.z) || this.game.forest.nearest(g.x, g.z, 2.2) || this.game.fieldAt(g.x, g.z, 0))) cur = 'c-gather';
        else {
          const b = this.game.buildingAt(g.x, g.z);
          if (b && b.team !== 0) cur = 'c-attack';
          else if (b) cur = 'c-select';
        }
      }
    }
    if (document.body.dataset.cur !== cur) document.body.dataset.cur = cur;
  }
}
export { terrainY };
