import * as THREE from 'three';
import { Level, N, C } from './level';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Walker = STALKER (hunched lunger), Runner = SPITTER (acid sacs, ranged), Brute = BRUTE (armored tank). */
export const enum ZT { Walker = 0, Runner = 1, Brute = 2 }
export interface Zombie {
  id: number; type: ZT; x: number; z: number; vx: number; vz: number; kx: number; kz: number; ang: number;
  hp: number; maxHp: number; speed: number; r: number; scale: number; dmg: number;
  awake: boolean; alive: boolean; atk: number; atkT: number; slamT: number; spitT: number; phase: number; hit: number; deathT: number; fall: number; fallDir: number; y: number; vy: number;
  tint: THREE.Color; spawnT: number; growlT: number; vis: ZV | null;
}
interface ZV { obj: THREE.Object3D; mixer: THREE.AnimationMixer; acts: Record<string, THREE.AnimationAction>; cur: string; mats: THREE.MeshStandardMaterial[]; type: ZT; acc: number }
export interface HordeAssets { mutant: GLTF; blob: GLTF }
const STATS = [
  { hp: 55, speed: 3.2, r: 0.55, scale: 1.08, dmg: 8 },
  { hp: 70, speed: 2.4, r: 0.6, scale: 1.05, dmg: 7 },
  { hp: 360, speed: 2.6, r: 1.0, scale: 1.6, dmg: 22 },
];
export interface HordeCB { attack(z: Zombie): void; slam(z: Zombie): void; spit(z: Zombie): void; los(x: number, z: number): boolean }

export class Horde {
  list: Zombie[] = [];
  private nextId = 1;
  flow = new Uint16Array(N * N);
  private hash = new Map<number, Zombie[]>();
  private pool: ZV[][] = [[], [], []];
  private tmpl: { scene: THREE.Object3D; clips: THREE.AnimationClip[]; scale: number; tint: THREE.Color; emis: THREE.Color }[];
  corpseCap = 45;

