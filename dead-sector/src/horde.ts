import * as THREE from 'three';
import { Level, N, C } from './level';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Walker = STALKER (hunched lunger), Runner = SPITTER (acid sacs, ranged), Brute = BRUTE (armored tank). */
export const enum ZT { Walker = 0, Runner = 1, Brute = 2 }
export interface Zombie {
  id: number; type: ZT; x: number; z: number; vx: number; vz: number; kx: number; kz: number; ang: number;
  hp: number; maxHp: number; speed: number; r: number; scale: number; dmg: number;
  awake: boolean; alive: boolean; atk: number; atkT: number; slamT: number; spitT: number; phase: number; hit: number; deathT: number; fall: number; fallDir: number; y: number; vy: number;
  tint: THREE.Color; spawnT: number; growlT: number;
}
const STATS = [
  { hp: 55, speed: 3.2, r: 0.55, scale: 1.08, dmg: 8 },
  { hp: 70, speed: 2.4, r: 0.6, scale: 1.05, dmg: 7 },
  { hp: 360, speed: 2.6, r: 1.0, scale: 1.6, dmg: 22 },
];
export interface HordeCB { attack(z: Zombie): void; slam(z: Zombie): void; spit(z: Zombie): void; los(x: number, z: number): boolean }

// ---------------------------------------------------------------- geometry kit (vertex-coloured merged parts)
const Mx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
type P = [THREE.BufferGeometry, number, THREE.Matrix4];
function bake(list: P[]): THREE.BufferGeometry {
  const c = new THREE.Color();
  const geos = list.map(([g, col, m]) => {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(m); c.set(col);
    const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
  });
  return mergeGeometries(geos)!;
}
const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 5, 12);
const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 8);
const rbox = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r);
const torus = (R: number, t: number, arc: number) => new THREE.TorusGeometry(R, t, 6, 18, arc);
/** limb hanging along -Y from the pivot: upper segment, baked forward bend, forearm, hand + claws. */
function limb(r1: number, l1: number, r2: number, l2: number, bend: number, skin: number, dark: number, claw: number, nClaws: number, fist = 0): P[] {
  const out: P[] = [[cap(r1, l1), skin, Mx(0, -(l1 / 2 + r1 * 0.6), 0)]];
  const ey = -(l1 + r1 * 0.9), dy = -Math.cos(bend), dz = Math.sin(bend);
  out.push([sph(r1 * 1.05, 10, 8), dark, Mx(0, ey, 0)]);
  out.push([cap(r2, l2), skin, Mx(0, ey + dy * (l2 / 2 + r2), dz * (l2 / 2 + r2), -bend)]);
  const hx = ey + dy * (l2 + r2 * 2), hz = dz * (l2 + r2 * 2);
  if (fist) out.push([sph(fist, 12, 10), dark, Mx(0, hx, hz)]);
  else out.push([sph(r2 * 1.2, 10, 8), dark, Mx(0, hx, hz)]);
  for (let k = 0; k < nClaws; k++) { const o = (k - (nClaws - 1) / 2) * r2 * 0.9; out.push([cone(r2 * 0.32, 0.2), claw, Mx(o, hx + dy * 0.12, hz + dz * 0.12, -bend + Math.PI, 0, 0)]); }
  return out;
}

