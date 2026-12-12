import * as THREE from 'three';
import { Level, N, C } from './level';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const enum ZT { Walker = 0, Runner = 1, Brute = 2 }
export interface Zombie {
  id: number; type: ZT; x: number; z: number; vx: number; vz: number; kx: number; kz: number; ang: number;
  hp: number; maxHp: number; speed: number; r: number; scale: number; dmg: number;
  awake: boolean; alive: boolean; atk: number; atkT: number; phase: number; hit: number; deathT: number; fall: number; fallDir: number; y: number; vy: number;
  skin: THREE.Color; rag: THREE.Color; spawnT: number; growlT: number;
}
const STATS = [
  { hp: 60, speed: 2.6, r: 0.55, scale: 1.0, dmg: 9 },
  { hp: 38, speed: 6.2, r: 0.48, scale: 0.92, dmg: 6 },
  { hp: 320, speed: 2.9, r: 0.95, scale: 1.55, dmg: 20 },
];
const SKIN = [[0x6f7d5e, 0x5d6a50, 0x7a8366], [0xb3aa98, 0x9c9a8a, 0xc4b8a2], [0x6a3a2e, 0x5a2e26, 0x7a4636]];
const RAG = [0x2a3038, 0x3a2e26, 0x30342a, 0x4a4036, 0x24282e];

export class Horde {
  list: Zombie[] = [];
  private nextId = 1;
  meshes: THREE.InstancedMesh[] = [];
  private eyes: THREE.InstancedMesh;
  flow = new Uint16Array(N * N);
  private hash = new Map<number, Zombie[]>();
  private m = new THREE.Matrix4(); private base = new THREE.Matrix4(); private loc = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  corpseCap = 140;

