import type { Game } from './game';
import type { Unit, Building } from './entities';
import { BRIDGES, ENEMY_BASE, PLAYER_BASE } from './map';
import { UNITS, type UnitKind, type ResKind } from './config';
import { sfx } from './audio';

/** ИИ «Коронного войска»: экономика, производство, волны через мосты, оборона. */
export class EnemyAI {
  t = 0;
  wave = 0;
  nextWave = 165;
  waveUnits: Unit[] = [];
  waveState: 'none' | 'gather' | 'cross' | 'assault' = 'none';
  stateT = 0;
  bridge = BRIDGES[0];
  private thinkT = 0;
  private prodIdx = 0;

  constructor(private g: Game) {}

  private mine(): Unit[] { return this.g.units.filter((u) => !u.dead && u.team === 1); }
  private bld(kind?: string): Building[] { return this.g.buildings.filter((b) => !b.dead && b.team === 1 && b.complete && (!kind || b.kind === kind)); }

  update(dt: number) {
    this.t += dt;
    // подпитка казны (ИИ немного «жульничает», чтобы держать темп)
    const r = this.g.res[1];
    const boost = 1 + Math.min(1.5, this.t / 600);
    r.food += 1.6 * dt * boost; r.wood += 1.1 * dt * boost; r.gold += 0.75 * dt * boost; r.iron += 0.6 * dt * boost;
    this.thinkT -= dt;
    if (this.thinkT > 0) return;
    this.thinkT = 1;
    const units = this.mine();
    this.economy(units);
    this.production(units);
    this.defend(units);
    this.waves(units);
  }

  private economy(units: Unit[]) {
    const vills = units.filter((u) => u.kind === 'villager');
    const th = this.bld('townhall')[0];
    if (th && vills.length < 16 && th.queue.length < 2) this.g.train(th, 'villager');
    const want: Record<ResKind, number> = { food: 0.4, wood: 0.3, gold: 0.15, iron: 0.15 };
    const have: Record<ResKind, number> = { food: 0, wood: 0, gold: 0, iron: 0 };
    for (const v of vills) if (v.order === 'gather' && v.res) have[v.res]++;
    for (const v of vills) {
      if (v.order !== 'idle') continue;
      let best: ResKind = 'food', bd = -Infinity;
      for (const k of Object.keys(want) as ResKind[]) { const d = want[k] * vills.length - have[k]; if (d > bd) { bd = d; best = k; } }
      have[best]++;
      this.assign(v, best);
    }
  }

  private assign(v: Unit, res: ResKind) {
    const g = this.g;
    if (res === 'food') {
      const mill = g.buildings.find((b) => !b.dead && b.team === 1 && b.field);
      if (mill?.field) { g.commandGather([v], mill.field, 'field'); return; }
    }
    if (res === 'gold' || res === 'iron') {
      let best = null, bd = 70;
      for (const m of g.mines) if (m.type === res && m.amount > 0 && m.z < 0) { const d = Math.hypot(m.x - v.x, m.z - v.z); if (d < bd) { bd = d; best = m; } }
      if (best) { g.commandGather([v], best, 'mine'); return; }
    }
    const t = g.forest.nearest(v.x, v.z, 60);
    if (t && t.z < 0) g.commandGather([v], t, 'tree');
  }

  private production(units: Unit[]) {
    const mil = units.filter((u) => u.st.military || u.kind === 'cannon').length;
    if (mil > 34 + this.wave * 6) return;
    const plan: UnitKind[] = ['pike', 'musket', 'musket', 'pike', 'cavalry', 'musket', 'pike', 'musket'];
    for (const b of this.bld()) {
      if (b.queue.length >= 2) continue;
      if (b.kind === 'barracks') {
        const k = plan[this.prodIdx++ % plan.length];
        this.g.train(b, k === 'cavalry' ? 'pike' : k);
      } else if (b.kind === 'stable' && this.t > 120 && Math.random() < 0.5) this.g.train(b, 'cavalry');
      else if (b.kind === 'artillery' && this.t > 200 && units.filter((u) => u.kind === 'cannon').length < 1 + Math.floor(this.wave / 2)) this.g.train(b, 'cannon');
    }
  }

