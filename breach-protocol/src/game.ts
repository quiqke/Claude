import * as THREE from 'three';
import { Level, buildLevel, W, H, Door } from './level';
import { findPath, nearestFree, V2 } from './path';
import { FX } from './fx';
import { createHuman, poseRig, Rig, Pose, SCALE } from './models';
import { sfx } from './audio';
import { fogU } from './fog';

export const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const clampStep = (d: number, m: number) => Math.max(-m, Math.min(m, d));
const rnd = Math.random;

type Action = { type: 'kick'; t: number; door: Door; done: boolean };
export class Unit {
  x: number; z: number; ang: number; hp: number; maxHp: number; alive = true;
  path: V2[] = []; goal: V2 | null = null; waitDoor: Door | null = null; aimAng: number | null = null;
  vx = 0; vz = 0; moving = false; moveBlend = 0; phase = rnd() * 6;
  cd = 0; burst = 0; burstT = 0; target: Unit | null = null; thinkT = rnd() * 0.2;
  stun = 0; action: Action | null = null; throwT = 0;
  state: 'idle' | 'alert' | 'combat' = 'idle'; spot = 0; lastKnown: V2 | null = null; lostT = 0; react = 0; patrol?: V2[]; patI = 0; waitT = 0; baseAng: number; alertPos: V2 | null = null;
  recoil = 0; crouch = 0; hit = 0; deathT = 0; muzzleT = 0; barT = 0; inCover = false; stuckT = 0;
  holder = new THREE.Group(); rig: Rig; bar = new THREE.Group(); barFg!: THREE.Mesh; mark!: THREE.Sprite;
  gear?: { spot: THREE.SpotLight; cone: THREE.Mesh; laser: THREE.Mesh; dot: THREE.Sprite };
  pose: Pose = { phase: 0, move: 0, crouch: 0, recoil: 0, stun: 0, kick: 0, throwT: 0, dead: 0, t: 0, hit: 0 };
  constructor(public id: number, public team: 0 | 1, public name: string, spawn: { x: number; z: number; ang: number; patrol?: V2[] }, idx: number) {
    this.x = spawn.x; this.z = spawn.z; this.ang = spawn.ang; this.baseAng = spawn.ang; this.patrol = spawn.patrol;
    this.maxHp = team === 0 ? 100 : 60; this.hp = this.maxHp;
    this.rig = createHuman(team === 0 ? 'op' : 'guard', idx); this.rig.root.rotation.order = 'YXZ';
    this.holder.add(this.rig.root);
  }
}

const markTex = (ch: string, col: string) => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(0,0,0,0.55)'; x.beginPath(); x.arc(32, 32, 28, 0, 6.3); x.fill();
  x.fillStyle = col; x.font = 'bold 46px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 32, 35);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

export interface Stats { kills: number; shots: number; hits: number; time: number; downed: number }

export class Game {
  level: Level; fx: FX; units: Unit[] = []; ops: Unit[] = []; enemies: Unit[] = [];
  camera!: THREE.Camera;
  time = 0; paused = true; timeScale = 1; slowT = 0; shake = 0; over: null | 'win' | 'lose' = null;
  flashes = 4; sel: Unit[] = []; throwMode = false; aimPreview: { u: Unit; ang: number } | null = null;
  stats: Stats = { kills: 0, shots: 0, hits: 0, time: 0, downed: 0 };
  intelProgress = 0; intelDone = false;
  onRadio: (msg: string, kind?: 'info' | 'warn' | 'good', who?: string) => void = () => {};
  onFlashScreen: (a: number) => void = () => {};
  onEnd: (win: boolean) => void = () => {};
  private tgt = new Float32Array(W * H); private vis = new Float32Array(W * H); private explored = new Float32Array(W * H); private fogData = new Uint8Array(W * H);
  private fogTex: THREE.DataTexture; private fogT = 0;
  private pending: { t: number; fn: () => void }[] = [];
  private grenades: { m: THREE.Mesh; x0: number; z0: number; x1: number; z1: number; t: number; T: number }[] = [];
  private fires: { x: number; z: number; t: number }[] = [];
  private said: Record<string, number> = {};
  private markS = [markTex('?', '#ffd23a'), markTex('!', '#ff4a3a')];
  private tmp = new THREE.Vector3();
  private noisy: THREE.Mesh | null = null;

  constructor(public scene: THREE.Scene, lowGfx = false) {
    this.fogTex = new THREE.DataTexture(this.fogData, W, H, THREE.RedFormat, THREE.UnsignedByteType);
    this.fogTex.minFilter = this.fogTex.magFilter = THREE.LinearFilter; this.fogTex.needsUpdate = true;
    fogU.uFogMap.value = this.fogTex; fogU.uMapSize.value.set(W, H);
    this.level = buildLevel(scene, lowGfx);
    this.fx = new FX(scene);
    const names = ['ALPHA', 'BRAVO'];
    this.level.opSpawns.forEach((s, i) => { const u = new Unit(i, 0, names[i], s, i); this.addUnit(u); this.ops.push(u); this.makeGear(u); });
    this.level.enemySpawns.forEach((s, i) => { const u = new Unit(10 + i, 1, 'HOSTILE ' + (i + 1), s, i); this.addUnit(u); this.enemies.push(u); });
    this.sel = [this.ops[0]];
    for (let i = 0; i < 12; i++) this.updateFog(1);
    this.syncVisuals(0.016, true);
  }

