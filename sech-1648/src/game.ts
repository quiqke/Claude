import * as THREE from 'three';
import { UNITS, BUILDINGS, CARRY, GATHER_RATE, TOWER, MAX_POP, type UnitKind, type BuildingKind, type Team, type ResKind, type Res } from './config';
import { Unit, Building, Squad, type Formation, type Target } from './entities';
import { formationSlots } from './formation';
import { Forest, Wheat, type Mine, type Field, type Tree } from './world';
import { Effects } from './effects';
import { sfx } from './audio';
import {
  BOUND, RIVER_HW, BRIDGES, riverZ, route, fixTarget, groundY, terrainY, onBridge, inWater, slopeAt, side, bestBridge, type Bridge,
} from './map';

const CELL = 8, GN = 34, GOFF = 136;

export interface Collider { x: number; z: number; r: number }

export class Game {
  units: Unit[] = [];
  buildings: Building[] = [];
  squads: Squad[] = [];
  res: Res[] = [
    { food: 600, wood: 500, gold: 300, iron: 250 },
    { food: 800, wood: 800, gold: 500, iron: 400 },
  ];
  time = 0;
  colliders: Collider[] = [];
  grid: Unit[][] = Array.from({ length: GN * GN }, () => []);
  stats = { kills: [0, 0], lost: [0, 0], trained: [0, 0] };
  over: null | 'win' | 'lose' = null;
  onMessage: (text: string, kind?: 'info' | 'warn' | 'good') => void = () => {};
  onUnitTrained: (u: Unit) => void = () => {};
  popCapOverride: [number, number] = [0, 200];
  private captureT = 0;
  private checkT = 0;
  private attackedMsgT = -99;

  constructor(public scene: THREE.Scene, public forest: Forest, public mines: Mine[], public wheat: Wheat, public fx: Effects) {
    for (const m of mines) this.colliders.push({ x: m.x, z: m.z, r: 2.4 });
  }

  // ======================= СОЗДАНИЕ =======================
  spawnUnit(kind: UnitKind, team: Team, x: number, z: number, rot = 0): Unit {
    const u = new Unit(kind, team, x, z);
    u.rot = rot;
    this.units.push(u);
    return u;
  }

  addBuilding(kind: BuildingKind, team: Team, x: number, z: number, built: boolean): Building {
    const b = new Building(kind, team, x, z, built);
    this.buildings.push(b);
    this.scene.add(b.group);
    this.forest.clear(x, z, b.st.radius + 0.5);
    if (built) this.onComplete(b, true);
    return b;
  }

  private onComplete(b: Building, silent = false) {
    b.complete = true;
    b.hp = Math.max(b.hp, b.st.hp * (silent ? 1 : b.hp / b.st.hp));
    b.applyProgress();
    if (b.kind === 'mill' && !b.field) {
      b.field = this.wheat.addField(b.x, b.z, b.team, 4.4, 10, (x, z) => this.freeForField(x, z, b));
    }
    if (!silent && b.team === 0) {
      sfx.bell();
      this.onMessage(`${b.st.names[0]}: строительство завершено`, 'good');
    }
  }

  private freeForField(x: number, z: number, self: Building): boolean {
    for (const b of this.buildings) if (b !== self && !b.dead && Math.hypot(b.x - x, b.z - z) < b.st.radius + 0.6) return false;
    for (const c of this.colliders) if (Math.hypot(c.x - x, c.z - z) < c.r + 0.5) return false;
    if (Math.hypot(self.x - x, self.z - z) < self.st.radius + 0.4) return false;
    return Math.abs(x) < BOUND && Math.abs(z) < BOUND;
  }

  // ======================= ЗАПРОСЫ =======================
  popUsed(team: Team): number {
    let n = 0;
    for (const u of this.units) if (!u.dead && u.team === team) n += u.st.pop;
    for (const b of this.buildings) if (!b.dead && b.team === team) for (const q of b.queue) n += UNITS[q.kind].pop;
    return n;
  }
  popCap(team: Team): number {
    if (this.popCapOverride[team]) return this.popCapOverride[team];
    let n = 0;
    for (const b of this.buildings) if (!b.dead && b.team === team && b.complete) n += b.st.popCap;
    return Math.min(MAX_POP, n);
  }
  canAfford(team: Team, cost: Partial<Res>): boolean {
    const r = this.res[team];
    for (const k of Object.keys(cost) as ResKind[]) if (r[k] < (cost[k] ?? 0)) return false;
    return true;
  }
  pay(team: Team, cost: Partial<Res>) {
    for (const k of Object.keys(cost) as ResKind[]) this.res[team][k] -= cost[k] ?? 0;
  }
  refund(team: Team, cost: Partial<Res>) {
    for (const k of Object.keys(cost) as ResKind[]) this.res[team][k] += cost[k] ?? 0;
  }
  missing(team: Team, cost: Partial<Res>): ResKind | null {
    const r = this.res[team];
    for (const k of Object.keys(cost) as ResKind[]) if (r[k] < (cost[k] ?? 0)) return k;
    return null;
  }

