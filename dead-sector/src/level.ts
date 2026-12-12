import * as THREE from 'three';
import * as T from './textures';
import { cutaway } from './cutaway';

export const N = 60, C = 2, WALL_H = 3.0;
export const enum Cell { Floor = 0, Wall = 1, Prop = 2, Crack = 3, Door = 4 }
export const wx = (c: number) => c * C + C / 2;
export const cellOf = (w: number) => Math.max(0, Math.min(N - 1, Math.floor(w / C)));

export interface Door { id: number; cells: number[]; open: boolean; t: number; a: THREE.Group; b: THREE.Group; axis: 'x' | 'z'; cx: number; cz: number; len: number; lamps: THREE.MeshBasicMaterial[] }
export interface Crack { idx: number; hp: number; mesh: THREE.Mesh; alive: boolean }
export interface Barrel { idx: number; x: number; z: number; hp: number; alive: boolean; g: THREE.Group }
export interface Sector { name: string; rect: [number, number, number, number]; quota: number; vents: { x: number; z: number }[]; door: number; mix: [number, number, number]; idle: { x: number; z: number }[] }
export interface Fixture { x: number; z: number; y: number; color: number; i: number }
export interface Spot { x: number; z: number; kind: 'cash' | 'med' | 'ammo' | 'armor' | 'rifle' | 'shotgun'; v?: number }

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

export function texBox(w: number, h: number, d: number, tu: number, tv: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv as THREE.BufferAttribute;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, (uv.getX(i) * dims[f][0]) / tu, (uv.getY(i) * dims[f][1]) / tv); }
  return g;
}

export class Level {
  cell = new Uint8Array(N * N);
  doors: Door[] = []; doorAt = new Map<number, Door>();
  cracks: Crack[] = []; crackAt = new Map<number, Crack>();
  barrels: Barrel[] = []; barrelAt = new Map<number, Barrel>();
  fixtures: Fixture[] = []; pickups: Spot[] = [];
  sectors: Sector[] = [];
  spawn = { x: wx(11), z: wx(50) };
  pad = { x: wx(51) + 1, z: wx(6) + 1 };
  padMat!: THREE.MeshBasicMaterial;
  beacons: { m: THREE.Mesh; door: number }[] = [];
  idx(cx: number, cz: number) { return cz * N + cx; }
  blockedCell(cx: number, cz: number) {
    if (cx < 0 || cz < 0 || cx >= N || cz >= N) return true;
    const i = cz * N + cx, c = this.cell[i];
    if (c === Cell.Floor) return false;
    if (c === Cell.Door) return !this.doorAt.get(i)!.open;
    return true;
  }
  blockedW(x: number, z: number) { return this.blockedCell(Math.floor(x / C), Math.floor(z / C)); }
  openDoor(d: Door) { d.open = true; }
  update(dt: number, time: number) {
    for (const d of this.doors) {
      const target = d.open ? 1 : 0; d.t += Math.sign(target - d.t) * Math.min(Math.abs(target - d.t), dt / 1.1);
      const off = d.t * (d.len / 2 - 0.2);
      if (d.axis === 'x') { d.a.position.x = d.cx - d.len / 4 - off; d.b.position.x = d.cx + d.len / 4 + off; }
      else { d.a.position.z = d.cz - d.len / 4 - off; d.b.position.z = d.cz + d.len / 4 + off; }
      for (const m of d.lamps) m.color.setRGB(d.open ? 0.2 : 4 * (0.6 + 0.4 * Math.sin(time * 6)), d.open ? 3 : 0.15, d.open ? 0.6 : 0.1);
    }
    for (const b of this.beacons) { const open = this.doors[b.door].open; b.m.rotation.y = time * 4; (b.m.material as THREE.MeshBasicMaterial).color.setRGB(open ? 0.2 : 5, open ? 3.5 : 0.25, open ? 0.6 : 0.15); }
    if (this.padMat) this.padMat.color.setRGB(0.2, 1.6 + Math.sin(time * 3) * 0.6, 0.7);
  }
}