interface Kit { torso: THREE.BufferGeometry; head: THREE.BufferGeometry; arm: THREE.BufferGeometry; leg: THREE.BufferGeometry; eyes: THREE.BufferGeometry; glow: THREE.BufferGeometry | null; sh: [number, number, number]; hd: [number, number, number]; hip: number; lean: number; eyeCol: THREE.Color; glowCol: THREE.Color }
function stalker(): Kit {
  const skin = 0x5f7058, dark = 0x3e4a36, bone = 0xb0a890, cloth = 0x4e5450, rag = 0x262a2e;
  const torso = bake([
    [sph(0.28, 18, 14), skin, Mx(0, 0.5, 0, 0, 0, 0, 1, 1.2, 0.82)], [sph(0.21), dark, Mx(0, 0.18, 0.02, 0, 0, 0, 0.9, 1, 0.75)], [sph(0.21), rag, Mx(0, 0, 0, 0, 0, 0, 1.05, 0.6, 0.85)],
    ...[0.36, 0.48, 0.6].map((y): P => [torus(0.255, 0.02, Math.PI), bone, Mx(0, y, 0, Math.PI / 2, 0, 0, 1, 0.82, 1)]),
    ...[0.1, 0.25, 0.4, 0.55, 0.7].map((y): P => [sph(0.045, 8, 6), bone, Mx(0, y, -0.22 + Math.abs(y - 0.45) * 0.1)]),
    [new THREE.CylinderGeometry(0.3, 0.38, 0.62, 16, 1, true, Math.PI * 0.55, Math.PI * 1.25), cloth, Mx(0, 0.18, -0.02)], // torn lab coat
    [rbox(0.12, 0.16, 0.02, 0.01), 0x2a5a8a, Mx(0.14, 0.6, 0.22, -0.2)], // ID badge
  ]);
  const head = bake([[sph(0.19, 18, 14), skin, Mx(0, 0, 0, 0, 0, 0, 0.92, 1.08, 1.2)], [sph(0.19, 12, 8), dark, Mx(0, 0.07, 0.1, 0, 0, 0, 0.9, 0.3, 0.6)], [sph(0.13, 12, 10), 0x4e3a34, Mx(0, -0.13, 0.07, 0, 0, 0, 1, 0.6, 1.1)],
    ...[-0.06, -0.02, 0.02, 0.06].map((x): P => [cone(0.015, 0.06), bone, Mx(x, -0.1, 0.19, Math.PI)])]);
  const arm = bake(limb(0.055, 0.32, 0.048, 0.36, 0.6, skin, dark, bone, 3));
  const leg = bake([[cap(0.075, 0.3), rag, Mx(0, -0.24, 0)], [cap(0.06, 0.32), skin, Mx(0, -0.62, -0.05, -0.15)], [sph(0.07, 10, 8), dark, Mx(0, -0.86, 0.05, 0, 0, 0, 0.9, 0.55, 1.6)]]);
  const eyes = bake([[sph(0.035, 8, 6), 0xffffff, Mx(-0.07, 0.03, 0.2)], [sph(0.035, 8, 6), 0xffffff, Mx(0.07, 0.03, 0.2)]]);
  return { torso, head, arm, leg, eyes, glow: null, sh: [0.32, 0.68, 0.05], hd: [0, 0.86, 0.2], hip: 0.15, lean: 0.55, eyeCol: new THREE.Color(2.4, 4.2, 0.4), glowCol: new THREE.Color() };
}
function spitter(): Kit {
  const skin = 0x78864a, dark = 0x4c5a2e, bone = 0xd8d0b0, rag = 0x4a4436;
  const torso = bake([
    [sph(0.35, 20, 16), skin, Mx(0, 0.34, 0.06, 0, 0, 0, 1.05, 1.05, 1)], [sph(0.27, 16, 12), skin, Mx(0, 0.66, 0)], [sph(0.22), dark, Mx(0, 0.64, -0.14)], [sph(0.22), rag, Mx(0, 0.02, 0, 0, 0, 0, 1.1, 0.6, 0.95)],
    ...[[-0.2, 0.42, 0.28], [0.16, 0.28, 0.33], [0.05, 0.52, 0.34]].map(([x, y, z]): P => [sph(0.05, 8, 6), 0xb8c070, Mx(x, y, z)]),
  ]);
  const head = bake([[sph(0.17, 16, 12), skin, Mx(0, 0, 0, 0, 0, 0, 1.05, 0.95, 1.05)], [sph(0.14, 14, 10), 0x3a2a20, Mx(0, -0.1, 0.08, 0, 0, 0, 1.15, 0.7, 1.05)], ...[-0.08, 0, 0.08].map((x): P => [cone(0.016, 0.05), bone, Mx(x, -0.05, 0.19, Math.PI)])]);
  const arm = bake(limb(0.06, 0.24, 0.055, 0.26, 0.4, skin, dark, bone, 2));
  const leg = bake([[cap(0.09, 0.26), rag, Mx(0, -0.22, 0)], [cap(0.08, 0.28), skin, Mx(0, -0.6, 0)], [sph(0.08, 10, 8), dark, Mx(0, -0.84, 0.05, 0, 0, 0, 1, 0.55, 1.5)]]);
  const eyes = bake([[sph(0.03, 8, 6), 0xffffff, Mx(-0.07, 0.04, 0.16)], [sph(0.03, 8, 6), 0xffffff, Mx(0.07, 0.04, 0.16)], [sph(0.05, 8, 6), 0xffffff, Mx(0, -0.1, 0.16)]]);
  const glow = bake([[0.17, -0.16, 0.6, -0.27], [0.15, 0.15, 0.68, -0.26], [0.2, 0, 0.36, -0.3], [0.12, 0.22, 0.32, -0.22], [0.1, -0.24, 0.3, -0.18]].map(([r, x, y, z]): P => [sph(r, 14, 10), 0xffffff, Mx(x, y, z)]));
  return { torso, head, arm, leg, eyes, glow, sh: [0.34, 0.66, 0.02], hd: [0, 0.94, 0.12], hip: 0.17, lean: 0.18, eyeCol: new THREE.Color(0.8, 4.5, 0.6), glowCol: new THREE.Color(0.5, 2.6, 0.3) };
}
function brute(): Kit {
  const skin = 0x5e3a30, dark = 0x3c221c, metal = 0x4a525c, bolt = 0x9aa4ad, rag = 0x2a2a2a;
  const torso = bake([
    [sph(0.42, 20, 16), skin, Mx(0, 0.55, 0, 0, 0, 0, 1.35, 1.05, 0.95)], [sph(0.3), dark, Mx(0, 0.82, -0.2)], [sph(0.3), skin, Mx(0, 0.18, 0.04, 0, 0, 0, 1.1, 0.9, 0.9)], [sph(0.3), rag, Mx(0, -0.02, 0, 0, 0, 0, 1.2, 0.55, 1)],
    [rbox(0.52, 0.34, 0.12, 0.05), metal, Mx(0, 0.56, 0.36, -0.12)], ...[-1, 1].map((s): P => [rbox(0.4, 0.14, 0.46, 0.05), metal, Mx(s * 0.48, 0.9, 0, 0, 0, s * -0.45)]),
    ...[[-0.2, 0.68], [0.2, 0.68], [-0.2, 0.44], [0.2, 0.44]].map(([x, y]): P => [sph(0.03, 6, 5), bolt, Mx(x, y, 0.43)]),
    [rbox(0.7, 0.1, 0.5, 0.03), 0x3a3022, Mx(0, 0.05, 0.02)],
  ]);
  const head = bake([[sph(0.16, 14, 12), skin, Mx(0, 0, 0, 0, 0, 0, 1.1, 0.95, 1.1)], [rbox(0.26, 0.13, 0.14, 0.03), metal, Mx(0, -0.08, 0.1)], [sph(0.1, 10, 8), dark, Mx(0, 0.08, 0.06, 0, 0, 0, 1.2, 0.4, 0.8)]]);
  const arm = bake([...limb(0.12, 0.32, 0.14, 0.3, 0.35, skin, dark, bolt, 0, 0.2), [rbox(0.32, 0.28, 0.32, 0.05), metal, Mx(0, -0.72, 0.14, -0.35)]]);
  const leg = bake([[cap(0.14, 0.26), rag, Mx(0, -0.22, 0)], [cap(0.13, 0.26), skin, Mx(0, -0.6, 0)], [rbox(0.26, 0.12, 0.36, 0.04), metal, Mx(0, -0.86, 0.06)]]);
  const eyes = bake([[sph(0.03, 8, 6), 0xffffff, Mx(-0.06, 0.03, 0.15)], [sph(0.03, 8, 6), 0xffffff, Mx(0.06, 0.03, 0.15)]]);
  const glow = bake([0.48, 0.56, 0.64].map((y): P => [rbox(0.3, 0.025, 0.02, 0.008), 0xffffff, Mx(0, y, 0.43)]));
  return { torso, head, arm, leg, eyes, glow, sh: [0.62, 0.78, 0.0], hd: [0, 0.98, 0.26], hip: 0.22, lean: 0.25, eyeCol: new THREE.Color(5, 1.3, 0.2), glowCol: new THREE.Color(4, 1.2, 0.15) };
}