  constructor(scene: THREE.Scene, private L: Level, cap = 260) {
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05, flatShading: true });
    const torso = new THREE.BoxGeometry(0.56, 0.7, 0.34); torso.translate(0, 0.35, 0);
    const head = new THREE.IcosahedronGeometry(0.21, 1); head.scale(1, 1.12, 1.05);
    const arm = new THREE.CapsuleGeometry(0.075, 0.52, 3, 6); arm.translate(0, -0.33, 0);
    const leg = new THREE.CapsuleGeometry(0.095, 0.62, 3, 6); leg.translate(0, -0.4, 0);
    for (const g of [torso, head, arm, arm, leg, leg]) {
      const im = new THREE.InstancedMesh(g, mat, cap); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, new THREE.Color()); scene.add(im); this.meshes.push(im);
    }
    const eg = new THREE.BoxGeometry(0.07, 0.04, 0.04).translate(-0.08, 0.03, 0.19), e2 = new THREE.BoxGeometry(0.07, 0.04, 0.04).translate(0.08, 0.03, 0.19);
    const eyes = mergeGeometries([eg, e2])!;
    this.eyes = new THREE.InstancedMesh(eyes, new THREE.MeshBasicMaterial({ color: 0xffffff }), cap); this.eyes.count = 0; this.eyes.frustumCulled = false; this.eyes.setColorAt(0, new THREE.Color()); scene.add(this.eyes);
  }

  spawn(type: ZT, x: number, z: number, awake: boolean): Zombie {
    const st = STATS[type], sk = SKIN[type];
    const zz: Zombie = {
      id: this.nextId++, type, x, z, vx: 0, vz: 0, kx: 0, kz: 0, ang: Math.random() * 6.28, hp: st.hp, maxHp: st.hp, speed: st.speed * (0.85 + Math.random() * 0.3),
      r: st.r, scale: st.scale * (0.92 + Math.random() * 0.16), dmg: st.dmg, awake, alive: true, atk: 0, atkT: 0, phase: Math.random() * 6, hit: 0, deathT: 0, fall: 0, fallDir: 1, y: 0, vy: 0,
      skin: new THREE.Color(sk[Math.floor(Math.random() * sk.length)]), rag: new THREE.Color(RAG[Math.floor(Math.random() * RAG.length)]), spawnT: 0, growlT: 2 + Math.random() * 6,
    };
    this.list.push(zz); return zz;
  }
  get aliveCount() { let n = 0; for (const z of this.list) if (z.alive) n++; return n; }

  /** BFS distance field from the player over walkable cells (closed doors block). */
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
  private hashKey(x: number, z: number) { return (Math.floor(x / 2) << 8) | Math.floor(z / 2); }
  rebuildHash() {
    this.hash.clear();
    for (const z of this.list) { if (!z.alive) continue; const k = this.hashKey(z.x, z.z); let a = this.hash.get(k); if (!a) this.hash.set(k, (a = [])); a.push(z); }
  }
  near(x: number, z: number, r: number, fn: (z: Zombie) => void) {
    const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.hash.get((i << 8) | j); if (a) for (const zz of a) fn(zz); }
  }

  /** Movement + separation. Returns zombies that are touching the player and ready to strike. */
  update(dt: number, px: number, pz: number, onAttack: (z: Zombie) => void) {
    const L = this.L;
    this.rebuildHash();
    for (const z of this.list) {
      if (!z.alive) { this.updateCorpse(z, dt); continue; }
      z.hit = Math.max(0, z.hit - dt * 6); z.atkT -= dt; z.spawnT = Math.min(1, z.spawnT + dt * 2);
      const dx = px - z.x, dz = pz - z.z, d = Math.hypot(dx, dz);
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
      } else { wx = Math.sin(z.phase * 0.21 + z.id) * 0.25; wz = Math.cos(z.phase * 0.17 + z.id) * 0.25; }
      const sp = z.awake ? z.speed * (z.type === ZT.Walker ? 0.75 + 0.35 * Math.abs(Math.sin(z.phase * 0.5)) : 1) : 0.6;
      const reach = z.r + 0.75;
      if (z.awake && d < reach) { wx = 0; wz = 0; if (z.atkT <= 0) { z.atkT = z.type === ZT.Brute ? 1.3 : 0.85; z.atk = 1; onAttack(z); } }
      z.atk = Math.max(0, z.atk - dt * 3);
      z.vx += (wx * sp - z.vx) * Math.min(1, dt * 6); z.vz += (wz * sp - z.vz) * Math.min(1, dt * 6);
      // separation
      this.near(z.x, z.z, 2, (o) => {
        if (o === z) return; const ox = z.x - o.x, oz = z.z - o.z, od = Math.hypot(ox, oz), rr = z.r + o.r;
        if (od < rr && od > 1e-4) { const k = ((rr - od) / od) * 0.5; z.x += ox * k; z.z += oz * k; }
      });
      z.x += (z.vx + z.kx) * dt; z.z += (z.vz + z.kz) * dt; z.kx *= Math.max(0, 1 - dt * 7); z.kz *= Math.max(0, 1 - dt * 7);
      this.collide(z);
      const mv = Math.hypot(z.vx, z.vz);
      z.phase += dt * (1.5 + mv * 2.2);
      if (mv > 0.2 || d < 6) { const want = d < 6 && z.awake ? Math.atan2(dx, dz) : Math.atan2(z.vx, z.vz); let a = want - z.ang; a = Math.atan2(Math.sin(a), Math.cos(a)); z.ang += a * Math.min(1, dt * 8); }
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
    z.alive = false; z.deathT = 0; z.hit = 0; z.kx = kx * power; z.kz = kz * power; z.vy = 2 + power * 0.25; z.fallDir = Math.random() < 0.5 ? -1 : 1;
    // keep corpse count bounded
    let corpses = 0; for (const o of this.list) if (!o.alive) corpses++;
    if (corpses > this.corpseCap) { const i = this.list.findIndex((o) => !o.alive); if (i >= 0) this.list.splice(i, 1); }
  }
  private updateCorpse(z: Zombie, dt: number) {
    z.deathT += dt;
    if (z.deathT < 1.2) {
      z.x += z.kx * dt; z.z += z.kz * dt; z.kx *= Math.max(0, 1 - dt * 3.5); z.kz *= Math.max(0, 1 - dt * 3.5);
      z.vy -= 18 * dt; z.y = Math.max(0, z.y + z.vy * dt); this.collide(z);
      z.fall = Math.min(1, z.fall + dt * 3.2);
    }
  }

  render() {
    const counts = [0, 0, 0, 0, 0, 0]; let ec = 0;
    const [mT, mH, mA1, mA2, mL1, mL2] = this.meshes;
    for (const z of this.list) {
      const s = z.scale, fl = z.fall, sw = z.alive ? Math.sin(z.phase) : 0, mv = z.alive ? Math.min(1, Math.hypot(z.vx, z.vz) / 2.5) : 0;
      const rise = z.alive ? (1 - z.spawnT) * -1.4 : 0;
      this.e.set(0, z.ang, 0, 'YXZ'); this.q.setFromEuler(this.e);
      this.base.compose(this.v.set(z.x, z.y + rise + (fl > 0 ? 0.18 * fl : Math.abs(Math.cos(z.phase)) * 0.05 * mv), z.z), this.q, this.s.set(s, s, s));
      if (fl > 0) { this.loc.makeRotationX(-z.fallDir * fl * 1.45); this.base.multiply(this.loc); }
      const flash = z.hit, sk = this.c;
      const put = (im: THREE.InstancedMesh, k: number, x: number, y: number, zz: number, rx: number, rz: number, col: THREE.Color) => {
        this.e.set(rx, 0, rz, 'XYZ'); this.q.setFromEuler(this.e); this.loc.compose(this.v.set(x, y, zz), this.q, this.s.set(1, 1, 1));
        this.m.multiplyMatrices(this.base, this.loc); im.setMatrixAt(counts[k], this.m);
        sk.copy(col); if (flash > 0) sk.lerp(new THREE.Color(1, 0.6, 0.55), flash * 0.7); if (!z.alive) sk.multiplyScalar(0.55); im.setColorAt(counts[k], sk); counts[k]++;
      };
      const lean = z.type === ZT.Runner ? 0.45 : z.type === ZT.Brute ? 0.3 : 0.22 + Math.sin(z.phase * 0.5) * 0.08;
      put(mT, 0, 0, 0.88, 0, lean + z.atk * 0.3, Math.sin(z.phase * 0.5) * 0.1 * (z.type === ZT.Walker ? 1 : 0.3), z.rag);
      put(mH, 1, 0, 1.75 - lean * 0.2, 0.18 + lean * 0.4, 0.2 + Math.sin(z.phase * 0.7) * 0.1, Math.sin(z.phase * 0.4) * 0.25, z.skin);
      const armF = -1.35 + sw * 0.25 - z.atk * 0.9;
      put(mA1, 2, -0.33, 1.48, 0.1, armF, -0.12, z.skin); put(mA2, 3, 0.33, 1.48, 0.1, z.type === ZT.Runner ? -0.3 - sw * 0.9 : armF - sw * 0.3, 0.12, z.skin);
      put(mL1, 4, -0.15, 0.88, 0, sw * 0.7 * mv - (fl > 0 ? 0.2 : 0), 0, z.rag); put(mL2, 5, 0.15, 0.88, 0, -sw * 0.7 * mv, 0, z.rag);
      if (z.alive) {
        this.e.set(0.2, 0, 0, 'XYZ'); this.q.setFromEuler(this.e); this.loc.compose(this.v.set(0, 1.75 - lean * 0.2, 0.18 + lean * 0.4), this.q, this.s.set(1, 1, 1));
        this.m.multiplyMatrices(this.base, this.loc); this.eyes.setMatrixAt(ec, this.m);
        this.eyes.setColorAt(ec, z.type === ZT.Runner ? this.c.setRGB(0.6, 4, 0.6) : z.type === ZT.Brute ? this.c.setRGB(5, 1.4, 0.2) : this.c.setRGB(4.5, 0.4, 0.2)); ec++;
      }
    }
    this.meshes.forEach((im, k) => { im.count = counts[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
    this.eyes.count = ec; this.eyes.instanceMatrix.needsUpdate = true; if (this.eyes.instanceColor) this.eyes.instanceColor.needsUpdate = true;
  }
}