export function buildLevel(scene: THREE.Scene): Level {
  const L = new Level();
  L.cell.fill(Cell.Wall);
  const carve = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) L.cell[z * N + x] = Cell.Floor; };
  // rooms / corridors (grid cells, 2 world units each)
  carve(4, 40, 19, 55);    // S1 storage bay
  carve(21, 44, 55, 50);   // S2 main corridor
  carve(36, 52, 47, 57); carve(40, 51, 43, 51); // lab 1
  carve(38, 39, 42, 43);   // connector to reactor
  carve(28, 18, 51, 38);   // S3 reactor hall
  carve(22, 24, 27, 28);   // connector to cryo
  carve(4, 4, 21, 30);     // S4 cryo labs
  carve(42, 13, 46, 17);   // connector to extraction
  carve(34, 3, 55, 12);    // S5 extraction
  carve(8, 57, 11, 58); carve(24, 40, 27, 42); carve(53, 26, 56, 29); // secret rooms
  const doorDefs: { cells: [number, number][]; axis: 'x' | 'z' }[] = [
    { cells: [20, 45, 20, 49].length ? [[20, 45], [20, 46], [20, 47], [20, 48], [20, 49]] : [], axis: 'z' },
    { cells: [[38, 41], [39, 41], [40, 41], [41, 41], [42, 41]], axis: 'x' },
    { cells: [[24, 24], [24, 25], [24, 26], [24, 27], [24, 28]], axis: 'z' },
    { cells: [[42, 15], [43, 15], [44, 15], [45, 15], [46, 15]], axis: 'x' },
  ];
  for (const [x, z] of [[20, 44], [20, 50]] as [number, number][]) L.cell[z * N + x] = Cell.Wall;
  for (let z = 45; z <= 49; z++) L.cell[z * N + 20] = Cell.Floor;
  const crackCells: [number, number][] = [[9, 56], [10, 56], [25, 43], [26, 43], [52, 27], [52, 28]];

  L.sectors = [
    { name: 'STORAGE BAY', rect: [4, 40, 19, 55], quota: 22, door: 0, mix: [1, 0, 0], vents: [[4, 43], [19, 52], [12, 40], [4, 53]].map(([x, z]) => ({ x: wx(x), z: wx(z) })), idle: [[14, 44], [16, 46], [7, 46], [15, 53]].map(([x, z]) => ({ x: wx(x), z: wx(z) })) },
    { name: 'MAIN CORRIDOR', rect: [21, 44, 55, 57], quota: 36, door: 1, mix: [0.75, 0.25, 0], vents: [[30, 44], [55, 47], [47, 55], [36, 54], [50, 50]].map(([x, z]) => ({ x: wx(x), z: wx(z) })), idle: [[30, 47], [34, 46], [45, 48], [52, 46], [42, 55], [38, 56]].map(([x, z]) => ({ x: wx(x), z: wx(z) })) },
    { name: 'REACTOR HALL', rect: [28, 18, 51, 43], quota: 60, door: 2, mix: [0.6, 0.3, 0.1], vents: [[28, 20], [51, 22], [28, 36], [51, 36], [40, 18], [35, 38]].map(([x, z]) => ({ x: wx(x), z: wx(z) })), idle: [[32, 22], [47, 22], [32, 34], [47, 33], [38, 21], [44, 36]].map(([x, z]) => ({ x: wx(x), z: wx(z) })) },
    { name: 'CRYO LABS', rect: [4, 4, 27, 30], quota: 40, door: 3, mix: [0.45, 0.4, 0.15], vents: [[4, 8], [21, 6], [4, 26], [12, 4], [21, 18]].map(([x, z]) => ({ x: wx(x), z: wx(z) })), idle: [[8, 10], [16, 9], [9, 22], [17, 24], [12, 16]].map(([x, z]) => ({ x: wx(x), z: wx(z) })) },
    { name: 'EXTRACTION', rect: [34, 3, 55, 17], quota: 34, door: -1, mix: [0.4, 0.4, 0.2], vents: [[34, 5], [55, 10], [38, 3], [55, 4]].map(([x, z]) => ({ x: wx(x), z: wx(z) })), idle: [[38, 8], [46, 6], [52, 10]].map(([x, z]) => ({ x: wx(x), z: wx(z) })) },
  ];

  // ---- materials ----
  T.reseed(21);
  const fl = T.repeat(T.grateFloor(512), N * C / 4, N * C / 4);
  const floorM = std({ map: fl.map, normalMap: fl.normalMap, roughnessMap: fl.roughnessMap, roughness: 1, metalness: 0.3, color: 0x8a949c, normalScale: new THREE.Vector2(0.5, 0.5) });
  const wp = T.wallPanelHaz(512), cp = T.wallPanelHaz(512, true);
  const wallM = cutaway(std({ map: wp.map, normalMap: wp.normalMap, roughnessMap: wp.roughnessMap, roughness: 1, metalness: 0.35 }));
  const crackM = cutaway(std({ map: cp.map, normalMap: cp.normalMap, roughnessMap: cp.roughnessMap, roughness: 1, metalness: 0.3, color: 0xd8c8b8 }));
  const capM = cutaway(std({ color: 0x1c2228, roughness: 0.7, metalness: 0.5 }));
  const steelM = std({ color: 0x5c656e, roughness: 0.4, metalness: 0.85 });
  const darkM = std({ color: 0x20252a, roughness: 0.6, metalness: 0.6 });
  const yellowM = std({ color: 0xd4a017, roughness: 0.45, metalness: 0.3 });
  const crateP = T.woodPlanks(256), crateM = std({ map: crateP.map, normalMap: crateP.normalMap, roughness: 0.8 });
  const contM = [0x3a5a7a, 0x7a3a2a, 0x46604a].map((c) => { const p = T.containerMetal(c, 256); return std({ map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, metalness: 0.5, roughness: 1 }); });
  const barrelM = std({ color: 0xb4201a, roughness: 0.35, metalness: 0.55 });
  const doorM = cutaway(std({ color: 0x4a525a, roughness: 0.35, metalness: 0.85 }));
  const glowB = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o; };
  const blockProp = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) L.cell[z * N + x] = Cell.Prop; };

  // ---- floor + markings ----
  const W = N * C;
  const floor = mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), floorM, W / 2, 0, W / 2, false); scene.add(floor);
  {
    const S = 16, cv = document.createElement('canvas'); cv.width = cv.height = W * S; const x = cv.getContext('2d')!;
    const room = (r: [number, number, number, number]) => { x.strokeStyle = 'rgba(230,180,20,0.55)'; x.lineWidth = 0.25 * S; x.strokeRect((r[0] * C + 0.6) * S, (r[1] * C + 0.6) * S, ((r[2] - r[0] + 1) * C - 1.2) * S, ((r[3] - r[1] + 1) * C - 1.2) * S); };
    room([4, 40, 19, 55]); room([21, 44, 55, 50]); room([36, 52, 47, 57]); room([28, 18, 51, 38]); room([4, 4, 21, 30]); room([34, 3, 55, 12]);
    x.fillStyle = 'rgba(230,235,240,0.18)'; x.textAlign = 'center'; x.font = `bold ${S * 3.2}px Arial`;
    const lab = (t: string, cx: number, cz: number) => x.fillText(t, wx(cx) * S, wx(cz) * S);
    lab('STORAGE BAY', 11.5, 54); lab('MAIN CORRIDOR', 33, 49.6); lab('LAB 1', 41.5, 56.5); lab('REACTOR', 39.5, 37.5); lab('CRYO LABS', 12.5, 29.5); lab('EXTRACTION', 44.5, 11.5);
    x.font = `bold ${S * 1.6}px Arial`; lab('SUB-LEVEL 04', 11.5, 41.2);
    // hazard stripes at each door
    for (const d of doorDefs) for (const [cx, cz] of d.cells) {
      x.save(); x.beginPath(); x.rect((cx * C - 1) * S, (cz * C - 1) * S, (C + 2) * S, (C + 2) * S); x.clip();
      x.strokeStyle = 'rgba(220,170,20,0.6)'; x.lineWidth = S * 0.6;
      for (let k = -8; k < 8; k++) { x.beginPath(); x.moveTo((cx * C + k) * S, (cz * C - 1) * S); x.lineTo((cx * C + k + 4) * S, (cz * C + 3) * S); x.stroke(); }
      x.restore();
    }
    // guide arrows along the main route
    x.fillStyle = 'rgba(80,220,255,0.22)';
    for (const [cx, cz, a] of [[24, 47, 0], [34, 47, 0], [40, 43, -Math.PI / 2], [30, 26, Math.PI], [44, 17, -Math.PI / 2]] as number[][]) {
      x.save(); x.translate(wx(cx) * S, wx(cz) * S); x.rotate(a); x.beginPath(); x.moveTo(S * 2.4, 0); x.lineTo(0, -S * 1.6); x.lineTo(0, -S * 0.6); x.lineTo(-S * 2, -S * 0.6); x.lineTo(-S * 2, S * 0.6); x.lineTo(0, S * 0.6); x.lineTo(0, S * 1.6); x.closePath(); x.fill(); x.restore();
    }
    // puddles / old stains
    T.reseed(3);
    for (let k = 0; k < 70; k++) {
      const px = T.R() * W * S, pz = T.R() * W * S, r = (1 + T.R() * 3) * S, g = x.createRadialGradient(px, pz, 0, px, pz, r);
      g.addColorStop(0, 'rgba(5,8,12,0.45)'); g.addColorStop(1, 'rgba(5,8,12,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, pz, r, 0, 6.3); x.fill();
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const dm = mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), std({ map: t, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), W / 2, 0.01, W / 2, false);
    scene.add(dm);
  }

  // ---- doors ----
  doorDefs.forEach((dd, id) => {
    const cells = dd.cells.map(([x, z]) => z * N + x);
    for (const i of cells) L.cell[i] = Cell.Door;
    const xs = dd.cells.map((c) => c[0]), zs = dd.cells.map((c) => c[1]);
    const cx = (Math.min(...xs) + Math.max(...xs) + 1) * C / 2, cz = (Math.min(...zs) + Math.max(...zs) + 1) * C / 2, len = dd.cells.length * C;
    const half = () => {
      const g = new THREE.Group();
      const w = dd.axis === 'x' ? len / 2 : 0.5, d = dd.axis === 'x' ? 0.5 : len / 2;
      g.add(mesh(new THREE.BoxGeometry(w, WALL_H - 0.1, d), doorM, 0, WALL_H / 2, 0));
      for (let k = 0; k < 4; k++) g.add(mesh(new THREE.BoxGeometry(dd.axis === 'x' ? w * 0.98 : 0.56, 0.16, dd.axis === 'x' ? 0.56 : d * 0.98), k % 2 ? yellowM : darkM, 0, 0.5 + k * 0.6, 0));
      g.position.set(cx, 0, cz); scene.add(g); return g;
    };
    const a = half(), b = half();
    const lamps: THREE.MeshBasicMaterial[] = [];
    for (const s of [-1, 1]) {
      const lm = glowB(4, 0.1, 0.1); lamps.push(lm);
      const off = len / 2 + 0.6;
      scene.add(mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), lm, dd.axis === 'x' ? cx + s * off : cx, WALL_H - 0.3, dd.axis === 'x' ? cz : cz + s * off, false));
    }
    const door: Door = { id, cells, open: false, t: 0, a, b, axis: dd.axis, cx, cz, len, lamps };
    L.doors.push(door); for (const i of cells) L.doorAt.set(i, door);
    const bm = mesh(new THREE.BoxGeometry(0.5, 0.25, 0.25), glowB(5, 0.2, 0.1), dd.axis === 'x' ? cx - len / 2 - 0.6 : cx, WALL_H + 0.3, dd.axis === 'x' ? cz : cz - len / 2 - 0.6, false);
    scene.add(bm); L.beacons.push({ m: bm, door: id });
    L.fixtures.push({ x: cx, z: cz, y: 2.6, color: 0xff3020, i: 18 });
  });

  // ---- cracked walls (secret rooms) ----
  for (const [x, z] of crackCells) {
    const i = z * N + x; L.cell[i] = Cell.Crack;
    const m = mesh(texBox(C, WALL_H, C, C, WALL_H), crackM, wx(x), WALL_H / 2, wx(z)); scene.add(m);
    const c: Crack = { idx: i, hp: 140, mesh: m, alive: true }; L.cracks.push(c); L.crackAt.set(i, c);
  }

  // ---- props ----
  const crate = (x: number, z: number, w = 1, d = 1, h = 1.4) => {
    blockProp(x, z, x + w - 1, z + d - 1);
    const g = new THREE.Group(); g.position.set(x * C + w * C / 2, 0, z * C + d * C / 2);
    g.add(mesh(texBox(w * C * 0.9, h, d * C * 0.9, 1.4, 1.4), crateM, 0, h / 2, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.12, h + 0.02, 0.12), darkM, sx * w * C * 0.45, h / 2, sz * d * C * 0.45));
    scene.add(g);
  };
  const container = (x: number, z: number, w: number, d: number, ci: number) => {
    blockProp(x, z, x + w - 1, z + d - 1);
    scene.add(mesh(texBox(w * C * 0.96, 2.6, d * C * 0.94, 2, 2), contM[ci], x * C + w * C / 2, 1.3, z * C + d * C / 2));
  };
  const barrel = (x: number, z: number) => {
    const i = z * N + x; L.cell[i] = Cell.Prop;
    const g = new THREE.Group(); g.position.set(wx(x), 0, wx(z));
    g.add(mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.25, 16), barrelM, 0, 0.62, 0));
    for (const y of [0.3, 0.95]) g.add(mesh(new THREE.TorusGeometry(0.505, 0.035, 6, 16).rotateX(Math.PI / 2), darkM, 0, y, 0));
    g.add(mesh(new THREE.BoxGeometry(0.34, 0.34, 0.02), std({ map: T.sign(['DANGER', 'FUEL'], '#e8c11a', '#1a1a1a', 64, 64), roughness: 0.6 }), 0, 0.62, 0.505));
    scene.add(g); const b: Barrel = { idx: i, x: wx(x), z: wx(z), hp: 25, alive: true, g }; L.barrels.push(b); L.barrelAt.set(i, b);
  };
  const pillar = (x: number, z: number) => {
    L.cell[z * N + x] = Cell.Prop;
    scene.add(mesh(new THREE.BoxGeometry(1.1, WALL_H + 0.8, 1.1), cutaway(steelM.clone()), wx(x), (WALL_H + 0.8) / 2, wx(z)));
    scene.add(mesh(new THREE.BoxGeometry(1.2, 0.8, 1.2), yellowM, wx(x), 0.4, wx(z)));
  };
  const tube = (x: number, z: number) => { // cryo tube
    L.cell[z * N + x] = Cell.Prop;
    const g = new THREE.Group(); g.position.set(wx(x), 0, wx(z));
    g.add(mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.3, 16), darkM, 0, 0.15, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.2, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x7fe8ff, emissive: 0x1a8aa8, emissiveIntensity: 1.4, transparent: true, opacity: 0.5, roughness: 0.1 }), 0, 1.4, 0, false));
    g.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 16), darkM, 0, 2.6, 0));
    g.add(mesh(new THREE.CapsuleGeometry(0.22, 0.8, 4, 8), std({ color: 0x5a7a60, roughness: 0.8 }), 0, 1.3, 0));
    scene.add(g);
  };
  const rack = (x: number, z: number) => {
    L.cell[z * N + x] = Cell.Prop;
    const g = new THREE.Group(); g.position.set(wx(x), 0, wx(z));
    g.add(mesh(new THREE.BoxGeometry(1.6, 2.4, 1.4), std({ color: 0x15181c, roughness: 0.4, metalness: 0.7 }), 0, 1.2, 0));
    for (let k = 0; k < 8; k++) g.add(mesh(new THREE.BoxGeometry(0.1, 0.06, 0.02), glowB(k % 3 ? 0.3 : 3, k % 2 ? 3 : 1, 1.2), -0.5 + (k % 4) * 0.3, 0.5 + Math.floor(k / 4) * 0.9, 0.71, false));
    scene.add(g);
  };
  // S1 storage
  container(6, 42, 3, 1, 0); container(14, 48, 1, 3, 1); crate(6, 50); crate(7, 50); crate(6, 51); crate(17, 42); crate(12, 44, 2, 1); crate(9, 53);
  barrel(16, 41); barrel(10, 47); barrel(18, 54); pillar(11, 43); pillar(11, 51);
  // S2 corridor + lab
  for (const x of [26, 32, 38, 44, 50]) { pillar(x, 44); pillar(x, 50); }
  crate(29, 46); crate(46, 48); barrel(35, 45); barrel(48, 45); barrel(53, 49);
  rack(37, 53); rack(38, 53); rack(45, 53); rack(46, 53); crate(39, 57); barrel(47, 57);
  // S3 reactor hall: core + catwalk props
  {
    for (let z = 26; z <= 30; z++) for (let x = 37; x <= 42; x++) L.cell[z * N + x] = Cell.Prop;
    const g = new THREE.Group(); g.position.set(wx(39) + 1, 0, wx(28));
    g.add(mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.8, 32), darkM, 0, 0.4, 0));
    g.add(mesh(new THREE.CylinderGeometry(3.2, 3.6, 4.0, 32), cutaway(steelM.clone()), 0, 2.6, 0));
    const core = mesh(new THREE.CylinderGeometry(2.0, 2.0, 4.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 1.6), transparent: true, opacity: 0.85 }), 0, 2.7, 0, false);
    g.add(core);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.add(mesh(new THREE.BoxGeometry(0.5, 4.4, 0.5), yellowM, Math.cos(a) * 3.8, 2.2, Math.sin(a) * 3.8)); }
    scene.add(g);
    L.fixtures.push({ x: wx(39) + 1, z: wx(28), y: 4.8, color: 0x40ffb0, i: 60 });
  }
  for (const [x, z] of [[32, 22], [47, 22], [32, 34], [47, 34]]) pillar(x, z);
  crate(29, 19, 2, 1); crate(49, 19); crate(30, 37); crate(48, 36, 2, 1); barrel(34, 28); barrel(45, 28); barrel(40, 20); barrel(40, 36); barrel(29, 30);
  // S4 cryo
  for (const x of [7, 10, 13, 16]) { tube(x, 7); tube(x, 13); }
  for (let z = 19; z <= 22; z++) { rack(7, z); rack(15, z); }
  crate(19, 26, 2, 1); crate(5, 28); barrel(11, 18); barrel(19, 10); barrel(5, 16); pillar(11, 25);
  // S5 extraction
  container(36, 5, 1, 3, 2); crate(40, 10, 2, 1); crate(48, 4); barrel(44, 9); barrel(39, 4); pillar(46, 7);
  {
    const p = L.pad; L.padMat = glowB(0.2, 2, 0.7);
    scene.add(mesh(new THREE.BoxGeometry(5.6, 0.12, 5.6), darkM, p.x, 0.06, p.z, false));
    const ring = mesh(new THREE.RingGeometry(2.3, 2.6, 40).rotateX(-Math.PI / 2), L.padMat, p.x, 0.14, p.z, false); scene.add(ring);
    L.fixtures.push({ x: p.x, z: p.z, y: 3, color: 0x40ff90, i: 30 });
  }

  // ---- walls (instanced) ----
  {
    const cells: number[] = [];
    for (let i = 0; i < N * N; i++) {
      if (L.cell[i] !== Cell.Wall) continue;
      const x = i % N, z = (i / N) | 0; let edge = false;
      for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (nx >= 0 && nz >= 0 && nx < N && nz < N && L.cell[nz * N + nx] !== Cell.Wall) { edge = true; break; } }
      if (edge) cells.push(i);
    }
    const wm = new THREE.InstancedMesh(texBox(C, WALL_H, C, C, WALL_H), wallM, cells.length);
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(C, 0.15, C), capM, cells.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    cells.forEach((c, k) => {
      const x = wx(c % N), z = wx((c / N) | 0);
      m4.makeTranslation(x, WALL_H / 2, z); wm.setMatrixAt(k, m4); const v = 0.8 + ((c * 7919) % 100) / 100 * 0.3; wm.setColorAt(k, col.setRGB(v, v, v));
      m4.makeTranslation(x, WALL_H + 0.07, z); cm.setMatrixAt(k, m4);
    });
    wm.castShadow = cm.castShadow = true; wm.receiveShadow = true; scene.add(wm, cm);
    // solid mass above non-edge walls (dark roof slab)
    const roof = mesh(new THREE.PlaneGeometry(W * 3, W * 3).rotateX(-Math.PI / 2), std({ color: 0x0d1014, roughness: 1 }), W / 2, -0.02, W / 2, false); scene.add(roof);
  }

  // ---- ceiling light fixtures (emissive bars + floor light pools) ----
  const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const pool = (x: number, z: number, r: number, color: number, k: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.set(x, 0.03, z); m.renderOrder = 2; scene.add(m); };
  const lampBar = glowB(3.2, 3.5, 4);
  const fixtureAt = (cx: number, cz: number, color = 0xcfe4ff) => {
    const x = wx(cx), z = wx(cz);
    scene.add(mesh(new THREE.BoxGeometry(2.2, 0.12, 0.5), darkM, x, 3.6, z, false));
    scene.add(mesh(new THREE.BoxGeometry(2.0, 0.06, 0.3), color === 0xcfe4ff ? lampBar : glowB(4, 0.4, 0.2), x, 3.53, z, false));
    pool(x, z, 6, color, color === 0xcfe4ff ? 0.2 : 0.35);
    L.fixtures.push({ x, z, y: 3.4, color, i: color === 0xcfe4ff ? 32 : 26 });
  };
  const grid = (x0: number, z0: number, x1: number, z1: number, step: number) => { for (let z = z0; z <= z1; z += step) for (let x = x0; x <= x1; x += step) if (L.cell[z * N + x] === Cell.Floor) fixtureAt(x, z); };
  grid(6, 42, 18, 54, 5); grid(23, 47, 55, 47, 5); grid(38, 54, 46, 54, 5); grid(30, 20, 50, 36, 6); grid(6, 6, 20, 28, 6); grid(36, 5, 54, 11, 6);
  for (const [cx, cz] of [[40, 42], [24, 26], [44, 16], [21, 47]]) fixtureAt(cx, cz);
  // emergency lights (red / green) along walls
  for (const [cx, cz, c] of [[4, 47, 0xff2a1a], [55, 45, 0xff2a1a], [28, 28, 0x30ff70], [51, 28, 0x30ff70], [4, 17, 0xff2a1a], [55, 7, 0x30ff70]] as number[][]) {
    const x = wx(cx), z = wx(cz);
    scene.add(mesh(new THREE.SphereGeometry(0.22, 10, 8), glowB(...(c === 0xff2a1a ? [5, 0.3, 0.2] : [0.3, 4, 1]) as [number, number, number]), x, 2.4, z, false));
    pool(x, z, 4, c, 0.35);
  }
  // vents (spawn grates)
  const ventM = std({ color: 0x14181c, roughness: 0.6, metalness: 0.7 });
  for (const s of L.sectors) for (const v of s.vents) {
    const g = new THREE.Group(); g.position.set(v.x, 0.02, v.z);
    g.add(mesh(new THREE.BoxGeometry(1.8, 0.06, 1.8), ventM, 0, 0, 0, false));
    for (let k = 0; k < 5; k++) g.add(mesh(new THREE.BoxGeometry(1.6, 0.08, 0.12), darkM, 0, 0.04, -0.7 + k * 0.35, false));
    scene.add(g); pool(v.x, v.z, 1.6, 0x60ff60, 0.18);
  }

  // ---- pickups placed in the map ----
  L.pickups.push({ x: wx(15), z: wx(44), kind: 'rifle' }, { x: wx(42), z: wx(56), kind: 'shotgun' }, { x: wx(34), z: wx(24), kind: 'ammo' }, { x: wx(18), z: wx(5), kind: 'med' }, { x: wx(30), z: wx(47), kind: 'ammo' }, { x: wx(50), z: wx(32), kind: 'med' });
  // secret room stashes
  for (const [cx, cz] of [[9, 58], [25, 41], [55, 27]]) {
    L.pickups.push({ x: wx(cx), z: wx(cz), kind: 'cash', v: 150 }, { x: wx(cx) + 1.5, z: wx(cz), kind: 'cash', v: 150 }, { x: wx(cx) + 0.4, z: wx(cz) + 1.3, kind: 'armor' }, { x: wx(cx) + 0.5, z: wx(cz) - 1.2, kind: 'ammo' });
  }
  return L;
}