  constructor(private scene: THREE.Scene, private L: Level, A: HordeAssets) {
    const h = (o: THREE.Object3D) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o, true); return b.max.y - b.min.y || 1; };
    const mh = h(A.mutant.scene), bh = h(A.blob.scene);
    this.tmpl = [
      { scene: A.mutant.scene, clips: A.mutant.animations, scale: 2.4 / mh, tint: new THREE.Color(0.26, 0.3, 0.24), emis: new THREE.Color(0.015, 0.03, 0.005) },
      { scene: A.blob.scene, clips: A.blob.animations, scale: 1.7 / bh, tint: new THREE.Color(0.4, 0.7, 0.3), emis: new THREE.Color(0.05, 0.3, 0.02) },
      { scene: A.mutant.scene, clips: A.mutant.animations, scale: 2.4 / mh, tint: new THREE.Color(0.42, 0.16, 0.12), emis: new THREE.Color(0.06, 0.005, 0.0) },
    ];
  }
  private acquire(t: ZT): ZV {
    const p = this.pool[t].pop(); if (p) { p.obj.visible = true; for (const a of Object.values(p.acts)) a.stop(); p.cur = ''; this.scene.add(p.obj); return p; }
    const T = this.tmpl[t], obj = skClone(T.scene); const mats: THREE.MeshStandardMaterial[] = [];
    obj.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; const mat = (m.material as THREE.MeshStandardMaterial).clone(); mat.color.multiply(T.tint); mat.emissive = T.emis.clone(); mat.roughness = 0.55; mat.metalness = 0.15; m.material = mat; mats.push(mat); });
    const holder = new THREE.Group(); holder.add(obj); obj.scale.setScalar(T.scale);
    const mixer = new THREE.AnimationMixer(obj), acts: Record<string, THREE.AnimationAction> = {};
    for (const c of T.clips) acts[c.name] = mixer.clipAction(c);
    for (const n of ['Death', 'Punch', 'Headbutt', 'HitReact']) if (acts[n]) { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
    this.scene.add(holder);
    return { obj: holder, mixer, acts, cur: '', mats, type: t, acc: 0 };
  }
  private release(v: ZV) { this.scene.remove(v.obj); this.pool[v.type].push(v); }
  private play(v: ZV, name: string, fade = 0.2, restart = false) {
    const a = v.acts[name]; if (!a) return; if (v.cur === name && !restart) return;
    const prev = v.acts[v.cur]; a.reset(); a.setEffectiveWeight(1); a.play(); if (prev && prev !== a) a.crossFadeFrom(prev, fade, false); v.cur = name;
  }

  spawn(type: ZT, x: number, z: number, awake: boolean): Zombie {
    const st = STATS[type], v = 0.85 + Math.random() * 0.25;
    const zz: Zombie = {
      id: this.nextId++, type, x, z, vx: 0, vz: 0, kx: 0, kz: 0, ang: Math.random() * 6.28, hp: st.hp, maxHp: st.hp, speed: st.speed * (0.85 + Math.random() * 0.3),
      r: st.r, scale: st.scale * (0.93 + Math.random() * 0.14), dmg: st.dmg, awake, alive: true, atk: 0, atkT: 0, slamT: 0, spitT: 1 + Math.random() * 2, phase: Math.random() * 6, hit: 0, deathT: 0, fall: 0, fallDir: 1, y: 0, vy: 0,
      tint: new THREE.Color(v, v * (0.95 + Math.random() * 0.1), v), spawnT: 0, growlT: 2 + Math.random() * 6, vis: null,
    };
    zz.vis = this.acquire(type);
    this.list.push(zz); return zz;
  }
  get aliveCount() { let n = 0; for (const z of this.list) if (z.alive) n++; return n; }

  buildFlow(px: number, pz: number) {
    const L = this.L, f = this.flow; f.fill(65535);
    const s = Math.floor(pz / C) * N + Math.floor(px / C); if (L.blockedCell(s % N, (s / N) | 0)) return;
    const q = new Int32Array(N * N); let h = 0, t = 0; q[t++] = s; f[s] = 0;
    while (h < t) {
      const c = q[h++], cx = c % N, cz = (c / N) | 0, d = f[c] + 1;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), nz = cz + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; const ni = nz * N + nx;
        if (f[ni] !== 65535 || L.blockedCell(nx, nz)) continue; f[ni] = d; q[t++] = ni;
      }
    }
  }
  rebuildHash() {
    this.hash.clear();
    for (const z of this.list) { if (!z.alive) continue; const k = (Math.floor(z.x / 2) << 8) | Math.floor(z.z / 2); let a = this.hash.get(k); if (!a) this.hash.set(k, (a = [])); a.push(z); }
  }
  near(x: number, z: number, r: number, fn: (z: Zombie) => void) {
    const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.hash.get((i << 8) | j); if (a) for (const zz of a) fn(zz); }
  }

  update(dt: number, px: number, pz: number, cb: HordeCB) {
    const L = this.L;
    this.rebuildHash();
    for (const z of this.list) {
      if (!z.alive) { this.updateCorpse(z, dt); continue; }
      z.hit = Math.max(0, z.hit - dt * 6); z.atkT -= dt; z.spitT -= dt; z.spawnT = Math.min(1, z.spawnT + dt * 2);
      const dx = px - z.x, dz = pz - z.z, d = Math.hypot(dx, dz) || 1e-3;
      let wx = 0, wz = 0;
      if (z.awake) {
        if (d < 5.5) { wx = dx / d; wz = dz / d; }
        else {
          const cx = Math.floor(z.x / C), cz = Math.floor(z.z / C), here = this.flow[cz * N + cx];
          let best = here, bx = 0, bz = 0;
          for (let k = 0; k < 8; k++) {
            const ox = [1, -1, 0, 0, 1, 1, -1, -1][k], oz = [0, 0, 1, -1, 1, -1, 1, -1][k];
            const nx = cx + ox, nz = cz + oz; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
            if (k >= 4 && (L.blockedCell(cx + ox, cz) || L.blockedCell(cx, cz + oz))) continue;
            const v = this.flow[nz * N + nx]; if (v < best) { best = v; bx = ox; bz = oz; }
          }
          if (best < here && best !== 65535) { const tx = (cx + bx + 0.5) * C - z.x, tz = (cz + bz + 0.5) * C - z.z, l = Math.hypot(tx, tz) || 1; wx = tx / l; wz = tz / l; }
          else if (here === 65535) { wx = Math.sin(z.phase * 0.3); wz = Math.cos(z.phase * 0.23); }
          else { wx = dx / d; wz = dz / d; }
        }
        // spitter: keep range and lob acid
        if (z.type === ZT.Runner && d < 13) {
          if (d < 8 && d > 2.2) { wx *= 0.15; wz *= 0.15; }
          if (z.spitT <= 0 && d > 3 && cb.los(z.x, z.z)) { z.spitT = 2.2 + Math.random() * 1.6; z.atk = 1; cb.spit(z); }
        }
      } else { wx = Math.sin(z.phase * 0.21 + z.id) * 0.25; wz = Math.cos(z.phase * 0.17 + z.id) * 0.25; }
      let sp = z.awake ? z.speed : 0.6;
      if (z.awake && z.type === ZT.Walker) sp *= d < 7 ? 1.75 : 0.85 + 0.3 * Math.abs(Math.sin(z.phase * 0.5)); // lunge
      const reach = z.r + (z.type === ZT.Brute ? 1.3 : 0.75);
      if (z.awake && d < reach) {
        wx = 0; wz = 0;
        if (z.atkT <= 0) {
          z.atk = 1;
          if (z.type === ZT.Brute) { z.atkT = 1.6; z.slamT = 0.5; } else { z.atkT = 0.85; cb.attack(z); }
        }
      }
      if (z.slamT > 0) { z.slamT -= dt; wx = wz = 0; if (z.slamT <= 0) cb.slam(z); }
      z.atk = Math.max(0, z.atk - dt * (z.type === ZT.Brute ? 1.6 : 2.6));
      z.vx += (wx * sp - z.vx) * Math.min(1, dt * 6); z.vz += (wz * sp - z.vz) * Math.min(1, dt * 6);
      this.near(z.x, z.z, 2, (o) => {
        if (o === z) return; const ox = z.x - o.x, oz = z.z - o.z, od = Math.hypot(ox, oz), rr = z.r + o.r;
        if (od < rr && od > 1e-4) { const k = ((rr - od) / od) * 0.5; z.x += ox * k; z.z += oz * k; }
      });
      z.x += (z.vx + z.kx) * dt; z.z += (z.vz + z.kz) * dt; z.kx *= Math.max(0, 1 - dt * 7); z.kz *= Math.max(0, 1 - dt * 7);
      this.collide(z);
      const mv = Math.hypot(z.vx, z.vz);
      z.phase += dt * (1.4 + mv * (z.type === ZT.Brute ? 1.3 : 2.1));
      if (mv > 0.2 || d < 13) { const want = d < 13 && z.awake ? Math.atan2(dx, dz) : Math.atan2(z.vx, z.vz); let a = want - z.ang; a = Math.atan2(Math.sin(a), Math.cos(a)); z.ang += a * Math.min(1, dt * 8); }
    }
  }
  private collide(z: Zombie) {
    const L = this.L, r = z.r * 0.8;
    for (let iz = Math.floor((z.z - r) / C); iz <= Math.floor((z.z + r) / C); iz++) for (let ix = Math.floor((z.x - r) / C); ix <= Math.floor((z.x + r) / C); ix++) {
      if (!L.blockedCell(ix, iz)) continue;
      const cx = Math.max(ix * C, Math.min(ix * C + C, z.x)), cz = Math.max(iz * C, Math.min(iz * C + C, z.z)); const dx = z.x - cx, dz = z.z - cz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-4) { z.x += (dx / d) * (r - d); z.z += (dz / d) * (r - d); }
    }
  }
  kill(z: Zombie, kx: number, kz: number, power: number) {
    z.alive = false; z.deathT = 0; z.hit = 0; z.slamT = 0; z.kx = kx * power; z.kz = kz * power; z.vy = 2 + power * 0.25; z.fallDir = Math.random() < 0.5 ? -1 : 1;
    let corpses = 0; for (const o of this.list) if (!o.alive) corpses++;
    if (corpses > this.corpseCap) { const i = this.list.findIndex((o) => !o.alive); if (i >= 0) { const o = this.list[i]; if (o.vis) this.release(o.vis); this.list.splice(i, 1); } }
    if (z.vis) this.play(z.vis, 'Death', 0.1, true);
  }
  private updateCorpse(z: Zombie, dt: number) {
    z.deathT += dt;
    if (z.deathT < 1.2) {
      z.x += z.kx * dt; z.z += z.kz * dt; z.kx *= Math.max(0, 1 - dt * 3.5); z.kz *= Math.max(0, 1 - dt * 3.5);
      z.vy -= 18 * dt; z.y = Math.max(0, z.y + z.vy * dt); this.collide(z);
      z.fall = Math.min(1, z.fall + dt * 3.2);
    }
  }

  /** Drive skeletal animation of every visible enemy (far ones update at a lower rate). */
  render(dt: number, px: number, pz: number) {
    for (const z of this.list) {
      const v = z.vis; if (!v) continue;
      const d = Math.hypot(z.x - px, z.z - pz);
      v.obj.visible = d < 48;
      if (!v.obj.visible) continue;
      const rise = z.alive ? (1 - z.spawnT) * -2.2 : 0;
      v.obj.position.set(z.x, z.y + rise + (z.type === ZT.Runner ? 0.15 : 0), z.z);
      v.obj.rotation.y = z.ang;
      v.obj.scale.setScalar((z.scale / STATS[z.type].scale) * (z.type === ZT.Brute ? 1.45 : 1));
      if (z.alive) {
        const mv = Math.hypot(z.vx, z.vz);
        if (z.atk > 0.6) this.play(v, z.type === ZT.Runner ? 'Headbutt' : 'Punch', 0.1, v.cur !== 'Punch' && v.cur !== 'Headbutt');
        else if (z.atk <= 0.2 || (v.cur !== 'Punch' && v.cur !== 'Headbutt')) {
          if (z.type === ZT.Runner) this.play(v, mv > 1.2 ? 'Fast_Flying' : 'Flying_Idle');
          else this.play(v, mv > 2.8 ? 'Run' : mv > 0.25 ? 'Walk' : 'Idle');
        }
        const sp = v.acts[v.cur]; if (sp && (v.cur === 'Run' || v.cur === 'Walk')) sp.timeScale = Math.max(0.6, mv / (v.cur === 'Run' ? 4.5 : 1.6)) * (z.type === ZT.Brute ? 0.75 : 1);
        for (const m of v.mats) m.emissive.setRGB(this.tmpl[z.type].emis.r + z.hit * 1.4, this.tmpl[z.type].emis.g + z.hit * 0.25, this.tmpl[z.type].emis.b + z.hit * 0.2);
      } else for (const m of v.mats) m.emissive.copy(this.tmpl[z.type].emis);
      v.acc += dt;
      const step = d < 30 ? 0 : 1 / 15;
      if (v.acc >= step) { v.mixer.update(v.acc); v.acc = 0; }
    }
  }
}