  private addUnit(u: Unit) {
    this.units.push(u);
    u.bar.position.y = 3.25;
    u.rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.userData.mat = m.material; });
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.14), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.65, depthTest: false }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.09), new THREE.MeshBasicMaterial({ color: u.team === 0 ? 0x3ae0ff : 0xff4a3a, depthTest: false }));
    bg.renderOrder = 20; fg.renderOrder = 21; fg.position.z = 0.002; u.barFg = fg; u.bar.add(bg, fg); u.holder.add(u.bar);
    u.mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.markS[0], depthTest: false, transparent: true })); u.mark.scale.setScalar(0.7); u.mark.position.y = 3.85; u.mark.renderOrder = 22; u.mark.visible = false; u.holder.add(u.mark);
    u.holder.position.set(u.x, 0, u.z); this.scene.add(u.holder);
  }

  private makeGear(u: Unit) {
    const spot = new THREE.SpotLight(u.id === 0 ? 0xeaf6ff : 0xfff2dc, 95, 17, 0.4, 0.6, 1.3); this.scene.add(spot, spot.target);
    const g = new THREE.ConeGeometry(3.1, 9.5, 28, 1, true).translate(0, -4.75, 0).rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vT; varying vec3 vN; void main(){ vT=1.0-uv.y; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vT; varying vec3 vN; void main(){ float a=pow(1.0-vT,1.4)*0.13; gl_FragColor=vec4(vec3(0.75,0.9,1.0)*a*1.6, a); }',
    }));
    cone.renderOrder = 6; this.scene.add(cone);
    const laser = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.15, 0.15), transparent: true, opacity: 0.9 }));
    this.scene.add(laser);
    const dm = document.createElement('canvas'); dm.width = dm.height = 32; const dx = dm.getContext('2d')!; const gr = dx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,60,60,0.9)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); dx.fillStyle = gr; dx.fillRect(0, 0, 32, 32);
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(dm), color: new THREE.Color(5, 0.6, 0.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); dot.scale.setScalar(0.46); this.scene.add(dot);
    u.gear = { spot, cone, laser, dot };
  }

  radio(msg: string, kind: 'info' | 'warn' | 'good' = 'info', who = 'CMD', key?: string, gap = 4) {
    if (key) { if ((this.said[key] ?? -99) + gap > this.time) return; this.said[key] = this.time; }
    sfx.radio(); this.onRadio(msg, kind, who);
  }

  // ---------------- orders ----------------
  moveUnit(u: Unit, x: number, z: number): boolean {
    if (!u.alive) return false;
    let p = findPath(this.level, u.x, u.z, x, z);
    if (!p) { const f = nearestFree(this.level, x, z, [], 0); if (f) p = findPath(this.level, u.x, u.z, f.x, f.z); }
    if (!p) return false;
    u.path = p; u.goal = p[p.length - 1]; u.waitDoor = null; return true;
  }
  orderMove(units: Unit[], x: number, z: number): V2[] {
    const used: V2[] = [], out: V2[] = [];
    for (const u of units) {
      if (!u.alive || u.action) continue;
      const f = nearestFree(this.level, x, z, used, units.length > 1 ? 1.4 : 0) ?? { x, z };
      used.push(f);
      if (this.moveUnit(u, f.x, f.z)) out.push(f);
    }
    if (out.length) this.radio(units.length > 1 ? 'Squad moving.' : (units[0].name === 'ALPHA' ? 'Alpha moving.' : 'Bravo moving.'), 'info', units[0].name, 'mv', 1.5);
    return out;
  }
  orderAim(u: Unit, ang: number) { if (u.alive) { u.aimAng = ang; } }
  orderStop(units: Unit[]) { for (const u of units) { u.path = []; u.goal = null; u.waitDoor = null; } }

  nearestDoor(u: Unit, maxD = 3.0): Door | null {
    let best: Door | null = null, bd = maxD;
    for (const d of this.level.doors) { if (d.state !== 'closed') continue; const dd = Math.hypot(d.cx - u.x, d.cz - u.z); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }
  canBreach(): boolean { return this.sel.some((u) => u.alive && !u.action && u.stun <= 0 && this.nearestDoor(u)); }
  orderBreach(): boolean {
    let done = false;
    const cands = this.sel.length ? this.sel : this.ops;
    for (const u of cands) {
      if (!u.alive || u.action || u.stun > 0) continue; const d = this.nearestDoor(u); if (!d) continue;
      u.action = { type: 'kick', t: 0.5, door: d, done: false }; u.path = []; u.waitDoor = null; done = true; break;
    }
    if (!done) this.radio('No closed door in reach.', 'warn', 'CMD', 'nodoor', 1.5);
    return done;
  }
  orderFlash(x: number, z: number): boolean {
    if (this.flashes <= 0) { this.radio('Out of flashbangs.', 'warn', 'CMD', 'noflash', 2); return false; }
    const cands = (this.sel.length ? this.sel : this.ops).filter((u) => u.alive && u.stun <= 0 && !u.action);
    let th: Unit | null = null, bd = 1e9;
    for (const u of cands) { const d = Math.hypot(u.x - x, u.z - z); if (d < bd) { bd = d; th = u; } }
    if (!th) return false;
    if (bd > 15) { this.radio('Target out of throwing range.', 'warn', 'CMD', 'range', 1.5); return false; }
    let tx = x, tz = z;
    if (!this.level.los(th.x, th.z, x, z) ) { // clamp throw to the last open point along the line
      const d = Math.hypot(x - th.x, z - th.z); let k = 0.4; for (; k < d; k += 0.3) if (this.level.isOpaque(Math.floor(th.x + ((x - th.x) / d) * k), Math.floor(th.z + ((z - th.z) / d) * k))) break;
      tx = th.x + ((x - th.x) / d) * Math.max(0.5, k - 0.5); tz = th.z + ((z - th.z) / d) * Math.max(0.5, k - 0.5);
    }
    this.flashes--; th.throwT = 1; th.ang = Math.atan2(tx - th.x, tz - th.z); sfx.throwSfx();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.4, metalness: 0.7, emissive: 0x331100 }));
    m.castShadow = true; this.scene.add(m);
    this.grenades.push({ m, x0: th.x, z0: th.z, x1: tx, z1: tz, t: 0, T: 0.6 + Math.hypot(tx - th.x, tz - th.z) * 0.04 });
    this.radio('Flashbang out!', 'info', th.name, 'fl', 1);
    return true;
  }

  // ---------------- queries ----------------
  cellVisible(x: number, z: number) { return this.tgt[this.level.idx(x, z)] >= 0.55; }
  private chest(u: Unit) { return (u.crouch > 0.5 ? 0.8 : 1.12) * SCALE; }
  private muzzleY(u: Unit) { return (1.35 - 0.38 * u.crouch) * SCALE; }
  private reach = 0.88 * SCALE;
  private coverMul(t: Unit, sx: number, sz: number) {
    const dx = sx - t.x, dz = sz - t.z, dl = Math.hypot(dx, dz) || 1;
    if (dl < 2) return 1;
    for (const c of this.level.coverNear(t.x, t.z)) if ((c.nx * dx + c.nz * dz) / dl > 0.45) return 0.35;
    return 1;
  }
  private makeNoise(x: number, z: number, radius: number) {
    for (const e of this.enemies) {
      if (!e.alive || e.stun > 0 || e.state === 'combat') continue;
      let d = Math.hypot(e.x - x, e.z - z); if (!this.level.los(x, z, e.x, e.z)) d *= 1.7;
      if (d <= radius) { e.state = 'alert'; e.alertPos = { x, z }; e.waitT = 0; }
    }
  }

  // ---------------- combat ----------------
  private shoot(u: Unit, t: Unit) {
    const L = this.level, my = this.muzzleY(u), sx = u.x + Math.sin(u.ang) * this.reach, sz = u.z + Math.cos(u.ang) * this.reach;
    const d = Math.hypot(t.x - u.x, t.z - u.z);
    let p = Math.max(0.22, Math.min(0.92, 0.9 - 0.028 * d)) * (u.team === 0 ? 1 : 0.78);
    p *= this.coverMul(t, u.x, u.z);
    if (u.moving) p *= 0.72; if (t.moving) p *= 0.85; if (t.stun > 0) p = 0.97;
    const hit = rnd() < p;
    let ex = t.x, ez = t.z, ey = this.chest(t);
    if (!hit) { const a = Math.atan2(t.x - u.x, t.z - u.z) + (rnd() - 0.5) * 0.25; const e = d + 2 + rnd() * 4; ex = u.x + Math.sin(a) * e; ez = u.z + Math.cos(a) * e; ey = 1.0 + rnd(); }
    // barrels in the line of fire
    let barrel = null as null | (typeof L.barrels)[number], bd = 1e9;
    const sdx = ex - sx, sdz = ez - sz, sl = Math.hypot(sdx, sdz) || 1;
    for (const b of L.barrels) {
      if (!b.alive) continue; const tt = ((b.x - sx) * sdx + (b.z - sz) * sdz) / (sl * sl); if (tt < 0.05 || tt > 1) continue;
      const px = sx + sdx * tt, pz = sz + sdz * tt, dist = Math.hypot(px - b.x, pz - b.z);
      if (dist < 0.5 && tt * sl < bd) { bd = tt * sl; barrel = b; }
    }
    // wall check: stop tracer at the first opaque cell
    let wallHit = false;
    for (let k = 0.6; k < sl; k += 0.3) { const px = sx + (sdx / sl) * k, pz = sz + (sdz / sl) * k; if (L.isOpaque(Math.floor(px), Math.floor(pz))) { ex = px; ez = pz; ey = 1.2; wallHit = true; break; } }
    const kind = u.team === 0 ? 'sup' : 'rif';
    if (u.team === 0) sfx.suppressed(u.x, u.z); else sfx.rifle(u.x, u.z);
    u.muzzleT = 0.055; u.recoil = 1; this.stats.shots += u.team === 0 ? 1 : 0;
    this.fx.light(sx, my, sz, u.team === 0 ? 14 : 24, 0.07, u.team === 0 ? 0xffd9a0 : 0xffb070);
    this.makeNoise(u.x, u.z, kind === 'sup' ? 7 : 20);
    this.fx.chunk(u.x + Math.cos(u.ang) * 0.3, 1.3, u.z - Math.sin(u.ang) * 0.3, Math.cos(u.ang) * 2 + (rnd() - 0.5), 2.5 + rnd(), -Math.sin(u.ang) * 2 + (rnd() - 0.5), 0.045, 0xc9a24a);
    if (u.team === 0 && this.cellVisible(u.x, u.z)) this.shake += 0.015;
    if (barrel) { const b = barrel; this.fx.tracer(sx, my, sz, b.x, 0.7, b.z, () => this.explodeBarrel(b, u)); return; }
    this.fx.tracer(sx, my, sz, ex, ey, ez, () => {
      if (hit && !wallHit && t.alive) {
        this.damage(t, u.team === 0 ? 21 : 12, u);
        if (u.team === 0) this.stats.hits++;
      } else { this.fx.sparks(ex, ey, ez, 5, 4); this.fx.puff(ex, Math.max(0.1, ey - 0.5), ez, 1, 0.6, 0.25, 0.5, 0.4, 0.8); }
    });
  }

  damage(t: Unit, amt: number, from: Unit | null) {
    if (!t.alive) return;
    t.hp -= amt; t.hit = 1; t.barT = 2.5; sfx.hit(t.x, t.z);
    this.fx.sparks(t.x, 1.4, t.z, 4, 3, 1, 0.3, 0.2);
    if (t.team === 0) { this.shake += 0.05; if (t.hp > 0 && t.hp < 40) this.radio(t.name === 'ALPHA' ? 'Alpha is hit, hurt bad!' : 'Bravo is hit, hurt bad!', 'warn', t.name, 'lowhp' + t.id, 8); }
    if (t.hp <= 0) { this.kill(t, from); return; }
    if (t.team === 1 && from && t.state !== 'combat') { t.state = 'combat'; t.target = from; t.lastKnown = { x: from.x, z: from.z }; t.react = 0.3; this.alertNearby(t, from); }
  }
  private kill(t: Unit, from: Unit | null) {
    t.alive = false; t.hp = 0; t.path = []; t.target = null; t.action = null; t.burst = 0; t.deathT = 0;
    if (t.gear) { t.gear.spot.intensity = 0; t.gear.cone.visible = false; t.gear.laser.visible = false; t.gear.dot.visible = false; }
    this.fx.puff(t.x, 0.5, t.z, 3, 1, 0.3, 0.45, 0.6, 1.2);
    if (t.team === 1) { this.stats.kills++; this.radio(`Tango down. ${this.enemies.length - this.stats.kills} remaining.`.replace(' 0 remaining.', ' Area clear.'), 'good', from?.name ?? 'CMD'); }
    else { this.stats.downed++; this.radio(`${t.name} is down!`, 'warn', 'CMD'); sfx.alarm(); }
    this.sel = this.sel.filter((u) => u.alive);
    if (!this.sel.length) { const o = this.ops.find((x) => x.alive); if (o) this.sel = [o]; }
    this.checkEnd();
  }
  private alertNearby(src: Unit, who: Unit) {
    for (const e of this.enemies) if (e !== src && e.alive && e.stun <= 0 && e.state !== 'combat' && Math.hypot(e.x - src.x, e.z - src.z) < 13) { e.state = 'alert'; e.alertPos = { x: who.x, z: who.z }; e.waitT = 0; }
  }
  private checkEnd() {
    if (this.over) return;
    if (!this.ops.some((o) => o.alive)) { this.over = 'lose'; setTimeout(() => this.onEnd(false), 1400); }
    else if (this.enemies.every((e) => !e.alive) && this.intelDone) { this.over = 'win'; setTimeout(() => this.onEnd(true), 1200); }
  }

  explodeBarrel(b: { x: number; z: number; alive: boolean; group: THREE.Group }, src: Unit | null) {
    if (!b.alive) return; b.alive = false; b.group.visible = false; this.level.blockMove[this.level.idx(b.x, b.z)] = 0;
    const fx = this.fx; fx.fire(b.x, 0.8, b.z, 30, 1.8); fx.sparks(b.x, 0.8, b.z, 40, 9); fx.puff(b.x, 0.8, b.z, 14, 2.4, 0.5, 0.2, 2.5, 2.6); fx.ring(b.x, b.z, 4.2, 0.5, 4);
    fx.light(b.x, 1.5, b.z, 90, 0.5, 0xff8030);
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, s = 3 + rnd() * 5; fx.chunk(b.x, 0.6, b.z, Math.cos(a) * s, 4 + rnd() * 5, Math.sin(a) * s, 0.16 + rnd() * 0.12, i % 2 ? 0x6a1810 : 0x2a2c30); }
    sfx.explosion(b.x, b.z); this.shake += 0.55; this.slowT = 0.35;
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); scorch.position.set(b.x, 0.02, b.z); this.scene.add(scorch);
    this.fires.push({ x: b.x, z: b.z, t: 5 });
    this.makeNoise(b.x, b.z, 26);
    for (const u of this.units) {
      if (!u.alive) continue; const d = Math.hypot(u.x - b.x, u.z - b.z); if (d > 3.8) continue;
      if (d > 1 && !this.level.los(b.x, b.z, u.x, u.z)) continue;
      this.damage(u, 75 * (1 - d / 4.2), src);
    }
    for (const o of this.level.barrels) if (o.alive && Math.hypot(o.x - b.x, o.z - b.z) < 3.4) { const oo = o; this.pending.push({ t: 0.18 + rnd() * 0.15, fn: () => this.explodeBarrel(oo, src) }); }
  }

  private breachDoor(d: Door, by: Unit) {
    this.level.breach(d); const fx = this.fx;
    fx.sparks(d.cx, 1.1, d.cz, 36, 7); fx.puff(d.cx, 0.6, d.cz, 8, 1.8, 0.4, 0.5, 2.2, 1.8); fx.ring(d.cx, d.cz, 3.2, 0.45, 2.4);
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, s = 2 + rnd() * 4; fx.chunk(d.cx, 1 + rnd(), d.cz, Math.cos(a) * s, 2 + rnd() * 3, Math.sin(a) * s, 0.1 + rnd() * 0.16, i % 3 ? 0x6b4a2b : 0x555a60); }
    fx.light(d.cx, 1.5, d.cz, 40, 0.25, 0xfff0d0);
    sfx.breach(d.cx, d.cz); this.shake += 0.4; this.slowT = 0.45;
    this.makeNoise(d.cx, d.cz, 16);
    for (const e of this.enemies) if (e.alive && Math.hypot(e.x - d.cx, e.z - d.cz) < 2.8) { e.stun = Math.max(e.stun, 1.3); e.state = 'alert'; e.alertPos = { x: by.x, z: by.z }; }
    this.radio('Door breached!', 'info', by.name, 'br', 1);
  }

  private flashDetonate(x: number, z: number) {
    const fx = this.fx; fx.light(x, 1.4, z, 260, 0.45, 0xffffff); fx.ring(x, z, 7.5, 0.55, 5); fx.sparks(x, 0.4, z, 30, 8, 1, 1, 1); fx.puff(x, 0.5, z, 6, 2.2, 0.5, 0.85, 3, 1.8);
    sfx.flashbang(x, z, true); this.shake += 0.45; this.slowT = 0.5; this.makeNoise(x, z, 20);
    let near = 0;
    for (const u of this.units) {
      if (!u.alive) continue; const d = Math.hypot(u.x - x, u.z - z), see = this.level.los(x, z, u.x, u.z);
      if (u.team === 1) { if ((see && d < 7.5) || d < 2.6) { u.stun = 4.2; u.state = 'alert'; u.target = null; u.burst = 0; u.alertPos = { x, z }; } }
      else if ((see && d < 4.2) || d < 1.6) { u.stun = Math.max(u.stun, 1.8); u.burst = 0; near = Math.max(near, 1 - d / 5); }
    }
    this.onFlashScreen(Math.max(near, this.ops.some((o) => o.alive && Math.hypot(o.x - x, o.z - z) < 9 && this.level.los(x, z, o.x, o.z)) ? 0.35 : 0));
  }

  // ---------------- unit sims ----------------
  private moveAlong(u: Unit, dt: number, speed: number): boolean {
    if (!u.path.length) { u.vx = u.vz = 0; return false; }
    const L = this.level, p = u.path[0], dx = p.x - u.x, dz = p.z - u.z, d = Math.hypot(dx, dz), step = speed * dt;
    if (d <= step + 0.03) { u.x = p.x; u.z = p.z; u.path.shift(); u.vx = u.vz = 0; return u.path.length > 0; }
    const nx = u.x + (dx / d) * step, nz = u.z + (dz / d) * step;
    const cx = Math.floor(nx), cz = Math.floor(nz);
    const door = L.closedDoorAt(cx, cz);
    if (door && (cx !== Math.floor(u.x) || cz !== Math.floor(u.z))) {
      if (u.waitDoor !== door) { u.waitDoor = door; if (u.team === 0) this.radio('Door locked. Breach it [E].', 'warn', u.name, 'door', 6); }
      u.vx = u.vz = 0; return false;
    }
    u.vx = (dx / d) * speed; u.vz = (dz / d) * speed; u.x = nx; u.z = nz; return true;
  }
  private resolveWalls(u: Unit) {
    const L = this.level, r = 0.36;
    for (let k = 0; k < 2; k++) for (let iz = Math.floor(u.z) - 1; iz <= Math.floor(u.z) + 1; iz++) for (let ix = Math.floor(u.x) - 1; ix <= Math.floor(u.x) + 1; ix++) {
      if (!L.hard(ix, iz)) continue;
      const cx = Math.max(ix, Math.min(ix + 1, u.x)), cz = Math.max(iz, Math.min(iz + 1, u.z)); let dx = u.x - cx, dz = u.z - cz; const d = Math.hypot(dx, dz);
      if (d < r) { if (d < 1e-4) { dx = u.x - (ix + 0.5); dz = u.z - (iz + 0.5); const m = Math.hypot(dx, dz) || 1; u.x += (dx / m) * r; u.z += (dz / m) * r; } else { u.x += (dx / d) * (r - d); u.z += (dz / d) * (r - d); } }
    }
  }
  private separate() {
    for (let i = 0; i < this.units.length; i++) { const a = this.units[i]; if (!a.alive) continue;
      for (let j = i + 1; j < this.units.length; j++) { const b = this.units[j]; if (!b.alive) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 1e-4) { const k = (0.8 - d) * 0.5 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } } }
  }
  private turn(u: Unit, want: number, rate: number, dt: number) { u.ang += clampStep(angDiff(u.ang, want), rate * dt); }
  private fireLogic(u: Unit, t: Unit, dt: number, burst: number, interval: number, gap: number) {
    if (u.burst > 0) { u.burstT -= dt; if (u.burstT <= 0) { this.shoot(u, t); u.burst--; u.burstT = interval; if (u.burst === 0) u.cd = gap * (0.8 + rnd() * 0.5); } return; }
    if (u.cd <= 0 && Math.abs(angDiff(u.ang, Math.atan2(t.x - u.x, t.z - u.z))) < 0.16) { u.burst = burst; u.burstT = 0; }
  }

  private pickTarget(u: Unit): Unit | null {
    let best: Unit | null = null, bs = 1e9;
    for (const e of this.enemies) {
      if (!e.alive) continue; const dx = e.x - u.x, dz = e.z - u.z, d = Math.hypot(dx, dz); if (d > 18.5) continue;
      if (!this.cellVisible(e.x, e.z)) continue;
      const rel = Math.abs(angDiff(u.ang, Math.atan2(dx, dz)));
      if (!(rel < 1.1 || d < 3.5 || u.target === e)) continue;
      if (!this.level.los(u.x, u.z, e.x, e.z)) continue;
      const s = d - (u.target === e ? 4 : 0) + rel * 3; if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  private updateOp(u: Unit, dt: number) {
    u.cd -= dt; u.thinkT -= dt;
    if (u.stun > 0) { u.stun -= dt; u.moving = false; u.burst = 0; return; }
    if (u.action) {
      u.action.t -= dt; u.moving = false; this.turn(u, Math.atan2(u.action.door.cx - u.x, u.action.door.cz - u.z), 12, dt);
      if (!u.action.done && u.action.t <= 0.22) { u.action.done = true; this.breachDoor(u.action.door, u); }
      if (u.action.t <= 0) { u.action = null; if (u.goal) { const p = findPath(this.level, u.x, u.z, u.goal.x, u.goal.z); if (p) u.path = p; } }
      return;
    }
    if (u.waitDoor) { if (u.waitDoor.state !== 'closed') u.waitDoor = null; }
    if (u.thinkT <= 0) {
      u.thinkT = 0.12; const prev = u.target; u.target = this.pickTarget(u);
      if (u.target && u.target !== prev) this.radio('Contact!', 'warn', u.name, 'contact', 6);
    }
    const t = u.target;
    u.moving = this.moveAlong(u, dt, 4.3);
    if (u.waitDoor && u.path.length) u.moving = false;
    // facing
    let want = u.ang;
    if (t) want = Math.atan2(t.x - u.x, t.z - u.z); else if (u.moving) want = Math.atan2(u.vx, u.vz); else if (u.aimAng !== null) want = u.aimAng;
    this.turn(u, want, 10, dt);
    if (t) this.fireLogic(u, t, dt, 3, 0.075, 0.55);
    // intel pickup
    const I = this.level.intel;
    if (!I.taken && Math.hypot(u.x - I.x, u.z - I.z) < 2.2) {
      this.intelProgress += dt / 1.3;
      if (this.intelProgress >= 1) { I.taken = true; this.intelDone = true; I.group.visible = false; this.radio('Manifest secured.', 'good', u.name); sfx.win(); this.checkEnd(); }
    }
  }

  private senseOps(u: Unit) {
    let best: Unit | null = null, bd = 1e9, seen = false;
    for (const o of this.ops) {
      if (!o.alive) continue; const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
      const inCombat = u.state === 'combat';
      if (d > (inCombat ? 22 : 15)) continue;
      const rel = Math.abs(angDiff(u.ang, Math.atan2(dx, dz)));
      if (!inCombat && !(rel < 1.0 || d < 2.4)) continue;
      if (!this.level.los(u.x, u.z, o.x, o.z)) continue;
      seen = true; if (d < bd) { bd = d; best = o; }
    }
    if (!best) { u.spot = Math.max(0, u.spot - 0.15); return; }
    if (u.state === 'combat') { u.target = best; u.lostT = 0; u.lastKnown = { x: best.x, z: best.z }; return; }
    u.spot += 0.2 * (bd < 5 ? 5 : bd < 9 ? 2.4 : 1.2);
    if (seen && u.spot >= 1) {
      u.state = 'combat'; u.target = best; u.lastKnown = { x: best.x, z: best.z }; u.react = 0.35 + rnd() * 0.25; u.lostT = 0; u.spot = 0; this.alertNearby(u, best);
      this.radio('Hostile spotted us!', 'warn', 'CMD', 'spotted', 6);
    }
  }

  private updateEnemy(u: Unit, dt: number) {
    u.cd -= dt; u.thinkT -= dt; u.react -= dt;
    if (u.stun > 0) { u.stun -= dt; u.moving = false; u.burst = 0; u.vx = u.vz = 0; return; }
    if (u.thinkT <= 0) { u.thinkT = 0.2; this.senseOps(u); }
    const t = u.target;
    let want = u.ang, spd = 0, moving = false;
    if (u.state === 'combat' && t && t.alive) {
      const seeing = Math.hypot(t.x - u.x, t.z - u.z) < 22 && this.level.los(u.x, u.z, t.x, t.z);
      if (seeing) {
        want = Math.atan2(t.x - u.x, t.z - u.z); const d = Math.hypot(t.x - u.x, t.z - u.z);
        if (d > 13 && !u.path.length) this.moveUnit(u, t.x - Math.sin(want) * 8, t.z - Math.cos(want) * 8);
        if (u.react <= 0 && Math.abs(angDiff(u.ang, want)) < 0.5) this.fireLogic(u, t, dt, 3 + (rnd() < 0.4 ? 1 : 0), 0.11, 1.2);
        if (u.burst > 0) u.path = [];
      } else {
        u.lostT += dt; u.burst = 0;
        if (!u.path.length && u.lastKnown) this.moveUnit(u, u.lastKnown.x, u.lastKnown.z);
        if (u.lostT > 9) { u.state = 'alert'; u.alertPos = u.lastKnown; u.target = null; u.waitT = 0; }
      }
      spd = 3.5;
    } else if (u.state === 'alert' && u.alertPos) {
      if (!u.path.length && u.waitT <= 0) { if (Math.hypot(u.alertPos.x - u.x, u.alertPos.z - u.z) > 1.5) { if (!this.moveUnit(u, u.alertPos.x, u.alertPos.z)) u.waitT = 3; } else u.waitT = 3.5; }
      if (!u.path.length && u.waitT > 0) { u.waitT -= dt; want = u.baseAng + Math.sin(this.time * 1.4 + u.id) * 1.4; if (u.waitT <= 0) { u.state = 'idle'; u.alertPos = null; } }
      spd = 3.0;
    } else {
      u.state = 'idle';
      if (u.patrol && u.patrol.length > 1) {
        if (!u.path.length) { u.waitT -= dt; if (u.waitT <= 0) { u.patI = (u.patI + 1) % u.patrol.length; const p = u.patrol[u.patI]; this.moveUnit(u, p.x, p.z); u.waitT = 2 + rnd() * 2; } else want = u.baseAng + Math.sin(this.time + u.id) * 0.9; }
        spd = 1.7;
      } else want = u.baseAng + Math.sin(this.time * 0.5 + u.id * 2) * 0.7;
    }
    if (u.path.length) { moving = this.moveAlong(u, dt, spd || 2.5); if (moving) want = Math.atan2(u.vx, u.vz); if (u.waitDoor) { u.waitDoor = null; u.path = []; } }
    u.moving = moving;
    this.turn(u, want, u.state === 'combat' ? 8 : 3.2, dt);
  }

  // ---------------- main sim ----------------
  update(rdt: number) {
    this.slowT = Math.max(0, this.slowT - rdt);
    this.timeScale += ((this.slowT > 0 ? 0.3 : 1) - this.timeScale) * Math.min(1, rdt * 12);
    const dt = this.paused || this.over === 'lose' ? 0 : rdt * this.timeScale;
    this.shake = Math.max(0, this.shake - rdt * 1.6);
    if (dt > 0) this.sim(dt);
    this.level.update(this.paused ? rdt : dt);
    this.updateFog(rdt);
    this.syncVisuals(rdt, false);
  }
  private sim(dt: number) {
    this.time += dt; this.stats.time += dt;
    for (const u of this.units) {
      if (!u.alive) { u.deathT += dt; continue; }
      if (u.team === 0) this.updateOp(u, dt); else this.updateEnemy(u, dt);
      if (u.moving) u.phase += dt * 9.5;
    }
    for (const u of this.units) if (u.alive) this.resolveWalls(u);
    this.separate();
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); } }
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i]; g.t += dt; const k = Math.min(1, g.t / g.T);
      g.m.position.set(g.x0 + (g.x1 - g.x0) * k, 1.6 * (1 - k) + 4 * k * (1 - k) * 1.6 + 0.1, g.z0 + (g.z1 - g.z0) * k); g.m.rotation.x += dt * 14; g.m.rotation.z += dt * 9;
      if (k >= 1) { this.scene.remove(g.m); this.grenades.splice(i, 1); this.flashDetonate(g.x1, g.z1); }
    }
    for (let i = this.fires.length - 1; i >= 0; i--) { const f = this.fires[i]; f.t -= dt; if (f.t <= 0) { this.fires.splice(i, 1); continue; } if (rnd() < dt * 18) { this.fx.fire(f.x + (rnd() - 0.5), 0.3, f.z + (rnd() - 0.5), 1, 0.8); if (rnd() < 0.3) this.fx.puff(f.x, 1, f.z, 1, 1.2, 0.2, 0.15, 0.3, 2.2); } }
    this.fx.update(dt);
    // intel progress decay when nobody is near
    const I = this.level.intel; if (!I.taken && !this.ops.some((o) => o.alive && Math.hypot(o.x - I.x, o.z - I.z) < 2.2)) this.intelProgress = Math.max(0, this.intelProgress - dt * 2);
  }

  private updateFog(rdt: number) {
    this.fogT -= rdt;
    if (this.fogT <= 0) {
      this.fogT = 0.09; const L = this.level; this.tgt.fill(0);
      for (const o of this.ops) {
        if (!o.alive) continue;
        const x0 = Math.max(0, Math.floor(o.x - 17)), x1 = Math.min(W - 1, Math.floor(o.x + 17)), z0 = Math.max(0, Math.floor(o.z - 17)), z1 = Math.min(H - 1, Math.floor(o.z + 17));
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const cx = x + 0.5, cz = z + 0.5, dx = cx - o.x, dz = cz - o.z, d = Math.hypot(dx, dz); if (d > 17) continue;
          let v = d < 3.6 ? 0.85 : 0; const rel = Math.abs(angDiff(o.ang, Math.atan2(dx, dz)));
          if (rel < 0.5) v = 1; else if (rel < 1.1 && d < 10) v = Math.max(v, 0.72);
          const i = z * W + x; if (v <= this.tgt[i]) continue;
          if (!L.los(o.x, o.z, cx, cz)) continue;
          this.tgt[i] = v;
        }
      }
      for (let i = 0; i < W * H; i++) if (this.tgt[i] > 0.5 && this.explored[i] < 0.55) this.explored[i] = 0.55;
    }
    const k = Math.min(1, rdt * 9);
    for (let i = 0; i < W * H; i++) { const want = Math.max(this.tgt[i], this.explored[i]); this.vis[i] += (want - this.vis[i]) * k; this.fogData[i] = Math.min(255, this.vis[i] * 255); }
    this.fogTex.needsUpdate = true;
  }

  syncVisuals(dt: number, init: boolean) {
    const cam = this.camera;
    for (const u of this.units) {
      const spotted = u.team === 0 || this.cellVisible(u.x, u.z), seen = spotted;
      u.holder.visible = spotted || this.explored[this.level.idx(u.x, u.z)] > 0;
      this.silhouette(u, !spotted);
      u.holder.position.set(u.x, 0, u.z); u.rig.root.rotation.y = u.ang;
      // pose
      u.moveBlend += ((u.moving ? 1 : 0) - u.moveBlend) * Math.min(1, dt * 10);
      const cover = u.alive && !u.moving && !u.action && u.team === 0 ? this.level.coverNear(u.x, u.z).length > 0 : false;
      u.inCover = cover;
      u.crouch += ((cover || (u.team === 1 && u.state === 'combat' && this.level.coverNear(u.x, u.z).length > 0 && !u.moving) ? 1 : 0) - u.crouch) * Math.min(1, dt * 9);
      u.recoil = Math.max(0, u.recoil - dt * 9); u.hit = Math.max(0, u.hit - dt * 5); u.throwT = Math.max(0, u.throwT - dt * 2.4); u.barT = Math.max(0, u.barT - dt); u.muzzleT -= dt;
      const p = u.pose; p.phase = u.phase; p.move = u.moveBlend; p.crouch = u.crouch; p.recoil = u.recoil; p.stun = u.stun > 0 ? Math.min(1, u.stun) : 0;
      p.kick = u.action ? Math.max(0, 1 - u.action.t / 0.5) : 0; p.throwT = u.throwT; p.dead = u.alive ? 0 : Math.min(1, u.deathT / 0.55); p.t = this.time + u.id; p.hit = u.hit;
      poseRig(u.rig, p);
      u.rig.flash.visible = u.muzzleT > 0; if (u.muzzleT > 0) u.rig.flash.scale.setScalar(0.45 + rnd() * 0.4);
      // overhead bits
      if (cam) u.bar.quaternion.copy(cam.quaternion);
      const showBar = u.alive && (u.team === 0 || (u.barT > 0 && spotted));
      u.bar.visible = showBar; if (showBar) { const r = Math.max(0.001, u.hp / u.maxHp); u.barFg.scale.x = r; u.barFg.position.x = -(1 - r) / 2; }
      u.mark.visible = u.team === 1 && u.alive && u.state !== 'idle' && seen; if (u.mark.visible) (u.mark.material as THREE.SpriteMaterial).map = this.markS[u.state === 'combat' ? 1 : 0];
      // operator gear
      const g = u.gear;
      if (g && u.alive) {
        const my = this.muzzleY(u), sx = u.x + Math.sin(u.ang) * 0.5, sz = u.z + Math.cos(u.ang) * 0.5;
        g.spot.position.set(sx, my, sz); g.spot.target.position.set(sx + Math.sin(u.ang) * 7, 0, sz + Math.cos(u.ang) * 7);
        g.spot.intensity = u.stun > 0 ? 25 : 95;
        g.cone.position.set(sx, my, sz); g.cone.rotation.set(0.19, u.ang, 0, 'YXZ');
        const mx = u.x + Math.sin(u.ang) * this.reach, mz = u.z + Math.cos(u.ang) * this.reach;
        let len = this.level.rayLen(mx, mz, u.ang, 20);
        for (const e of this.enemies) { if (!e.alive || !this.cellVisible(e.x, e.z)) continue; const dx = e.x - mx, dz = e.z - mz, f = dx * Math.sin(u.ang) + dz * Math.cos(u.ang); if (f > 0.5 && f < len) { const per = Math.abs(dx * Math.cos(u.ang) - dz * Math.sin(u.ang)); if (per < 0.42) len = f; } }
        g.laser.position.set(mx, my, mz); g.laser.rotation.set(0, u.ang, 0); g.laser.scale.z = len; g.laser.visible = u.stun <= 0;
        g.dot.position.set(mx + Math.sin(u.ang) * len, my, mz + Math.cos(u.ang) * len); g.dot.visible = u.stun <= 0;
      }
    }
    if (init) for (const u of this.units) u.rig.root.updateMatrixWorld(true);
  }

  private silMat = new THREE.MeshBasicMaterial({ color: 0x07090c });
  /** Unspotted hostiles in explored areas render as dark silhouettes. */
  private silhouette(u: Unit, on: boolean) {
    const key = on ? 1 : 0; if ((u.rig.root.userData.sil ?? 0) === key) return; u.rig.root.userData.sil = key;
    u.rig.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = on ? this.silMat : m.userData.mat; });
    u.rig.flash.visible = false;
  }
  /** Bring downed operators back (rewarded-ad continue). */
  revive() {
    for (const o of this.ops) if (!o.alive) {
      o.alive = true; o.hp = o.maxHp * 0.7; o.deathT = 0; o.stun = 0; o.path = []; o.goal = null; o.target = null;
      if (o.gear) { o.gear.cone.visible = true; o.gear.laser.visible = true; o.gear.dot.visible = true; }
    }
    this.over = null; this.sel = this.ops.filter((o) => o.alive); this.flashes = Math.max(this.flashes, 2);
    for (const e of this.enemies) if (e.alive) { e.state = 'idle'; e.target = null; e.spot = 0; }
    this.radio('Squad reinforced. Back in the fight.', 'good', 'CMD');
  }
  get hostilesLeft() { return this.enemies.filter((e) => e.alive).length; }
}
