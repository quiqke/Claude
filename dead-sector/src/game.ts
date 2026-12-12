import * as THREE from 'three';
import { Level, buildLevel, N, C, Cell, cellOf, Barrel, Spot } from './level';
import { Horde, Zombie, ZT } from './horde';
import { FX } from './fx';
import { buildSoldier, Marine, Weapon } from './player';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { HordeAssets } from './horde';
import { rifle, shotgun, rb } from './weapons';
import { sfx } from './audio';
import * as T from './textures';
import { cutU } from './cutaway';

const rnd = Math.random;
export const WEAP: Record<Weapon, { name: string; rate: number; dmg: number; spread: number; kb: number; pellets: number; range: number }> = {
  pistols: { name: 'DUAL PISTOLS', rate: 0.15, dmg: 21, spread: 0.05, kb: 2.2, pellets: 1, range: 30 },
  rifle: { name: 'ASSAULT RIFLE', rate: 0.078, dmg: 17, spread: 0.075, kb: 2.6, pellets: 1, range: 34 },
  shotgun: { name: 'PUMP SHOTGUN', rate: 0.75, dmg: 14, spread: 0.36, kb: 6, pellets: 9, range: 17 },
};
interface Pickup { kind: Spot['kind']; x: number; z: number; v: number; mesh: THREE.Object3D; t: number; alive: boolean; pull: number }