export class Horde {
  list: Zombie[] = [];
  private nextId = 1;
  private kits: Kit[]; private ims: THREE.InstancedMesh[][] = []; // per type: torso, head, armL, armR, legL, legR, eyes, glow
  flow = new Uint16Array(N * N);
  private hash = new Map<number, Zombie[]>();
  private m = new THREE.Matrix4(); private base = new THREE.Matrix4(); private loc = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color(); private flashC = new THREE.Color(1.6, 0.7, 0.6); private c2 = new THREE.Color();
  corpseCap = 140;

  constructor(scene: THREE.Scene, private L: Level, cap = 260) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.12, side: THREE.DoubleSide });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.kits = [stalker(), spitter(), brute()];
    for (const k of this.kits) {
      const arr: THREE.InstancedMesh[] = [];
      const add = (g: THREE.BufferGeometry, m: THREE.Material, shadow: boolean) => { const im = new THREE.InstancedMesh(g, m, cap); im.count = 0; im.castShadow = shadow; im.receiveShadow = shadow; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, this.c.setRGB(1, 1, 1)); scene.add(im); arr.push(im); };
      for (const g of [k.torso, k.head, k.arm, k.arm, k.leg, k.leg]) add(g, mat, true);
      add(k.eyes, glowMat, false); add(k.glow ?? k.eyes, glowMat, false);
      this.ims.push(arr);
    }
  }

  spawn(type: ZT, x: number, z: number, awake: boolean): Zombie {
    const st = STATS[type], v = 0.85 + Math.random() * 0.25;
    const zz: Zombie = {
      id: this.nextId++, type, x, z, vx: 0, vz: 0, kx: 0, kz: 0, ang: Math.random() * 6.28, hp: st.hp, maxHp: st.hp, speed: st.speed * (0.85 + Math.random() * 0.3),
      r: st.r, scale: st.scale * (0.93 + Math.random() * 0.14), dmg: st.dmg, awake, alive: true, atk: 0, atkT: 0, slamT: 0, spitT: 1 + Math.random() * 2, phase: Math.random() * 6, hit: 0, deathT: 0, fall: 0, fallDir: 1, y: 0, vy: 0,
      tint: new THREE.Color(v, v * (0.95 + Math.random() * 0.1), v), spawnT: 0, growlT: 2 + Math.random() * 6,
    };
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
    const cnt = this.ims.map(() => [0, 0, 0, 0, 0, 0, 0, 0]);
    for (const z of this.list) {
      const K = this.kits[z.type], I = this.ims[z.type], n = cnt[z.type];
      const s = z.scale, fl = z.fall, sw = z.alive ? Math.sin(z.phase) : 0, mv = z.alive ? Math.min(1, Math.hypot(z.vx, z.vz) / 2.5) : 0;
      const rise = z.alive ? (1 - z.spawnT) * -1.6 : 0;
      this.e.set(0, z.ang, 0, 'YXZ'); this.q.setFromEuler(this.e);
      this.base.compose(this.v.set(z.x, z.y + rise + (fl > 0 ? 0.25 * fl : Math.abs(Math.cos(z.phase)) * 0.05 * mv), z.z), this.q, this.s.set(s, s, s));
      if (fl > 0) { this.loc.makeRotationX(-z.fallDir * fl * 1.45); this.base.multiply(this.loc); }
      const col = this.c.copy(z.tint); if (z.hit > 0) col.lerp(this.flashC, z.hit * 0.75); if (!z.alive) col.multiplyScalar(0.5);
      const put = (k: number, x: number, y: number, zz: number, rx: number, ry: number, rz: number, c: THREE.Color) => {
        this.e.set(rx, ry, rz, 'XYZ'); this.q.setFromEuler(this.e); this.loc.compose(this.v.set(x, y, zz), this.q, this.s.set(1, 1, 1));
        this.m.multiplyMatrices(this.base, this.loc); I[k].setMatrixAt(n[k], this.m); I[k].setColorAt(n[k], c); n[k]++;
      };
      const a = z.atk, H = 0.88;
      let lean = K.lean, armL = -1.25 + sw * 0.3, armR = -1.25 - sw * 0.3, headX = 0.25;
      if (z.type === ZT.Walker) { lean += mv * 0.15; armL = -1.5 + sw * 0.35 - a * 0.9; armR = -1.5 - sw * 0.35 + a * 0.6; }
      if (z.type === ZT.Runner) { lean += Math.sin(z.phase * 0.7) * 0.06; armL = -0.5 + sw * 0.5; armR = -0.5 - sw * 0.5; headX = 0.1 - a * 0.7; }
      if (z.type === ZT.Brute) { const up = a > 0.55 ? (1 - a) / 0.45 : a / 0.55; armL = armR = a > 0 ? -0.6 - 2.3 * up : -0.6 + sw * 0.25; lean = K.lean + (a > 0 && a < 0.55 ? 0.35 : 0); }
      if (!z.alive) { armL = -0.3; armR = 0.2; }
      const ty = H, tLean = lean, cosL = Math.cos(tLean), sinL = Math.sin(tLean);
      put(0, 0, ty, 0, tLean, 0, Math.sin(z.phase * 0.5) * 0.08, col);
      const hx = K.hd[0], hy = ty + K.hd[1] * cosL - K.hd[2] * sinL * 0, hz = K.hd[1] * sinL + K.hd[2];
      put(1, hx, hy, hz, headX, Math.sin(z.phase * 0.4) * 0.3, Math.sin(z.phase * 0.33) * 0.15, col);
      const shy = ty + K.sh[1] * cosL, shz = K.sh[1] * sinL + K.sh[2];
      put(2, -K.sh[0], shy, shz, armL, 0, -0.15, col); put(3, K.sh[0], shy, shz, armR, 0, 0.15, col);
      put(4, -K.hip, H, 0, sw * 0.75 * mv - (fl > 0 ? 0.25 : 0) - (z.type === ZT.Walker ? 0.15 : 0), 0, -0.04, col); put(5, K.hip, H, 0, -sw * 0.75 * mv - (z.type === ZT.Walker ? 0.15 : 0), 0, 0.04, col);
      if (z.alive) {
        put(6, hx, hy, hz, headX, Math.sin(z.phase * 0.4) * 0.3, Math.sin(z.phase * 0.33) * 0.15, K.eyeCol);
        if (K.glow) { const pulse = 0.75 + 0.35 * Math.sin(z.phase * 2.2 + z.id); put(7, 0, ty, 0, tLean, 0, Math.sin(z.phase * 0.5) * 0.08, this.c2.copy(K.glowCol).multiplyScalar(pulse)); }
      }
    }
    this.ims.forEach((arr, t) => arr.forEach((im, k) => { im.count = cnt[t][k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }));
  }
}