  private cellIdx(x: number, z: number) {
    const i = Math.max(0, Math.min(GN - 1, Math.floor((x + GOFF) / CELL)));
    const j = Math.max(0, Math.min(GN - 1, Math.floor((z + GOFF) / CELL)));
    return j * GN + i;
  }
  private rebuildGrid() {
    for (const c of this.grid) c.length = 0;
    for (const u of this.units) if (!u.dead) this.grid[this.cellIdx(u.x, u.z)].push(u);
  }
  /** Перебор живых юнитов в радиусе. */
  forNear(x: number, z: number, r: number, fn: (u: Unit, d2: number) => void) {
    const i0 = Math.max(0, Math.floor((x - r + GOFF) / CELL)), i1 = Math.min(GN - 1, Math.floor((x + r + GOFF) / CELL));
    const j0 = Math.max(0, Math.floor((z - r + GOFF) / CELL)), j1 = Math.min(GN - 1, Math.floor((z + r + GOFF) / CELL));
    const r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      for (const u of this.grid[j * GN + i]) {
        const d2 = (u.x - x) ** 2 + (u.z - z) ** 2;
        if (d2 <= r2) fn(u, d2);
      }
    }
  }
  nearestEnemy(u: Unit, r: number, preferMilitary = true): Unit | null {
    let best: Unit | null = null, bd = Infinity;
    this.forNear(u.x, u.z, r, (o, d2) => {
      if (o.team === u.team || o.dead) return;
      const pen = preferMilitary && !o.st.military && o.kind !== 'cannon' ? 60 : 0;
      if (d2 + pen < bd) { bd = d2 + pen; best = o; }
    });
    return best;
  }
  nearestEnemyBuilding(x: number, z: number, team: Team, r: number): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.dead || b.team === team) continue;
      const d = Math.hypot(b.x - x, b.z - z) - b.st.radius;
      if (d < r && d < bd) { bd = d; best = b; }
    }
    return best;
  }
  nearestDrop(team: Team, x: number, z: number, res: ResKind): Building | null {
    let best: Building | null = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.dead || b.team !== team || !b.complete || !b.st.dropoff.includes(res)) continue;
      const d = Math.hypot(b.x - x, b.z - z);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  buildingAt(x: number, z: number): Building | null {
    for (const b of this.buildings) if (!b.dead && Math.hypot(b.x - x, b.z - z) < b.st.radius) return b;
    return null;
  }
  mineAt(x: number, z: number): Mine | null {
    for (const m of this.mines) if (Math.hypot(m.x - x, m.z - z) < m.radius + 1.5 && m.amount > 0) return m;
    return null;
  }
  fieldAt(x: number, z: number, team: Team): Field | null {
    for (const b of this.buildings) {
      if (b.dead || !b.field || b.team !== team || !b.complete) continue;
      const f = b.field;
      if (Math.abs(x - f.x) < f.outer && Math.abs(z - f.z) < f.outer) return f;
    }
    return null;
  }
  fieldAlive(f: Field): boolean {
    return this.buildings.some((b) => b.field === f && !b.dead);
  }

  canPlace(kind: BuildingKind, x: number, z: number): boolean {
    const r = BUILDINGS[kind].radius;
    if (Math.abs(x) > BOUND - r || Math.abs(z) > BOUND - r) return false;
    for (const dx of [-r, 0, r]) if (Math.abs(z - riverZ(x + dx)) < RIVER_HW + r + 2) return false;
    for (const b of this.buildings) if (!b.dead && Math.hypot(b.x - x, b.z - z) < r + b.st.radius + 0.8) return false;
    for (const m of this.mines) if (Math.hypot(m.x - x, m.z - z) < r + 5) return false;
    for (const c of this.colliders) if (Math.hypot(c.x - x, c.z - z) < r + c.r + 0.3) return false;
    for (const br of BRIDGES) if (Math.abs(x - br.x) < r + 6 && Math.abs(z - br.z) < br.halfL + r + 6) return false;
    if (this.forest.anyIn(x, z, r * 0.95)) return false;
    let lo = Infinity, hi = -Infinity;
    for (const [dx, dz] of [[0, 0], [r, r], [-r, r], [r, -r], [-r, -r]]) { const h = terrainY(x + dx, z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 2.8 || slopeAt(x, z) > 1.0) return false;
    for (const u of this.units) if (!u.dead && Math.hypot(u.x - x, u.z - z) < r * 0.7) return false;
    return true;
  }

  // ======================= ПРИКАЗЫ =======================
  private clearOrders(u: Unit) {
    u.target = null; u.engaged = false; u.buildB = null; u.volleyAt = -1;
    u.path = []; u.pi = 0; u.hasSlot = false; u.faceRot = null; u.speedCap = Infinity;
  }
  private setPath(u: Unit, x: number, z: number, bridge?: Bridge | null) {
    u.path = route(u.x, u.z, x, z, bridge);
    u.pi = 0;
  }
  /** Враг досягаем для автоатаки: на своём берегу, либо стрелок бьёт через реку. */
  private reachable(u: Unit, e: Unit | Building): boolean {
    if (u.st.ranged) return true;
    return side(u.x, u.z) === side(e.x, e.z) || !!onBridge(u.x, u.z, 2) || !!onBridge(e.x, e.z, 2);
  }
  private leaveSquad(u: Unit) {
    if (u.squad) {
      const s = u.squad;
      s.members = s.members.filter((m) => m !== u);
      u.squad = null;
    }
  }

  /** Движение строем (или атака в движении). */
  commandMove(sel: Unit[], x: number, z: number, attackMove = false, facing?: { x: number; z: number }, formation?: Formation) {
    sel = sel.filter((u) => !u.dead);
    if (!sel.length) return;
    const p = fixTarget(x, z);
    if (sel.length === 1) {
      const u = sel[0];
      this.clearOrders(u);
      u.order = attackMove ? 'amove' : 'move';
      if (u.kind === 'villager') { u.node = null; u.returning = false; }
      u.slotX = p.x; u.slotZ = p.z; u.hasSlot = true;
      u.guardX = p.x; u.guardZ = p.z;
      if (facing) u.faceRot = Math.atan2(facing.x, facing.z);
      this.setPath(u, p.x, p.z);
      return;
    }
    // формируем отряд
    let form: Formation = formation ?? 'line';
    if (!formation) {
      const cnt: Record<Formation, number> = { line: 0, square: 0, loose: 0 };
      for (const u of sel) if (u.squad) cnt[u.squad.formation]++;
      if (cnt.square > cnt.line && cnt.square >= cnt.loose) form = 'square';
      else if (cnt.loose > cnt.line) form = 'loose';
    }
    const sq = new Squad(sel[0].team);
    sq.formation = form;
    for (const u of sel) { this.leaveSquad(u); u.squad = sq; sq.members.push(u); }
    this.squads.push(sq);
    let cx = 0, cz = 0;
    for (const u of sel) { cx += u.x; cz += u.z; }
    cx /= sel.length; cz /= sel.length;
    const bridge = bestBridge(cx, cz, p.x, p.z);
    let fx = p.x - cx, fz = p.z - cz;
    if (facing) { fx = facing.x; fz = facing.z; }
    if (Math.hypot(fx, fz) < 2) {
      let sx = 0, sz = 0;
      for (const u of sel) { sx += Math.sin(u.rot); sz += Math.cos(u.rot); }
      fx = sx; fz = sz;
      if (Math.hypot(fx, fz) < 0.01) { fx = 0; fz = sel[0].team === 0 ? -1 : 1; }
    }
    // на чужом берегу — смотреть в сторону, куда идём через мост
    const slots = formationSlots(sel, p.x, p.z, fx, fz, form);
    let maxT = 0;
    const lens: number[] = [];
    for (const s of slots) {
      const t = fixTarget(s.x, s.z);
      s.x = t.x; s.z = t.z;
      const u = s.u;
      this.clearOrders(u);
      if (u.kind === 'villager') { u.node = null; u.returning = false; }
      u.order = attackMove ? 'amove' : 'move';
      u.slotX = s.x; u.slotZ = s.z; u.hasSlot = true; u.faceRot = s.rot;
      u.guardX = s.x; u.guardZ = s.z;
      this.setPath(u, s.x, s.z, bridge);
      let L = 0, px = u.x, pz = u.z;
      for (const w of u.path) { L += Math.hypot(w.x - px, w.z - pz); px = w.x; pz = w.z; }
      lens.push(L);
      maxT = Math.max(maxT, L / u.st.speed);
    }
    if (form !== 'loose') {
      slots.forEach((s, i) => { s.u.speedCap = Math.max(1.6, Math.min(s.u.st.speed, lens[i] / Math.max(0.1, maxT) * 1.05 + 0.4)); });
    }
    if (attackMove && sel[0].team === 0) sfx.drum();
  }

  commandAttack(sel: Unit[], t: Target) {
    let any = false;
    for (const u of sel) {
      if (u.dead || (!u.st.melee && !u.st.ranged)) continue;
      if (t instanceof Unit && t.team === u.team) continue;
      this.clearOrders(u);
      u.order = 'attack';
      u.target = t;
      u.node = null;
      u.returning = false;
      u.repathT = 0;
      any = true;
    }
    if (any && sel.length > 1 && sel[0].team === 0) sfx.drum();
  }

  commandStop(sel: Unit[]) {
    for (const u of sel) {
      if (u.dead) continue;
      this.clearOrders(u);
      u.order = 'idle';
      u.guardX = u.x; u.guardZ = u.z;
      u.node = null; u.returning = false;
    }
  }

  setFormation(sel: Unit[], form: Formation) {
    const mil = sel.filter((u) => !u.dead && u.kind !== 'villager');
    if (mil.length < 2) return;
    let cx = 0, cz = 0, sx = 0, sz = 0;
    for (const u of mil) { cx += u.x; cz += u.z; sx += Math.sin(u.faceRot ?? u.rot); sz += Math.cos(u.faceRot ?? u.rot); }
    cx /= mil.length; cz /= mil.length;
    if (Math.hypot(sx, sz) < 0.01) sz = -1;
    // строимся на месте (центр текущего строя)
    this.commandMove(mil, cx, cz, false, { x: sx, z: sz }, form);
  }

  commandGather(sel: Unit[], node: Tree | Mine | Field, kind: 'tree' | 'mine' | 'field') {
    const res: ResKind = kind === 'tree' ? 'wood' : kind === 'field' ? 'food' : (node as Mine).type === 'gold' ? 'gold' : 'iron';
    let i = 0;
    for (const u of sel) {
      if (u.dead || u.kind !== 'villager') continue;
      this.clearOrders(u);
      this.leaveSquad(u);
      u.order = 'gather';
      if (u.res !== res) u.carry = 0;
      u.res = res;
      u.node = kind === 'tree' && i > 0 ? (this.forest.nearest((node as Tree).x + (Math.random() - 0.5) * 6, (node as Tree).z + (Math.random() - 0.5) * 6, 8) ?? node) : node;
      u.nodeKind = kind;
      u.returning = u.carry >= CARRY;
      this.pickSpot(u);
      this.setPath(u, u.spotX, u.spotZ);
      i++;
    }
  }

  commandBuild(sel: Unit[], b: Building) {
    for (const u of sel) {
      if (u.dead || u.kind !== 'villager') continue;
      this.clearOrders(u);
      this.leaveSquad(u);
      u.order = 'build';
      u.buildB = b;
      u.node = null; u.returning = false;
      const a = Math.atan2(u.x - b.x, u.z - b.z);
      this.setPath(u, b.x + Math.sin(a) * (b.st.radius + 0.6), b.z + Math.cos(a) * (b.st.radius + 0.6));
    }
  }

  /** Заказать постройку: оплата, закладка, отправка селян. */
  placeBuilding(kind: BuildingKind, team: Team, x: number, z: number, builders: Unit[]): Building | null {
    const st = BUILDINGS[kind];
    if (!this.canPlace(kind, x, z)) return null;
    if (!this.canAfford(team, st.cost)) return null;
    this.pay(team, st.cost);
    const b = this.addBuilding(kind, team, x, z, false);
    this.commandBuild(builders, b);
    return b;
  }

  train(b: Building, kind: UnitKind, count = 1): number {
    if (!b.complete || b.dead) return 0;
    const st = UNITS[kind];
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (b.queue.length >= 15) break;
      if (!this.canAfford(b.team, st.cost)) { if (b.team === 0 && n === 0) { this.onMessage(`Не хватает ресурса: ${resName(this.missing(b.team, st.cost)!)}`, 'warn'); sfx.error(); } break; }
      if (this.popUsed(b.team) + st.pop > this.popCap(b.team)) { if (b.team === 0 && n === 0) { this.onMessage('Достигнут лимит населения — стройте хаты', 'warn'); sfx.error(); } break; }
      this.pay(b.team, st.cost);
      b.queue.push({ kind, t: 0 });
      n++;
    }
    return n;
  }

  cancelTrain(b: Building, idx: number) {
    const q = b.queue[idx];
    if (!q) return;
    b.queue.splice(idx, 1);
    this.refund(b.team, UNITS[q.kind].cost);
  }

  // ======================= СИМУЛЯЦИЯ =======================
  update(dt: number) {
    this.time += dt;
    this.rebuildGrid();
    for (const u of this.units) { u.inRange = false; }
    for (const u of this.units) if (!u.dead) this.think(u, dt);
    for (const s of this.squads) this.updateSquad(s, dt);
    this.separate(dt);
    for (const u of this.units) this.integrate(u, dt);
    for (const b of this.buildings) this.updateBuilding(b, dt);
    this.captureT -= dt;
    if (this.captureT <= 0) { this.captureT = 0.4; this.checkCaptures(); }
    // уборка
    if (Math.random() < 0.05) {
      this.units = this.units.filter((u) => !u.removed);
      this.squads = this.squads.filter((s) => { s.members = s.members.filter((m) => !m.dead && m.squad === s); return s.members.length > 0; });
      this.buildings = this.buildings.filter((b) => !(b.dead && b.deathT > 6));
    }
    this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 1; this.checkVictory(); }
  }

  private think(u: Unit, dt: number) {
    u.cd -= dt; u.reload -= dt;
    u.atk = Math.max(0, u.atk - dt * 2.5);
    u.fire = Math.max(0, u.fire - dt * 1.6);
    u.hitFlash = Math.max(0, u.hitFlash - dt * 5);
    u.vx = 0; u.vz = 0;
    u.retargetT -= dt;
    u.repathT -= dt;

    // проверка цели
    if (u.target) {
      const t = u.target;
      if ((t instanceof Unit && (t.dead || t.team === u.team)) || (t instanceof Building && (t.dead || t.team === u.team))) {
        u.target = null;
        if (u.order === 'attack') { u.order = 'idle'; u.guardX = u.x; u.guardZ = u.z; u.retargetT = 0; }
        else if (u.engaged) { u.engaged = false; u.retargetT = 0; if (u.order === 'amove' && u.hasSlot) this.setPath(u, u.slotX, u.slotZ); }
      }
    }

    const fighter = !!(u.st.melee || u.st.ranged) && u.kind !== 'villager';

    switch (u.order) {
      case 'move':
        this.follow(u, dt);
        if (!u.path.length) this.arrive(u);
        return;
      case 'attack':
        if (u.target) this.fight(u, dt);
        return;
      case 'amove':
        if (u.target) { this.fight(u, dt); return; }
        if (u.retargetT <= 0) {
          u.retargetT = 0.35 + Math.random() * 0.2;
          const e = this.nearestEnemy(u, u.st.aggro + 2) ?? this.nearestEnemyBuilding(u.x, u.z, u.team, u.st.aggro * 0.7);
          if (e && this.reachable(u, e)) { u.target = e; u.engaged = true; this.fight(u, dt); return; }
        }
        this.follow(u, dt);
        if (!u.path.length) this.arrive(u);
        return;
      case 'gather':
        this.gather(u, dt);
        return;
      case 'build':
        this.build(u, dt);
        return;
      case 'idle':
        if (u.target) {
          // ведём бой, но не отходим далеко от поста
          const leash = u.st.ranged ? u.st.aggro + 6 : u.st.aggro + 10;
          if (Math.hypot(u.x - u.guardX, u.z - u.guardZ) > leash && u.kind !== 'cannon') {
            u.target = null; u.engaged = false;
            this.setPath(u, u.guardX, u.guardZ);
          } else { this.fight(u, dt); return; }
        }
        if (fighter && u.retargetT <= 0) {
          u.retargetT = 0.4 + Math.random() * 0.3;
          const e = this.nearestEnemy(u, u.st.aggro);
          if (e && this.reachable(u, e)) { u.target = e; u.engaged = true; this.fight(u, dt); return; }
          if (u.lastAttacker && !u.lastAttacker.dead && this.time - u.lastHit < 3 && u.kind !== 'cannon') { u.target = u.lastAttacker; u.engaged = true; }
        }
        if (u.path.length) {
          this.follow(u, dt);
          if (!u.path.length) this.arrive(u);
        } else if (u.faceRot !== null) {
          u.rot = lerpAngle(u.rot, u.faceRot, Math.min(1, dt * 5));
        }
        return;
    }
  }

  private arrive(u: Unit) {
    if (u.order === 'move' || u.order === 'amove') {
      u.order = 'idle';
      u.retargetT = 0;
    }
    u.speedCap = Infinity;
  }

  /** Движение по пути. */
  private follow(u: Unit, dt: number) {
    if (u.pi >= u.path.length) { u.path = []; return; }
    const p = u.path[u.pi];
    const last = u.pi === u.path.length - 1;
    const dx = p.x - u.x, dz = p.z - u.z;
    const d = Math.hypot(dx, dz);
    if (d < (last ? 0.3 : 1.4)) {
      u.pi++;
      if (u.pi >= u.path.length) { u.path = []; u.x += dx * 0.5; u.z += dz * 0.5; }
      return;
    }
    let sp = Math.min(u.st.speed, u.speedCap);
    if (last) sp = Math.min(sp, d * 2.5 + 0.6);
    u.vx = (dx / d) * sp; u.vz = (dz / d) * sp;
    // застревание
    u.stuckT += dt;
    if (u.stuckT > 1.2) {
      const moved = Math.hypot(u.x - u.lastX, u.z - u.lastZ);
      if (moved < 0.5) {
        if (last && d < 4.5) { u.path = []; return; }
        const s = (u.id % 2 ? 1 : -1) * 3.5;
        u.path.splice(u.pi, 0, { x: u.x - (dz / d) * s + (dx / d) * 1.5, z: u.z + (dx / d) * s + (dz / d) * 1.5 });
      }
      u.stuckT = 0; u.lastX = u.x; u.lastZ = u.z;
    }
  }

  private moveTo(u: Unit, x: number, z: number, dt: number) {
    if (u.repathT <= 0 || !u.path.length) {
      u.repathT = 0.8 + Math.random() * 0.4;
      this.setPath(u, x, z);
    } else {
      // обновить последнюю точку (цель движется)
      u.path[u.path.length - 1] = { x, z };
    }
    this.follow(u, dt);
  }

  private face(u: Unit, x: number, z: number, dt: number) {
    const a = Math.atan2(x - u.x, z - u.z);
    u.rot = lerpAngle(u.rot, a, Math.min(1, dt * 8));
  }

  private targetPos(t: Target): [number, number, number] {
    return [t.x, t.z, t instanceof Unit ? t.radius : t.st.radius];
  }

  private fight(u: Unit, dt: number) {
    const t = u.target!;
    const [tx, tz, tr] = this.targetPos(t);
    const d = Math.hypot(tx - u.x, tz - u.z) - tr - u.radius;
    const st = u.st;
    // мушкетёр в ближнем бою без заряда — бьёт прикладом
    const useMelee = !st.ranged || (st.melee && d < 1.0 && u.reload > 0.5 && t instanceof Unit);
    if (!useMelee && st.ranged) {
      const R = st.ranged.range, mn = st.ranged.minRange ?? 0;
      if (d <= R && d >= mn) {
        u.path = [];
        this.face(u, tx, tz, dt);
        u.inRange = true;
        if (u.kind === 'cannon') {
          u.barrelElev = Math.min(0.35, d / 160);
          if (u.reload <= 0 && Math.abs(angleDiff(u.rot, Math.atan2(tx - u.x, tz - u.z))) < 0.15) this.fireCannon(u, t);
        } else this.musketLogic(u, t, dt);
        return;
      }
      if (d < mn) {
        // слишком близко для пушки
        u.target = null; u.engaged = false;
        return;
      }
      if (u.order === 'idle' && u.engaged && u.kind === 'cannon') { u.target = null; u.engaged = false; return; }
      u.aimT = 0;
      this.moveTo(u, tx, tz, dt);
      return;
    }
    const m = st.melee!;
    if (d <= m.range) {
      u.path = [];
      this.face(u, tx, tz, dt);
      if (u.cd <= 0) this.meleeHit(u, t);
      return;
    }
    this.moveTo(u, tx, tz, dt);
  }

  private musketLogic(u: Unit, t: Target, dt: number) {
    if (u.reload > 0) { u.aimT = 0; return; }
    u.aimT += dt;
    if (u.volleyAt >= 0) {
      if (this.time >= u.volleyAt) this.fireMusket(u, t);
      return;
    }
    const squadFire = u.squad && u.squad.alive() >= 3 && u.squad.team === u.team;
    if (!squadFire && u.aimT > 0.45 + (u.id % 7) * 0.09) this.fireMusket(u, t);
  }

  private updateSquad(s: Squad, dt: number) {
    let shooters = 0, ready = 0;
    for (const m of s.members) {
      if (m.dead || m.kind !== 'musket' || !m.inRange) continue;
      shooters++;
      if (m.reload <= 0 && m.volleyAt < 0 && m.aimT > 0.3) ready++;
    }
    if (ready > 0) s.waitT += dt; else s.waitT = 0;
    if (ready > 0 && (ready >= shooters * 0.8 || s.waitT > 1.7)) {
      s.waitT = 0;
      for (const m of s.members) {
        if (m.dead || m.kind !== 'musket' || !m.inRange) continue;
        if (m.reload <= 0 && m.volleyAt < 0 && m.aimT > 0.3) m.volleyAt = this.time + Math.random() * 0.3;
      }
    }
  }

  private fireMusket(u: Unit, t: Target) {
    const r = u.st.ranged!;
    u.reload = r.reload * (0.92 + Math.random() * 0.16);
    u.volleyAt = -1; u.aimT = 0; u.fire = 1;
    const fx = Math.sin(u.rot), fz = Math.cos(u.rot);
    const mx = u.x + fx * 1.35 - fz * 0.12, mz = u.z + fz * 1.35 + fx * 0.12;
    this.fx.musket(mx, u.y + 1.48, mz, fx, fz, Math.random() < 0.12);
    sfx.musket(u.x, u.z);
    const [tx, tz, tr] = this.targetPos(t);
    const d = Math.hypot(tx - u.x, tz - u.z) - tr;
    if (t instanceof Building) { this.damage(t, r.vsBuilding, u); return; }
    const p = 0.84 - 0.44 * Math.min(1, d / r.range) - (t.kind === 'cavalry' ? 0.05 : 0);
    if (Math.random() < p) this.damage(t, r.dmg * (0.85 + Math.random() * 0.3), u);
    else this.fx.puff(tx + (Math.random() - 0.5) * 3, groundY(tx, tz), tz + (Math.random() - 0.5) * 3);
  }

  private fireCannon(u: Unit, t: Target) {
    const r = u.st.ranged!;
    u.reload = r.reload * (0.9 + Math.random() * 0.2);
    u.fire = 1;
    const fx = Math.sin(u.rot), fz = Math.cos(u.rot);
    const mx = u.x + fx * 2.0, mz = u.z + fz * 2.0, my = u.y + 1.1;
    this.fx.cannonFire(mx, my, mz, fx, fz);
    sfx.cannon(u.x, u.z);
    const [tx, tz] = this.targetPos(t);
    const d = Math.hypot(tx - u.x, tz - u.z);
    const sc = t instanceof Building ? 1.5 : d * 0.055;
    // упреждение
    let ax = tx, az = tz;
    if (t instanceof Unit && t.moving) { const T = 0.5 + d / 34; ax += t.vx * T * 0.8; az += t.vz * T * 0.8; }
    ax += (Math.random() - 0.5) * sc * 2; az += (Math.random() - 0.5) * sc * 2;
    const team = u.team;
    this.fx.ballistic(mx, my, mz, ax, az, () => this.explode(ax, az, team, r.dmg, r.splash ?? 3, r.vsBuilding, u));
  }

  explode(x: number, z: number, team: Team, dmg: number, splash: number, vsB: number, src: Unit | null) {
    const water = inWater(x, z, 0) && !onBridge(x, z);
    this.fx.impact(x, z, water);
    sfx.impact(x, z);
    if (water) this.fx.splash(x, z);
    this.forNear(x, z, splash + 1, (o, d2) => {
      if (o.dead) return;
      const d = Math.sqrt(d2);
      const k = Math.max(0, 1 - d / (splash + 0.8));
      if (k <= 0) return;
      const own = o.team === team;
      const dm = dmg * k * (own ? 0.35 : 1) * (0.8 + Math.random() * 0.4);
      if (o.hp - Math.max(1, dm - o.st.armor) <= 0 && d < splash * 0.9 && o.kind !== 'cannon') {
        this.fling(o, x, z, k);
      }
      this.damage(o, dm, src);
      if (!o.dead && o.kind !== 'cannon') {
        const ax = (o.x - x) / (d || 1), az = (o.z - z) / (d || 1);
        o.x += ax * 1.4 * k; o.z += az * 1.4 * k;
      }
    });
    for (const b of this.buildings) {
      if (b.dead) continue;
      const d = Math.hypot(b.x - x, b.z - z) - b.st.radius;
      if (d < 1.5) this.damage(b, vsB * (b.team === team ? 0.3 : 1), src);
    }
  }

  private fling(o: Unit, x: number, z: number, k: number) {
    const d = Math.hypot(o.x - x, o.z - z) || 1;
    const sp = 4 + 7 * k + Math.random() * 3;
    o.fly = true;
    o.fvx = ((o.x - x) / d) * sp; o.fvz = ((o.z - z) / d) * sp;
    o.fvy = 6 + 7 * k + Math.random() * 3;
    o.spin = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 8);
    o.spinAxis = Math.atan2(o.fvx, o.fvz);
  }

  private meleeHit(u: Unit, t: Target) {
    const m = u.st.melee!;
    u.cd = m.cd * (0.85 + Math.random() * 0.3);
    u.atk = 1;
    if (t instanceof Building) {
      this.damage(t, m.vsBuilding, u);
      if (Math.random() < 0.3) sfx.chop(u.x, u.z);
      return;
    }
    let dmg = m.dmg * (0.85 + Math.random() * 0.3);
    if (m.bonusVsCav && t.kind === 'cavalry') dmg *= m.bonusVsCav;
    if (u.kind === 'cavalry' && u.chargeT > 1.0) {
      // чардж с разгона
      dmg *= 2.6;
      const d = Math.hypot(t.x - u.x, t.z - u.z) || 1;
      if (t.kind !== 'cannon') { t.x += ((t.x - u.x) / d) * 1.6; t.z += ((t.z - u.z) / d) * 1.6; }
      this.fx.dust(t.x, t.z); this.fx.dust(t.x, t.z);
    }
    u.chargeT = 0;
    if (t.kind === 'pike' && u.kind === 'cavalry') { this.damage(u, 6, t); }
    this.damage(t, dmg, u);
    sfx.clang((u.x + t.x) / 2, (u.z + t.z) / 2);
    if (Math.random() < 0.35) this.fx.spark((u.x + t.x) / 2, u.y + 1.3, (u.z + t.z) / 2);
  }

  damage(t: Target, dmg: number, src: Unit | null) {
    if (t instanceof Unit) {
      if (t.dead) return;
      const d = Math.max(1, dmg - t.st.armor);
      t.hp -= d;
      t.hitFlash = 1;
      t.lastHit = this.time;
      if (src && src.team !== t.team) t.lastAttacker = src;
      if (t.team === 0 && this.time - this.attackedMsgT > 25 && t.kind === 'villager') {
        this.attackedMsgT = this.time;
        this.onMessage('Наших селян атакуют!', 'warn');
      }
      if (t.hp <= 0) this.kill(t);
      else if (src && t.order === 'idle' && !t.target && t.st.military && src.team !== t.team && this.reachable(t, src)) {
        t.target = src; t.engaged = true;
      } else if (src && t.kind === 'villager' && t.order === 'gather' && src.team !== t.team && Math.random() < 0.5) {
        // селяне отмахиваются
        t.target = src;
      }
    } else {
      if (t.dead) return;
      t.hp -= dmg;
      t.lastHit = this.time;
      if (t.team === 0 && this.time - this.attackedMsgT > 20) {
        this.attackedMsgT = this.time;
        this.onMessage(`${t.st.names[0]} под ударом!`, 'warn');
      }
      if (t.hp <= 0) this.destroy(t);
    }
  }

  private kill(u: Unit) {
    if (u.dead) return;
    u.dead = true; u.deathT = 0; u.hp = 0;
    u.path = []; u.target = null;
    this.stats.lost[u.team]++;
    this.stats.kills[1 - u.team]++;
    if (u.squad) { const s = u.squad; s.members = s.members.filter((m) => m !== u); }
  }

  private destroy(b: Building) {
    b.dead = true; b.deathT = 0; b.hp = 0;
    this.fx.collapse(b.x, b.z, b.st.radius, b.height);
    sfx.collapse(b.x, b.z);
    for (const q of b.queue) this.refund(b.team, UNITS[q.kind].cost);
    b.queue = [];
    if (b.team === 0) this.onMessage(`${b.st.names[0]} разрушен(а)!`, 'warn');
    else this.onMessage(`Вражеское здание разрушено: ${b.st.names[1]}`, 'good');
  }

  // ---------- экономика селян ----------
  private pickSpot(u: Unit) {
    const n = u.node;
    if (!n) return;
    if (u.nodeKind === 'tree') {
      const t = n as Tree;
      const a = Math.atan2(u.x - t.x, u.z - t.z) + (Math.random() - 0.5) * 0.8;
      u.spotX = t.x + Math.sin(a) * 1.0; u.spotZ = t.z + Math.cos(a) * 1.0;
    } else if (u.nodeKind === 'mine') {
      const m = n as Mine;
      const a = Math.atan2(u.x - m.x, u.z - m.z) + (Math.random() - 0.5) * 1.2;
      u.spotX = m.x + Math.sin(a) * (m.radius + 0.3); u.spotZ = m.z + Math.cos(a) * (m.radius + 0.3);
    } else {
      const f = n as Field;
      for (let i = 0; i < 20; i++) {
        const x = (Math.random() * 2 - 1) * (f.outer - 0.8), z = (Math.random() * 2 - 1) * (f.outer - 0.8);
        if (Math.abs(x) < f.inner + 0.6 && Math.abs(z) < f.inner + 0.6) continue;
        u.spotX = f.x + x; u.spotZ = f.z + z;
        if (!inWater(u.spotX, u.spotZ, 1.5)) break;
      }
    }
  }

  private nodeValid(u: Unit): boolean {
    const n = u.node;
    if (!n) return false;
    if (u.nodeKind === 'tree') return (n as Tree).alive && (n as Tree).amount > 0;
    if (u.nodeKind === 'mine') return (n as Mine).amount > 0;
    return this.fieldAlive(n as Field) && (n as Field).team === u.team;
  }

  private gather(u: Unit, dt: number) {
    if (u.target) { // отбиваемся
      const t = u.target;
      if (t instanceof Unit && !t.dead && Math.hypot(t.x - u.x, t.z - u.z) < 3) { this.fight(u, dt); return; }
      u.target = null;
    }
    const res = u.res!;
    if (u.returning) {
      const drop = this.nearestDrop(u.team, u.x, u.z, res);
      if (!drop) { u.order = 'idle'; return; }
      const d = Math.hypot(drop.x - u.x, drop.z - u.z) - drop.st.radius;
      if (d < 1.6) {
        this.res[u.team][res] += u.carry;
        u.carry = 0;
        u.returning = false;
        if (!this.nodeValid(u)) this.findNewNode(u);
        if (u.order !== 'gather') return;
        this.pickSpot(u);
        this.setPath(u, u.spotX, u.spotZ);
        return;
      }
      if (!u.path.length || u.repathT <= 0) {
        u.repathT = 2;
        const a = Math.atan2(u.x - drop.x, u.z - drop.z);
        this.setPath(u, drop.x + Math.sin(a) * (drop.st.radius + 0.9), drop.z + Math.cos(a) * (drop.st.radius + 0.9));
      }
      this.follow(u, dt);
      return;
    }
    if (!this.nodeValid(u)) {
      this.findNewNode(u);
      if (u.order !== 'gather') return;
      this.pickSpot(u);
      this.setPath(u, u.spotX, u.spotZ);
    }
    const d = Math.hypot(u.spotX - u.x, u.spotZ - u.z);
    if (d > 0.8) {
      if (!u.path.length) this.setPath(u, u.spotX, u.spotZ);
      this.follow(u, dt);
      if (!u.path.length && Math.hypot(u.spotX - u.x, u.spotZ - u.z) > 0.8) { u.spotX = u.x; u.spotZ = u.z; }
      return;
    }
    // работаем
    const n = u.node!;
    if (u.nodeKind === 'field') u.rot = lerpAngle(u.rot, u.rot + 0.0, 1);
    else this.face(u, (n as Tree | Mine).x, (n as Tree | Mine).z, dt);
    u.gatherT += dt;
    const per = 1 / GATHER_RATE[res];
    while (u.gatherT >= per) {
      u.gatherT -= per;
      if (u.nodeKind === 'tree') { u.carry += this.forest.chop(n as Tree, 1); sfx.chop(u.x, u.z); }
      else if (u.nodeKind === 'mine') { const m = n as Mine; const g = Math.min(1, m.amount); m.amount -= g; u.carry += g; sfx.pick(u.x, u.z); }
      else u.carry += 1;
      if (u.carry >= CARRY || !this.nodeValid(u)) { u.returning = true; u.path = []; u.repathT = 0; break; }
    }
  }

  private findNewNode(u: Unit) {
    if (u.nodeKind === 'tree') {
      const t = this.forest.nearest(u.spotX || u.x, u.spotZ || u.z, 30);
      if (t) { u.node = t; return; }
    } else if (u.nodeKind === 'field') {
      const f = this.fieldAt(u.x, u.z, u.team) ?? this.buildings.find((b) => !b.dead && b.team === u.team && b.field)?.field ?? null;
      if (f) { u.node = f; return; }
    } else if (u.nodeKind === 'mine') {
      const type = u.res === 'gold' ? 'gold' : 'iron';
      let best: Mine | null = null, bd = 60;
      for (const m of this.mines) if (m.type === type && m.amount > 0) { const d = Math.hypot(m.x - u.x, m.z - u.z); if (d < bd) { bd = d; best = m; } }
      if (best) { u.node = best; return; }
    }
    u.order = 'idle'; u.node = null;
  }

  private build(u: Unit, dt: number) {
    const b = u.buildB;
    if (!b || b.dead || b.complete || b.team !== u.team) {
      u.order = 'idle'; u.buildB = null;
      // мельница достроена — сразу на поле
      if (b && b.complete && b.field && !b.dead) this.commandGather([u], b.field, 'field');
      return;
    }
    const d = Math.hypot(b.x - u.x, b.z - u.z) - b.st.radius;
    if (d > 1.5) {
      if (!u.path.length) { const a = Math.atan2(u.x - b.x, u.z - b.z); this.setPath(u, b.x + Math.sin(a) * (b.st.radius + 0.6), b.z + Math.cos(a) * (b.st.radius + 0.6)); }
      this.follow(u, dt);
      return;
    }
    u.path = [];
    this.face(u, b.x, b.z, dt);
    b.builders++;
    u.gatherT += dt;
    if (u.gatherT > 0.55) { u.gatherT = 0; sfx.chop(u.x, u.z); }
  }

  // ---------- физика ----------
  private separate(dt: number) {
    const k = Math.min(1, dt * 10);
    for (const u of this.units) {
      if (u.dead) continue;
      let px = 0, pz = 0;
      const r = u.radius;
      this.forNear(u.x, u.z, r + 1.4, (o, d2) => {
        if (o === u || o.dead) return;
        const rr = r + o.radius;
        if (d2 >= rr * rr || d2 < 1e-6) return;
        const d = Math.sqrt(d2);
        const ov = (rr - d) / d;
        // стоящий уступает идущему меньше
        const w = u.moving && !o.moving ? 0.35 : !u.moving && o.moving ? 0.65 : 0.5;
        const wk = u.kind === 'cannon' ? 0.1 : o.kind === 'cannon' ? 0.9 : w;
        px += (u.x - o.x) * ov * wk; pz += (u.z - o.z) * ov * wk;
      });
      u.x += px * k; u.z += pz * k;
    }
  }

  private integrate(u: Unit, dt: number) {
    if (u.dead) {
      u.deathT += dt;
      if (u.fly) {
        u.fvy -= 24 * dt;
        u.x += u.fvx * dt; u.y += u.fvy * dt; u.z += u.fvz * dt;
        u.tilt += u.spin * dt;
        const gy = groundY(u.x, u.z);
        if (u.y <= gy && u.fvy < 0) {
          u.y = gy; u.fly = false;
          u.tilt = Math.PI / 2 * Math.sign(u.spin || 1);
          this.fx.dust(u.x, u.z);
        }
      } else {
        if (u.tilt === 0) u.tilt = Math.random() < 0.5 ? 0.01 : -0.01;
        u.tilt = Math.sign(u.tilt) * Math.min(Math.PI / 2, Math.abs(u.tilt) + dt * 5);
        u.y = groundY(u.x, u.z) - (u.deathT > 22 ? (u.deathT - 22) * 0.5 : 0);
      }
      if (u.deathT > 25) u.removed = true;
      return;
    }
    const ox = u.x, oz = u.z;
    u.x += u.vx * dt; u.z += u.vz * dt;
    const sp = Math.hypot(u.vx, u.vz);
    u.moving = sp > 0.3;
    if (u.moving) {
      u.rot = lerpAngle(u.rot, Math.atan2(u.vx, u.vz), Math.min(1, dt * 7));
      u.phase += dt * sp * (u.kind === 'cavalry' ? 1.25 : 2.6);
      if (u.kind === 'cavalry') {
        u.chargeT = sp > 6 ? u.chargeT + dt : 0;
        if (Math.random() < dt * 4) this.fx.dust(u.x - Math.sin(u.rot) * 1.2, u.z - Math.cos(u.rot) * 1.2);
      }
    } else { u.stuckT = 0; u.lastX = u.x; u.lastZ = u.z; if (u.kind === 'cavalry') u.chargeT = Math.max(0, u.chargeT - dt * 2); }
    // препятствия: здания
    for (const b of this.buildings) {
      if (b.dead) continue;
      const R = b.st.radius + u.radius - 0.2;
      const dx = u.x - b.x, dz = u.z - b.z;
      if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
      const d = Math.hypot(dx, dz);
      if (d < R && d > 1e-4) { u.x = b.x + (dx / d) * R; u.z = b.z + (dz / d) * R; }
    }
    for (const c of this.colliders) {
      const R = c.r + u.radius;
      const dx = u.x - c.x, dz = u.z - c.z;
      if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
      const d = Math.hypot(dx, dz);
      if (d < R && d > 1e-4) { u.x = c.x + (dx / d) * R; u.z = c.z + (dz / d) * R; }
    }
    // река: только по мостам
    const rz = riverZ(u.x);
    if (Math.abs(u.z - rz) < RIVER_HW + 0.5) {
      let ok = false;
      for (const br of BRIDGES) {
        if (Math.abs(u.x - br.x) < br.halfW + 1.2 && Math.abs(u.z - br.z) < br.halfL + 0.5) {
          ok = true;
          const lim = br.halfW - 0.45;
          if (u.x < br.x - lim) u.x = br.x - lim;
          if (u.x > br.x + lim) u.x = br.x + lim;
        }
      }
      if (!ok) {
        const s = Math.sign(oz - riverZ(ox)) || 1;
        u.z = rz + s * (RIVER_HW + 0.5);
      }
    }
    u.x = Math.max(-BOUND, Math.min(BOUND, u.x));
    u.z = Math.max(-BOUND, Math.min(BOUND, u.z));
    const gy = groundY(u.x, u.z);
    u.y += (gy - u.y) * Math.min(1, dt * 12);
  }

  // ---------- здания ----------
  private updateBuilding(b: Building, dt: number) {
    if (b.dead) {
      b.deathT += dt;
      b.group.position.y = b.y - b.deathT * 2.2;
      b.group.rotation.z = Math.sin(b.deathT * 3) * 0.02 * b.deathT;
      if (b.deathT < 3) this.fx.fire(b.x, b.y + 1, b.z, b.st.radius, 0.8);
      if (b.deathT > 6 && b.group.parent) this.scene.remove(b.group);
      return;
    }
    if (!b.complete) {
      if (b.builders > 0) {
        const r = (dt / BUILDINGS[b.kind].time) * Math.pow(b.builders, 0.75);
        b.progress = Math.min(1, b.progress + r);
        b.hp = Math.min(b.st.hp, b.hp + b.st.hp * r * 0.9);
        b.applyProgress();
        if (b.progress >= 1) this.onComplete(b);
      }
      b.builders = 0;
      return;
    }
    b.builders = 0;
    if (b.blades) b.blades.rotation.z -= dt * 0.9;
    // производство
    if (b.queue.length) {
      const q = b.queue[0];
      q.t += dt;
      if (q.t >= UNITS[q.kind].time) {
        b.queue.shift();
        this.spawnFrom(b, q.kind);
      }
    }
    if (b.kind === 'forge') {
      b.produceAcc += dt;
      if (b.produceAcc >= 1) { b.produceAcc -= 1; this.res[b.team].iron += 1; }
      if (Math.random() < dt * 3 && b.chimney) this.fx.chimney(b.x + b.chimney.x, b.y + b.chimney.y, b.z + b.chimney.z);
      if (Math.random() < dt * 6 && b.glow) this.fx.glow.spawn(2, b.x + b.glow.x + (Math.random() - 0.5), b.y + b.glow.y, b.z + b.glow.z, 0, 1.5, 0, 0.5, 0.5, 0.2, 0.7, 1, 0.5, 0.15, 1, 0.5, 0);
    }
    if (b.kind === 'house' && b.team === 0 && Math.random() < dt * 0.8) this.fx.chimney(b.x + 1.4, b.y + 5.8, b.z - 0.6);
    if (b.kind === 'tower') {
      b.towerCd -= dt;
      if (b.towerCd <= 0) {
        let best: Unit | null = null, bd = TOWER.range * TOWER.range;
        this.forNear(b.x, b.z, TOWER.range, (o, d2) => { if (o.team !== b.team && !o.dead && d2 < bd) { bd = d2; best = o; } });
        if (best) {
          const t = best as Unit;
          b.towerCd = TOWER.cd * (0.85 + Math.random() * 0.3);
          const d = Math.sqrt(bd) || 1;
          const dx = (t.x - b.x) / d, dz = (t.z - b.z) / d;
          this.fx.musket(b.x + dx * 2.2, b.y + 8.8, b.z + dz * 2.2, dx, dz, true);
          sfx.musket(b.x, b.z);
          if (Math.random() < 0.72) this.damage(t, TOWER.dmg, null);
          else this.fx.puff(t.x + (Math.random() - 0.5) * 2, t.y, t.z + (Math.random() - 0.5) * 2);
        } else b.towerCd = 0.5;
      }
    }
    // пожар при повреждениях
    const f = 1 - b.hp / b.st.hp;
    if (f > 0.45 && Math.random() < dt * 14 * f) this.fx.fire(b.x, b.y + b.height * 0.4, b.z, b.st.radius * 0.6, f);
  }

  private spawnFrom(b: Building, kind: UnitKind) {
    const r = b.st.radius + 1.6;
    const sx = b.x + (Math.random() - 0.5) * 2, sz = b.z + r;
    const u = this.spawnUnit(kind, b.team, sx, sz, 0);
    this.stats.trained[b.team]++;
    const st = UNITS[kind];
    if (st.military || kind === 'cannon') {
      // отряд у казармы под знаменем
      let s = b.squads[kind];
      if (!s || !s.fresh || s.alive() >= 20 || !this.squads.includes(s)) {
        s = new Squad(b.team);
        s.fresh = true;
        b.squads[kind] = s;
        this.squads.push(s);
      }
      u.squad = s;
      s.members.push(u);
      const idle = s.members.filter((m) => !m.dead && m.order === 'idle' && !m.target || m === u);
      const fx = b.rallyX - b.x, fz = b.rallyZ - b.z;
      const slots = formationSlots(idle, b.rallyX, b.rallyZ, fx, fz, s.formation);
      for (const sl of slots) {
        const p = fixTarget(sl.x, sl.z);
        sl.u.order = 'idle'; sl.u.hasSlot = true; sl.u.slotX = p.x; sl.u.slotZ = p.z; sl.u.faceRot = sl.rot;
        sl.u.guardX = p.x; sl.u.guardZ = p.z;
        this.setPath(sl.u, p.x, p.z);
      }
    } else {
      // селянин: на точку сбора или сразу к ресурсу, если точка на ресурсе
      const tree = this.forest.nearest(b.rallyX, b.rallyZ, 3);
      const mine = this.mineAt(b.rallyX, b.rallyZ);
      const field = this.fieldAt(b.rallyX, b.rallyZ, b.team);
      if (mine) this.commandGather([u], mine, 'mine');
      else if (field) this.commandGather([u], field, 'field');
      else if (tree) this.commandGather([u], tree, 'tree');
      else { u.order = 'idle'; this.setPath(u, b.rallyX + (Math.random() - 0.5) * 4, b.rallyZ + (Math.random() - 0.5) * 4); u.guardX = b.rallyX; u.guardZ = b.rallyZ; }
    }
    this.onUnitTrained(u);
  }

  // ---------- захват ----------
  private checkCaptures() {
    for (const u of this.units) {
      if (u.dead || !u.st.capturable) continue;
      let enemy: Unit | null = null;
      this.forNear(u.x, u.z, 3.2 + u.radius, (o) => { if (!enemy && o.team !== u.team && !o.dead && o.st.military) enemy = o; });
      if (!enemy) continue;
      let guarded = false;
      this.forNear(u.x, u.z, 8, (o) => { if (!guarded && o !== u && o.team === u.team && !o.dead && o.st.military) guarded = true; });
      if (guarded) continue;
      const captor = (enemy as Unit).team;
      const was = u.team;
      this.leaveSquad(u);
      u.team = captor;
      this.clearOrders(u);
      u.order = 'idle';
      u.node = null; u.returning = false; u.carry = 0;
      u.guardX = u.x; u.guardZ = u.z;
      u.hitFlash = 1;
      this.fx.spark(u.x, u.y + 2, u.z);
      if (captor === 0) { sfx.capture(); this.onMessage(`Захвачено: ${u.st.names[0]}!`, 'good'); }
      else if (was === 0) { sfx.error(); this.onMessage(`Враг захватил: ${u.st.names[0]}!`, 'warn'); }
    }
  }

  private checkVictory() {
    if (this.over) return;
    const pTH = this.buildings.some((b) => !b.dead && b.team === 0 && b.kind === 'townhall');
    const eKey = this.buildings.some((b) => !b.dead && b.team === 1 && (b.kind === 'townhall' || b.kind === 'barracks'));
    if (!pTH) this.over = 'lose';
    else if (!eKey) this.over = 'win';
  }
}

export function lerpAngle(a: number, b: number, t: number): number {
  return a + angleDiff(a, b) * t;
}
export function angleDiff(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function resName(k: ResKind): string {
  return ({ food: 'еда', wood: 'дерево', gold: 'золото', iron: 'железо' } as const)[k];
}