class Decals {
  ims: THREE.InstancedMesh[] = []; n = [0, 0]; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private c = new THREE.Color();
  constructor(scene: THREE.Scene, cap: number) {
    for (const k of [0, 1] as const) {
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T.splatTex(k), transparent: true, depthWrite: false, roughness: 0.18, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), cap);
      im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.renderOrder = 1; im.setColorAt(0, this.c); scene.add(im); this.ims.push(im);
    }
  }
  add(x: number, z: number, size: number, color: number, kind: 0 | 1 = 0, ang = rnd() * 6.28) {
    const im = this.ims[kind], cap = im.instanceMatrix.count, i = this.n[kind] % cap;
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
    this.m.compose(new THREE.Vector3(x, 0.02 + (i % 64) * 0.0006, z), this.q, new THREE.Vector3(size * (0.8 + rnd() * 0.4), 1, size * (kind ? 0.5 : 0.8 + rnd() * 0.4)));
    im.setMatrixAt(i, this.m); im.setColorAt(i, this.c.setHex(color).multiplyScalar(0.8 + rnd() * 0.3));
    this.n[kind]++; im.count = Math.min(cap, this.n[kind]); im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

export class Game {
  level: Level; horde: Horde; fx: FX; decals: Decals; rig: Marine;
  p = { x: 0, z: 0, vx: 0, vz: 0, aim: 0, hp: 100, armor: 0, alive: true, deathT: 0, phase: 0, recoil: 0, hit: 0, hand: 0, cd: 0, invuln: 0 };
  weapon: Weapon = 'pistols'; has: Record<Weapon, boolean> = { pistols: true, rifle: false, shotgun: false }; ammo = { rifle: 0, shotgun: 0 };
  inp = { mx: 0, mz: 0, aim: 0, firing: false };
  stats = { kills: 0, cash: 0, shots: 0, hits: 0, time: 0, secrets: 0 };
  sector = 0; secActive = false; secKills = 0; spawned = 0; spawnT = 0; padT = 0; padOpen = false;
  over: null | 'win' | 'dead' = null; paused = false; shake = 0; time = 0;
  pickups: Pickup[] = [];
  onMsg: (t: string, kind?: 'info' | 'warn' | 'good' | 'big') => void = () => {};
  onEnd: (win: boolean) => void = () => {};
  onDamage: (a: number) => void = () => {};
  flashlight: THREE.SpotLight; laser: THREE.Mesh; fill: THREE.PointLight;
  private lightPool: { l: THREE.PointLight; f: number; fade: number }[] = [];
  private lpT = 0; private flowT = 0; private pickMesh: Record<string, () => THREE.Object3D>;
  private v = new THREE.Vector3(); private barrelsQ: { t: number; b: Barrel }[] = [];
  maxAlive: number;

  constructor(public scene: THREE.Scene, low: boolean, assets: HordeAssets & { marine: GLTF }) {
    this.level = buildLevel(scene);
    this.horde = new Horde(scene, this.level, assets);
    this.maxAlive = low ? 42 : 72;
    this.fx = new FX(scene); this.decals = new Decals(scene, low ? 900 : 1600);
    this.rig = buildSoldier(assets.marine); scene.add(this.rig.root);
    this.p.x = this.level.spawn.x; this.p.z = this.level.spawn.z; this.p.aim = -Math.PI * 0.75;
    // flashlight + soft fill around the player
    this.flashlight = new THREE.SpotLight(0xeef6ff, 90, 30, 0.52, 0.45, 1.2); this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024); this.flashlight.shadow.bias = -0.0008; this.flashlight.shadow.camera.near = 0.5; this.flashlight.shadow.camera.far = 30;
    scene.add(this.flashlight, this.flashlight.target);
    this.fill = new THREE.PointLight(0xbfd6ff, 5, 11, 1.4); scene.add(this.fill);
    this.laser = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.2, 0.15), transparent: true, opacity: 0.7 })); scene.add(this.laser);
    for (let i = 0; i < (low ? 5 : 10); i++) { const l = new THREE.PointLight(0xcfe4ff, 0, 15, 1.5); scene.add(l); this.lightPool.push({ l, f: -1, fade: 0 }); }
    // pickup meshes
    const em = (c: number, k = 2.5) => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: k, roughness: 0.4 });
    const ring = (c: number) => { const r = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.5), transparent: true, opacity: 0.8 })); r.position.y = -0.55; return r; };
    this.pickMesh = {
      cash: () => { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const b = rb(0.5, 0.08, 0.26, em(0x5ad04a, 0.7), 0, k * 0.09, 0, 0.02); b.rotation.y = k * 0.3; g.add(b); const band = rb(0.08, 0.085, 0.27, em(0xffe080, 1.2), 0, k * 0.09, 0, 0.01); band.rotation.y = k * 0.3; g.add(band); } g.add(ring(0x7dff6a)); return g; },
      med: () => { const g = new THREE.Group(); g.add(rb(0.6, 0.35, 0.45, new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.35 }), 0, 0, 0, 0.06)); g.add(rb(0.2, 0.06, 0.08, new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 }), 0, 0.2, 0, 0.02)); const cr = em(0xff2020, 3); for (const [w, d] of [[0.3, 0.08], [0.08, 0.3]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), cr); m.position.y = 0.18; g.add(m); } g.add(ring(0xff4040)); return g; },
      ammo: () => { const g = new THREE.Group(); g.add(rb(0.65, 0.35, 0.4, new THREE.MeshStandardMaterial({ color: 0x4a5a2a, roughness: 0.45, metalness: 0.5 }), 0, 0, 0, 0.05)); g.add(rb(0.67, 0.06, 0.41, em(0xffc020, 1.2), 0, 0.06, 0, 0.02)); for (let k = 0; k < 5; k++) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xd8a840, metalness: 0.9, roughness: 0.3 })); sh.position.set(-0.2 + k * 0.1, 0.24, 0); g.add(sh); } g.add(ring(0xffc020)); return g; },
      armor: () => { const g = new THREE.Group(); g.add(rb(0.6, 0.7, 0.25, new THREE.MeshStandardMaterial({ color: 0x24406a, roughness: 0.4, metalness: 0.6 }), 0, 0, 0, 0.1)); g.add(rb(0.4, 0.35, 0.05, em(0x3a90ff, 1.2), 0, 0.05, 0.13, 0.04)); g.add(ring(0x3a90ff)); return g; },
      rifle: () => { const g = new THREE.Group(); const w = rifle().g; w.scale.setScalar(1.9); w.rotation.z = 0.25; g.add(w); g.add(ring(0xffb030)); return g; },
      shotgun: () => { const g = new THREE.Group(); const w = shotgun().g; w.scale.setScalar(1.9); w.rotation.z = 0.25; g.add(w); g.add(ring(0xff7030)); return g; },
    };
    for (const s of this.level.pickups) this.addPickup(s.kind, s.x, s.z, s.v ?? 0);
    // old carnage: dried blood trails and scorch marks across the facility
    for (let k = 0; k < 90; k++) { const x = 4 + rnd() * 112, z = 4 + rnd() * 112; if (this.level.blockedW(x, z)) continue; const sc = rnd() < 0.25; this.decals.add(x, z, sc ? 3 + rnd() * 2 : 1.2 + rnd() * 2.2, sc ? 0x060606 : rnd() < 0.85 ? 0x3a0204 : 0x2f5208, rnd() < 0.4 ? 1 : 0); }
    // sleeping hordes in every sector
    this.level.sectors.forEach((sec, si) => sec.idle.forEach((p) => { for (let k = 0; k < 3; k++) this.horde.spawn(this.pickType(si), p.x + (rnd() - 0.5) * 3, p.z + (rnd() - 0.5) * 3, false).spawnT = 1; }));
    this.horde.buildFlow(this.p.x, this.p.z);
  }

  private pickType(si: number): ZT { const m = this.level.sectors[si].mix, r = rnd(); return r < m[0] ? ZT.Walker : r < m[0] + m[1] ? ZT.Runner : ZT.Brute; }
  addPickup(kind: Spot['kind'], x: number, z: number, v = 0) {
    const mesh = this.pickMesh[kind](); mesh.position.set(x, 0.6, z); this.scene.add(mesh);
    this.pickups.push({ kind, x, z, v, mesh, t: rnd() * 6, alive: true, pull: 0 });
  }
  get curSector() { return this.level.sectors[Math.min(this.sector, this.level.sectors.length - 1)]; }

  // ------------------------------------------------------------ weapons
  switchWeapon(w: Weapon) { if (!this.has[w] || this.weapon === w) return; this.weapon = w; sfx.ui(); }
  cycle(dir: number) { const order: Weapon[] = ['pistols', 'rifle', 'shotgun']; let i = order.indexOf(this.weapon); for (let k = 0; k < 3; k++) { i = (i + dir + 3) % 3; if (this.has[order[i]]) { this.switchWeapon(order[i]); return; } } }
  private fire() {
    const w = WEAP[this.weapon], P = this.p;
    if (this.weapon !== 'pistols') { const a = this.ammo[this.weapon]; if (a <= 0) { sfx.empty(); this.switchWeapon('pistols'); this.onMsg('OUT OF AMMO', 'warn'); return; } this.ammo[this.weapon]--; }
    P.cd = w.rate; P.recoil = 1; this.stats.shots++;
    const mz = this.rig.muzzles[this.weapon][this.weapon === 'pistols' ? (P.hand ^= 1) : 0]; mz.getWorldPosition(this.v);
    const ox = this.v.x, oy = this.v.y, oz = this.v.z;
    for (let k = 0; k < w.pellets; k++) this.ray(ox, oy, oz, P.aim + (rnd() - 0.5) * w.spread, w, k === 0);
    this.rig.flash.visible = true; this.rig.flash.position.copy(this.rig.root.worldToLocal(this.v.set(ox, oy, oz))); this.rig.flash.scale.setScalar((this.weapon === 'shotgun' ? 1.6 : 0.9) * (0.7 + rnd() * 0.5));
    this.fx.light(ox, oy, oz, this.weapon === 'shotgun' ? 60 : 26, 0.06, 0xffc070);
    this.fx.chunk(P.x + Math.cos(P.aim) * 0.3, 1.6, P.z - Math.sin(P.aim) * 0.3, Math.cos(P.aim) * 3 + (rnd() - 0.5), 2.5 + rnd() * 1.5, -Math.sin(P.aim) * 3 + (rnd() - 0.5), this.weapon === 'shotgun' ? 0.09 : 0.055, this.weapon === 'shotgun' ? 0xc82a1a : 0xd8a840);
    this.shake = Math.min(0.9, this.shake + (this.weapon === 'shotgun' ? 0.32 : 0.06));
    if (this.weapon === 'shotgun') sfx.shotgun(); else if (this.weapon === 'rifle') sfx.rifle(); else sfx.pistol();
    sfx.shell();
    // gunfire wakes nearby sleepers
    for (const z of this.horde.list) if (z.alive && !z.awake && Math.hypot(z.x - P.x, z.z - P.z) < 20) z.awake = true;
  }
  private ray(ox: number, oy: number, oz: number, ang: number, w: (typeof WEAP)[Weapon], tracer: boolean) {
    const L = this.level, dx = Math.sin(ang), dz = Math.cos(ang);
    let ex = ox + dx * w.range, ez = oz + dz * w.range, hit: Zombie | null = null, wall = false;
    for (let d = 0.2; d < w.range; d += 0.3) {
      const x = ox + dx * d, z = oz + dz * d, cx = cellOf(x), cz = cellOf(z);
      if (L.blockedCell(cx, cz)) {
        const i = cz * N + cx; ex = x - dx * 0.15; ez = z - dz * 0.15; wall = true;
        const cr = L.crackAt.get(i); if (cr && cr.alive) this.damageCrack(cr, w.dmg);
        const b = L.barrelAt.get(i); if (b && b.alive) { b.hp -= w.dmg; if (b.hp <= 0) this.explode(b); }
        break;
      }
      let best: Zombie | null = null;
      this.horde.near(x, z, 1.2, (zz) => { if (zz.alive && !best && Math.hypot(zz.x - x, zz.z - z) < zz.r) best = zz; });
      if (best) { hit = best; ex = x; ez = z; break; }
    }
    if (tracer || w.pellets > 1) this.fx.tracer(ox, oy, oz, ex, 1.1, ez);
    if (hit) { this.stats.hits++; this.hurtZombie(hit, w.dmg, dx, dz, w.kb); }
    else if (wall) { this.fx.sparks(ex, 1.1, ez, 4, 4); if (rnd() < 0.4) this.fx.puff(ex, 1, ez, 1, 0.6, 0.25, 0.5, 0.4, 0.8); }
  }
  hurtZombie(z: Zombie, dmg: number, dx: number, dz: number, kb: number) {
    z.hp -= dmg; z.hit = 1; z.awake = true; z.kx += dx * kb * (z.type === ZT.Brute ? 0.3 : 1); z.kz += dz * kb * (z.type === ZT.Brute ? 0.3 : 1);
    const acid = z.type === ZT.Runner, r = acid ? 0.35 : 0.55, g = acid ? 0.75 : 0.03, b = acid ? 0.12 : 0.03;
    for (let k = 0; k < 3; k++) this.fx.smoke.spawn(z.x, 1.3, z.z, dx * 3 + (rnd() - 0.5) * 2, 0.5 + rnd(), dz * 3 + (rnd() - 0.5) * 2, 0.5 + rnd() * 0.3, 0.3, 0.9, 0.8, r, g, b, 3, 2);
    if (rnd() < 0.25) this.decals.add(z.x + dx * 1.2, z.z + dz * 1.2, 0.9, acid ? 0x3f6a08 : 0x4a0205, 1, Math.atan2(dx, dz) + Math.PI / 2);
    if (z.hp <= 0) this.killZombie(z, dx, dz, kb, -z.hp);
  }
  private killZombie(z: Zombie, dx: number, dz: number, kb: number, over: number) {
    this.horde.kill(z, dx, dz, 3 + kb * 1.4); this.stats.kills++;
    if (this.secActive) this.secKills++;
    const acid = z.type === ZT.Runner, col = acid ? 0x426e0a : 0x520307, s = z.scale;
    this.decals.add(z.x + dx * 0.8, z.z + dz * 0.8, 2.2 * s, col, 0); this.decals.add(z.x + dx * 1.8, z.z + dz * 1.8, 1.6 * s, col, 1, Math.atan2(dx, dz) + Math.PI / 2);
    const gibs = over > 25 || kb > 5 ? 9 : 3;
    for (let k = 0; k < gibs; k++) { const a = rnd() * 6.28, sp = 2 + rnd() * 5; this.fx.chunk(z.x, 1.2, z.z, dx * 3 + Math.cos(a) * sp, 3 + rnd() * 4, dz * 3 + Math.sin(a) * sp, 0.1 + rnd() * 0.14, acid ? 0x6a8a20 : rnd() < 0.5 ? 0x7a1010 : 0xa83a3a); }
    for (let k = 0; k < 8; k++) this.fx.smoke.spawn(z.x, 1.1, z.z, (rnd() - 0.5) * 4 + dx * 2, rnd() * 2, (rnd() - 0.5) * 4 + dz * 2, 0.6 + rnd() * 0.4, 0.4, 1.4, 0.85, acid ? 0.3 : 0.5, acid ? 0.6 : 0.02, 0.03, 4, 2);
    if (acid) { for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, rr = 0.5 + rnd() * 1.6; this.decals.add(z.x + Math.cos(a) * rr, z.z + Math.sin(a) * rr, 1.2 + rnd(), 0x4a8a0a, 0); } this.fx.light(z.x, 1, z.z, 30, 0.3, 0x80ff40); for (let k = 0; k < 16; k++) this.fx.spark.spawn(z.x, 1.2, z.z, (rnd() - 0.5) * 8, 2 + rnd() * 5, (rnd() - 0.5) * 8, 0.6, 0.12, 0.04, 1, 0.8, 3, 0.4, 10, 0.5); }
    sfx.squelch(z.x, z.z);
    // drops
    const r = rnd();
    if (r < 0.32) this.addPickup('cash', z.x, z.z, 10 + Math.floor(rnd() * 4) * 5);
    else if (r < 0.38) this.addPickup('med', z.x, z.z);
    else if (r < 0.48) this.addPickup('ammo', z.x, z.z);
    else if (r < 0.5) this.addPickup('armor', z.x, z.z);
    if (z.type === ZT.Brute) this.addPickup('cash', z.x + 0.6, z.z, 60);
  }
  private damageCrack(cr: { idx: number; hp: number; mesh: THREE.Mesh; alive: boolean }, dmg: number) {
    cr.hp -= dmg; const x = (cr.idx % N) * C + 1, z = Math.floor(cr.idx / N) * C + 1;
    this.fx.puff(x, 1.2, z, 1, 0.8, 0.3, 0.55, 0.6, 1);
    if (cr.hp > 0) return;
    cr.alive = false; this.level.cell[cr.idx] = Cell.Floor; this.scene.remove(cr.mesh);
    for (let k = 0; k < 14; k++) { const a = rnd() * 6.28; this.fx.chunk(x, 1 + rnd() * 1.5, z, Math.cos(a) * 4, 2 + rnd() * 4, Math.sin(a) * 4, 0.2 + rnd() * 0.25, 0x6a6e72); }
    this.fx.puff(x, 1, z, 10, 2.4, 0.5, 0.5, 2, 2.2); sfx.crumble(x, z); this.shake += 0.3;
    // the neighbouring crack cell of the same secret room collapses too
    for (const o of this.level.cracks) if (o.alive && Math.hypot((o.idx % N) - (cr.idx % N), Math.floor(o.idx / N) - Math.floor(cr.idx / N)) <= 1.01) this.damageCrack(o, 9999);
    if (!this.level.cracks.some((o) => o.alive && Math.hypot((o.idx % N) - (cr.idx % N), Math.floor(o.idx / N) - Math.floor(cr.idx / N)) < 3)) { this.stats.secrets++; this.onMsg('SECRET STASH FOUND!', 'good'); sfx.pickup('stash'); }
    this.horde.buildFlow(this.p.x, this.p.z);
  }
  explode(b: Barrel) {
    if (!b.alive) return; b.alive = false; b.g.visible = false; this.level.cell[b.idx] = Cell.Floor;
    const fx = this.fx; fx.fire(b.x, 0.8, b.z, 40, 2.4); fx.sparks(b.x, 0.8, b.z, 50, 11); fx.puff(b.x, 1, b.z, 18, 3, 0.55, 0.18, 3, 2.8); fx.ring(b.x, b.z, 6, 0.5, 4);
    fx.light(b.x, 2, b.z, 160, 0.5, 0xff8030);
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, s = 4 + rnd() * 6; fx.chunk(b.x, 0.8, b.z, Math.cos(a) * s, 5 + rnd() * 5, Math.sin(a) * s, 0.2 + rnd() * 0.15, i % 2 ? 0x8a1a10 : 0x2a2c30); }
    this.decals.add(b.x, b.z, 4.5, 0x050505, 0);
    sfx.explosion(b.x, b.z); this.shake += 0.9;
    const R = 5;
    for (const z of this.horde.list) { if (!z.alive) continue; const d = Math.hypot(z.x - b.x, z.z - b.z); if (d < R) { const k = 1 - d / R; this.hurtZombie(z, 200 * k + 20, (z.x - b.x) / (d || 1), (z.z - b.z) / (d || 1), 14 * k); } }
    const pd = Math.hypot(this.p.x - b.x, this.p.z - b.z); if (pd < 4.5) this.hurtPlayer(45 * (1 - pd / 4.5));
    for (const cr of this.level.cracks) if (cr.alive && Math.hypot((cr.idx % N) * C + 1 - b.x, Math.floor(cr.idx / N) * C + 1 - b.z) < 6.5) this.damageCrack(cr, 400);
    for (const o of this.level.barrels) if (o.alive && Math.hypot(o.x - b.x, o.z - b.z) < 6) this.barrelsQ.push({ t: 0.15 + rnd() * 0.2, b: o });
    this.horde.buildFlow(this.p.x, this.p.z);
  }
  hurtPlayer(d: number) {
    const P = this.p; if (!P.alive || P.invuln > 0) return;
    if (P.armor > 0) { const a = Math.min(P.armor, d * 0.6); P.armor -= a; d -= a; }
    P.hp -= d; P.hit = 1; this.shake += 0.25; this.onDamage(Math.min(1, d / 25)); sfx.hurt();
    if (P.hp <= 0) { P.hp = 0; P.alive = false; P.deathT = 0; this.over = 'dead'; sfx.stinger(false); setTimeout(() => this.onEnd(false), 1500); }
  }
  private spits: { m: THREE.Mesh; x: number; y: number; z: number; vx: number; vy: number; vz: number }[] = [];
  private spitPool: THREE.Mesh[] = [];
  losTo(x: number, z: number) { const P = this.p, d = Math.hypot(P.x - x, P.z - z); for (let k = 0.8; k < d; k += 0.5) if (this.level.blockedW(x + ((P.x - x) / d) * k, z + ((P.z - z) / d) * k)) return false; return true; }
  private spit(z: Zombie) {
    const P = this.p, ox = z.x + Math.sin(z.ang) * 0.5, oz = z.z + Math.cos(z.ang) * 0.5, oy = 1.9 * z.scale * 0.85;
    const d = Math.hypot(P.x - ox, P.z - oz), T = 0.35 + d / 14, tx = P.x + P.vx * T * 0.5, tz = P.z + P.vz * T * 0.5;
    const m = this.spitPool.pop() ?? new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 4.5, 0.5) }));
    m.visible = true; this.scene.add(m);
    this.spits.push({ m, x: ox, y: oy, z: oz, vx: (tx - ox) / T, vy: (1.1 - oy) / T + 0.5 * 14 * T, vz: (tz - oz) / T });
    sfx.screech(z.x, z.z);
  }
  private updateSpits(dt: number) {
    const P = this.p;
    for (let i = this.spits.length - 1; i >= 0; i--) {
      const s = this.spits[i]; s.vy -= 14 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.m.position.set(s.x, s.y, s.z);
      if (rnd() < 0.6) this.fx.smoke.spawn(s.x, s.y, s.z, 0, 0.3, 0, 0.5, 0.2, 0.6, 0.6, 0.35, 1.0, 0.15, 0, 1);
      const hitP = P.alive && Math.hypot(P.x - s.x, P.z - s.z) < 0.9 && s.y < 2.4, ground = s.y <= 0.1 || this.level.blockedW(s.x, s.z);
      if (hitP || ground) {
        if (hitP) { this.hurtPlayer(9); this.onMsg('ACID!', 'warn'); }
        this.decals.add(s.x, s.z, 1.6, 0x3f7a08, 0); this.fx.puff(s.x, 0.3, s.z, 4, 1, 0.4, 0.45, 1, 1.2);
        for (let k = 0; k < 6; k++) this.fx.smoke.spawn(s.x, 0.3, s.z, (rnd() - 0.5) * 4, 2 + rnd() * 2, (rnd() - 0.5) * 4, 0.6, 0.2, 0.5, 0.9, 0.4, 1.2, 0.15, 6, 1);
        this.scene.remove(s.m); this.spitPool.push(s.m); this.spits.splice(i, 1);
      }
    }
  }
  revive() { const P = this.p; P.alive = true; P.hp = 100; P.armor = Math.max(P.armor, 50); P.invuln = 3; this.over = null; for (const z of this.horde.list) if (z.alive && Math.hypot(z.x - P.x, z.z - P.z) < 7) this.hurtZombie(z, 999, (z.x - P.x) / 7, (z.z - P.z) / 7, 8); this.onMsg('BACK IN THE FIGHT', 'good'); }

  // ------------------------------------------------------------ main update
  update(dt: number) {
    if (this.paused) return;
    this.time += dt;
    const P = this.p, L = this.level;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (!this.over || this.over === 'win') this.stats.time += this.over ? 0 : dt;
    // player
    P.cd -= dt; P.recoil = Math.max(0, P.recoil - dt * 10); P.hit = Math.max(0, P.hit - dt * 4); P.invuln -= dt;
    if (P.alive && !this.over) {
      const sp = 7.2, ml = Math.hypot(this.inp.mx, this.inp.mz), mx = ml > 1 ? this.inp.mx / ml : this.inp.mx, mz = ml > 1 ? this.inp.mz / ml : this.inp.mz;
      P.vx += (mx * sp - P.vx) * Math.min(1, dt * 12); P.vz += (mz * sp - P.vz) * Math.min(1, dt * 12);
      P.x += P.vx * dt; P.z += P.vz * dt; this.collidePlayer();
      P.phase += dt * Math.hypot(P.vx, P.vz) * 1.6;
      P.aim = this.inp.aim;
      if (this.inp.firing && P.cd <= 0) this.fire();
    } else if (!P.alive) P.deathT += dt;
    // horde
    this.flowT -= dt; if (this.flowT <= 0) { this.flowT = 0.25; this.horde.buildFlow(P.x, P.z); }
    this.horde.update(dt, P.x, P.z, {
      attack: (z) => { if (P.alive && !this.over) { this.hurtPlayer(z.dmg); sfx.growl(z.x, z.z, false); this.fx.sparks(P.x, 1.4, P.z, 3, 3, 1, 0.2, 0.15); } },
      slam: (z) => {
        const fx = z.x + Math.sin(z.ang) * 1.6, fz = z.z + Math.cos(z.ang) * 1.6;
        this.fx.ring(fx, fz, 4.2, 0.45, 3); this.fx.puff(fx, 0.3, fz, 8, 1.8, 0.45, 0.4, 2.5, 1.4); for (let k = 0; k < 8; k++) { const a = rnd() * 6.28; this.fx.chunk(fx, 0.3, fz, Math.cos(a) * 4, 3 + rnd() * 3, Math.sin(a) * 4, 0.12 + rnd() * 0.1, 0x4a4e52); }
        sfx.explosion(fx, fz); sfx.growl(z.x, z.z, true); const d = Math.hypot(P.x - fx, P.z - fz); this.shake += d < 10 ? 0.6 : 0.2;
        if (d < 2.9 && P.alive && !this.over) { this.hurtPlayer(z.dmg); P.vx += (P.x - fx) / (d || 1) * 9; P.vz += (P.z - fz) / (d || 1) * 9; }
      },
      spit: (z) => this.spit(z),
      los: (x, z) => this.losTo(x, z),
    });
    this.updateSpits(dt);
    for (const z of this.horde.list) {
      if (!z.alive) continue;
      if (!z.awake && Math.hypot(z.x - P.x, z.z - P.z) < 13) { z.awake = true; sfx.growl(z.x, z.z); }
      z.growlT -= dt; if (z.awake && z.growlT <= 0) { z.growlT = 3 + rnd() * 7; if (Math.hypot(z.x - P.x, z.z - P.z) < 18) { if (z.type === ZT.Runner) sfx.screech(z.x, z.z); else sfx.growl(z.x, z.z, z.type === ZT.Brute); } }
      const dx = z.x - P.x, dz = z.z - P.z, d = Math.hypot(dx, dz), rr = z.r + 0.45;
      if (d < rr && d > 1e-3 && P.alive) { const k = (rr - d) / d * 0.5; z.x += dx * k; z.z += dz * k; P.x -= dx * k * 0.6; P.z -= dz * k * 0.6; }
    }
    // barrels chain
    for (let i = this.barrelsQ.length - 1; i >= 0; i--) { const q = this.barrelsQ[i]; q.t -= dt; if (q.t <= 0) { this.barrelsQ.splice(i, 1); this.explode(q.b); } }
    this.updateSectors(dt); this.updatePickups(dt);
    L.update(dt, this.time); this.fx.update(dt);
    sfx.intensity = Math.min(1, this.horde.list.filter((z) => z.alive && z.awake).length / 25);
  }
  private collidePlayer() {
    const P = this.p, L = this.level, r = 0.5;
    for (let k = 0; k < 2; k++) for (let iz = Math.floor((P.z - r) / C); iz <= Math.floor((P.z + r) / C); iz++) for (let ix = Math.floor((P.x - r) / C); ix <= Math.floor((P.x + r) / C); ix++) {
      if (!L.blockedCell(ix, iz)) continue;
      const cx = Math.max(ix * C, Math.min(ix * C + C, P.x)), cz = Math.max(iz * C, Math.min(iz * C + C, P.z)); const dx = P.x - cx, dz = P.z - cz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) { P.x += (dx / d) * (r - d); P.z += (dz / d) * (r - d); }
    }
  }
  private inRect(r: [number, number, number, number], x: number, z: number) { return x >= r[0] * C && x <= (r[2] + 1) * C && z >= r[1] * C && z <= (r[3] + 1) * C; }
  private updateSectors(dt: number) {
    const L = this.level, secs = L.sectors, P = this.p;
    if (this.sector >= secs.length) return;
    const s = secs[this.sector];
    if (!this.secActive && this.inRect(s.rect, P.x, P.z)) {
      this.secActive = true; this.secKills = 0; this.spawned = 0; this.spawnT = 1.5;
      this.onMsg(`SECTOR ${this.sector + 1}: ${s.name} — CLEAR ${s.quota} HOSTILES`, 'big');
      for (const z of this.horde.list) if (z.alive && this.inRect(s.rect, z.x, z.z)) z.awake = true;
    }
    if (!this.secActive) return;
    const done = this.secKills >= s.quota;
    if (!done) {
      this.spawnT -= dt;
      if (this.spawnT <= 0 && this.spawned < s.quota + 8 && this.horde.aliveCount < this.maxAlive) {
        this.spawnT = Math.max(0.25, 1.1 - this.sector * 0.15) * (0.6 + rnd() * 0.8);
        const vents = s.vents.filter((v) => Math.hypot(v.x - P.x, v.z - P.z) > 7);
        const v = vents[Math.floor(rnd() * vents.length)] ?? s.vents[0];
        const burst = 1 + (rnd() < 0.35 ? 2 : 0);
        for (let k = 0; k < burst; k++) { const z = this.horde.spawn(this.pickType(this.sector), v.x + (rnd() - 0.5) * 1.2, v.z + (rnd() - 0.5) * 1.2, true); this.spawned++; if (z.type === ZT.Runner) sfx.screech(v.x, v.z); }
        this.fx.puff(v.x, 0.4, v.z, 4, 1.5, 0.4, 0.3, 1.2, 1.4);
      }
      // keep pressure: if sleepers are all gone and spawns ran out, let vents continue
      if (this.spawned >= s.quota + 8 && this.horde.aliveCount === 0 && this.secKills < s.quota) this.spawned = this.secKills;
      return;
    }
    if (s.door >= 0) {
      const d = L.doors[s.door];
      if (!d.open) { L.openDoor(d); sfx.door(); this.onMsg(`SECTOR CLEAR — BLAST DOOR ${s.door + 1} OPEN`, 'good'); this.horde.buildFlow(P.x, P.z); this.stats.cash += 100; }
      this.sector++; this.secActive = false;
      return;
    }
    // final sector: extraction pad
    if (!this.padOpen) { this.padOpen = true; this.onMsg('AREA SECURE — REACH THE EXTRACTION ELEVATOR', 'big'); sfx.door(); }
    if (Math.hypot(P.x - L.pad.x, P.z - L.pad.z) < 2.6 && P.alive && !this.over) {
      this.padT += dt;
      if (this.padT >= 3) { this.over = 'win'; sfx.stinger(true); setTimeout(() => this.onEnd(true), 900); }
    } else this.padT = Math.max(0, this.padT - dt);
  }
  private updatePickups(dt: number) {
    const P = this.p;
    for (const k of this.pickups) {
      if (!k.alive) continue;
      k.t += dt; const dx = P.x - k.x, dz = P.z - k.z, d = Math.hypot(dx, dz);
      const weaponPk = k.kind === 'rifle' || k.kind === 'shotgun';
      if (P.alive && !weaponPk && d < 4.5) { k.pull = Math.min(18, k.pull + dt * 30); k.x += (dx / d) * k.pull * dt; k.z += (dz / d) * k.pull * dt; }
      k.mesh.position.set(k.x, 0.65 + Math.sin(k.t * 3) * 0.12, k.z); k.mesh.rotation.y = k.t * 2;
      if (P.alive && d < (weaponPk ? 1.6 : 1.0)) this.collect(k);
    }
    if (this.pickups.length > 120) this.pickups = this.pickups.filter((k) => k.alive);
  }
  private collect(k: Pickup) {
    const P = this.p;
    if (k.kind === 'med' && P.hp >= 100) return;
    if (k.kind === 'armor' && P.armor >= 100) return;
    k.alive = false; this.scene.remove(k.mesh); sfx.pickup(k.kind);
    switch (k.kind) {
      case 'cash': this.stats.cash += k.v || 10; break;
      case 'med': P.hp = Math.min(100, P.hp + 35); this.onMsg('+35 HEALTH', 'good'); break;
      case 'armor': P.armor = Math.min(100, P.armor + 50); this.onMsg('+50 ARMOR', 'good'); break;
      case 'ammo': this.ammo.rifle += this.has.rifle ? 90 : 30; this.ammo.shotgun += this.has.shotgun ? 12 : 4; this.onMsg('AMMO', 'good'); break;
      case 'rifle': this.has.rifle = true; this.ammo.rifle += 180; this.weapon = 'rifle'; this.onMsg('ASSAULT RIFLE ACQUIRED [2]', 'big'); break;
      case 'shotgun': this.has.shotgun = true; this.ammo.shotgun += 28; this.weapon = 'shotgun'; this.onMsg('PUMP SHOTGUN ACQUIRED [3]', 'big'); break;
    }
  }

  // ------------------------------------------------------------ visuals each frame
  sync(dt: number, camDir: THREE.Vector2) {
    const P = this.p, r = this.rig;
    r.root.position.set(P.x, 0, P.z); r.root.rotation.y = P.aim;
    const spd = P.alive ? Math.hypot(P.vx, P.vz) : 0, rel = Math.atan2(P.vx, P.vz) - P.aim;
    r.update(dt, this.weapon, spd, rel, P.recoil, P.alive ? 0 : Math.min(1, P.deathT * 2), P.hit, P.phase);
    if (P.recoil < 0.6) r.flash.visible = false;
    r.root.updateMatrixWorld(true);
    // flashlight from the shoulder lamp
    r.muzzles[this.weapon][0].getWorldPosition(this.v);
    const ax = Math.sin(P.aim), az = Math.cos(P.aim);
    this.flashlight.position.copy(this.v).addScaledVector(new THREE.Vector3(ax, 0, az), -0.25); this.flashlight.target.position.set(P.x + ax * 9, 0, P.z + az * 9); this.flashlight.intensity = P.alive ? 90 : 0;
    this.fill.position.set(P.x, 3.2, P.z);
    // laser sight
    const mz = r.muzzles[this.weapon][0]; mz.getWorldPosition(this.v);
    let len = 26; const L = this.level;
    for (let d = 0.5; d < 26; d += 0.4) { const x = this.v.x + ax * d, z = this.v.z + az * d; if (L.blockedW(x, z)) { len = d; break; } let hit = false; this.horde.near(x, z, 1, (zz) => { if (zz.alive && Math.hypot(zz.x - x, zz.z - z) < zz.r) hit = true; }); if (hit) { len = d; break; } }
    this.laser.position.copy(this.v); this.laser.rotation.set(0, P.aim, 0); this.laser.scale.z = len; this.laser.visible = P.alive;
    // fixture light pool: nearest fixtures get real lights
    this.lpT -= dt;
    if (this.lpT <= 0) {
      this.lpT = 0.3;
      const fx = this.level.fixtures.map((f, i) => ({ i, d: Math.hypot(f.x - P.x, f.z - P.z) })).sort((a, b) => a.d - b.d).slice(0, this.lightPool.length).map((o) => o.i);
      const free = this.lightPool.filter((l) => !fx.includes(l.f));
      for (const fi of fx) if (!this.lightPool.some((l) => l.f === fi)) { const l = free.shift(); if (!l) break; const f = this.level.fixtures[fi]; l.f = fi; l.fade = 0; l.l.position.set(f.x, f.y, f.z); l.l.color.setHex(f.color); }
    }
    for (const l of this.lightPool) { l.fade = Math.min(1, l.fade + dt * 2.5); l.l.intensity = l.f >= 0 ? this.level.fixtures[l.f].i * l.fade : 0; }
    this.horde.render(dt, P.x, P.z);
    cutU.uPlayer.value.set(P.x, 0, P.z); cutU.uCamDir.value.copy(camDir);
  }
}