  /** Оборона лагеря: всех свободных — на нарушителей. */
  private defend(units: Unit[]) {
    let ix = 0, iz = 0, n = 0;
    for (const u of this.g.units) {
      if (u.dead || u.team !== 0 || u.z > -18) continue;
      if (Math.hypot(u.x - ENEMY_BASE.x, u.z - ENEMY_BASE.z) < 60) { ix += u.x; iz += u.z; n++; }
    }
    if (!n) return;
    ix /= n; iz /= n;
    const defenders = units.filter((u) => (u.st.military || u.kind === 'cannon') && !this.waveUnits.includes(u) && u.order === 'idle' && !u.target);
    if (defenders.length) this.g.commandMove(defenders, ix, iz, true);
  }

  private waves(units: Unit[]) {
    this.waveUnits = this.waveUnits.filter((u) => !u.dead && u.team === 1);
    if (this.waveState !== 'none') {
      this.stateT += 1;
      const alive = this.waveUnits;
      if (alive.length < 3) { this.waveState = 'none'; this.waveUnits = []; return; }
      const b = this.bridge;
      if (this.waveState === 'gather') {
        // ждём у моста на своём берегу
        const gx = b.x, gz = b.z - b.halfL - 14;
        const near = alive.filter((u) => Math.hypot(u.x - gx, u.z - gz) < 22).length;
        if (near >= alive.length * 0.75 || this.stateT > 40) {
          this.waveState = 'cross';
          this.stateT = 0;
          this.formUp(alive, b.x, b.z + b.halfL + 16, 0, 1, true);
        }
      } else if (this.waveState === 'cross') {
        const gx = b.x, gz = b.z + b.halfL + 16;
        const near = alive.filter((u) => Math.hypot(u.x - gx, u.z - gz) < 24).length;
        if (near >= alive.length * 0.6 || this.stateT > 45) {
          this.waveState = 'assault';
          this.stateT = 0;
          const th = this.g.buildings.find((x) => !x.dead && x.team === 0 && x.kind === 'townhall');
          const tx = th ? th.x : PLAYER_BASE.x, tz = th ? th.z : PLAYER_BASE.z;
          this.formUp(alive, tx, tz, tx - gx, tz - gz, true);
        }
      } else if (this.waveState === 'assault') {
        // по окончании пути — добивать ближайшие постройки
        for (const u of alive) {
          if (u.order === 'idle' && !u.target) {
            const bb = this.g.nearestEnemyBuilding(u.x, u.z, 1, 120);
            if (bb) this.g.commandAttack([u], bb);
          }
        }
      }
      return;
    }
    if (this.t < this.nextWave) return;
    const avail = units.filter((u) => (u.st.military || u.kind === 'cannon') && u.order === 'idle');
    const need = 12 + this.wave * 4;
    if (avail.length < Math.min(need, 10)) { this.nextWave = this.t + 20; return; }
    // гарнизон остаётся
    const garrison = 6;
    const sent = avail.slice(0, Math.max(0, avail.length - garrison)).slice(0, need + 8);
    if (sent.length < 8) { this.nextWave = this.t + 20; return; }
    this.wave++;
    this.nextWave = this.t + 150 - Math.min(50, this.wave * 6);
    this.waveUnits = sent;
    this.bridge = BRIDGES[Math.random() < 0.5 ? 0 : 1];
    this.waveState = 'gather';
    this.stateT = 0;
    const b = this.bridge;
    this.formUp(sent, b.x, b.z - b.halfL - 14, 0, 1, false);
    this.g.onMessage(`Враг наступает! Волна ${this.wave} идёт к ${b.x < 0 ? 'западному' : 'восточному'} мосту`, 'warn');
    sfx.horn();
  }

  /** Боевой порядок: пики впереди, мушкеты за ними, пушки и конница — позади. */
  private formUp(units: Unit[], x: number, z: number, fx: number, fz: number, attack: boolean) {
    const kinds: UnitKind[] = ['pike', 'musket', 'cavalry', 'cannon'];
    const l = Math.hypot(fx, fz) || 1;
    fx /= l; fz /= l;
    const offs: Record<string, number> = { pike: 4, musket: -1, cavalry: -7, cannon: -12 };
    for (const k of kinds) {
      const grp = units.filter((u) => u.kind === k);
      if (!grp.length) continue;
      const o = offs[k] + (k === 'cavalry' ? 0 : 0);
      const lat = k === 'cavalry' ? 14 : 0;
      this.g.commandMove(grp, x + fx * o - fz * lat, z + fz * o + fx * lat, attack, { x: fx, z: fz }, 'line');
    }
    void UNITS;
  }
}
