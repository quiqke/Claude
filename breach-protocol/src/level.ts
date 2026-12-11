import * as THREE from 'three';
import { fogify } from './fog';
import * as T from './textures';

export const W = 48, H = 32;
export const WALL_H = 2.4;

export interface Prop { kind: 'crate' | 'container' | 'pillar' | 'tank' | 'desk' | 'cabinet'; x: number; z: number; x0: number; z0: number; x1: number; z1: number; cover: boolean; opaque: boolean }
export interface Barrel { x: number; z: number; alive: boolean; group: THREE.Group }
export interface Door {
  id: number; cells: [number, number][]; cx: number; cz: number; hx: number; hz: number; a0: number; delta: number;
  state: 'closed' | 'opening' | 'open'; t: number; group: THREE.Group;
}
export interface Spawn { x: number; z: number; ang: number; patrol?: { x: number; z: number }[] }

export function texBox(w: number, h: number, d: number, tile = 1): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v; uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
  }
  return g;
}

const std = (o: THREE.MeshStandardMaterialParameters) => fogify(new THREE.MeshStandardMaterial(o));

export class Level {
  solid = new Uint8Array(W * H);
  blockMove = new Uint8Array(W * H);
  opaque = new Uint8Array(W * H);
  props: Prop[] = [];
  coverProps: Prop[] = [];
  doors: Door[] = [];
  doorAt = new Map<number, Door>();
  barrels: Barrel[] = [];
  lamps: { light: THREE.SpotLight; base: number; flick: number }[] = [];
  opSpawns: Spawn[] = [{ x: 4.5, z: 27.5, ang: Math.PI / 2 }, { x: 6.5, z: 28.5, ang: Math.PI / 2 }];
  enemySpawns: Spawn[] = [
    { x: 24, z: 25, ang: -Math.PI / 2, patrol: [{ x: 24, z: 25 }, { x: 30.5, z: 26 }] },
    { x: 40, z: 21, ang: Math.PI },
    { x: 19, z: 4.5, ang: 0 },
    { x: 25.5, z: 11.5, ang: -Math.PI / 2, patrol: [{ x: 25.5, z: 11.5 }, { x: 21, z: 12 }] },
    { x: 37.5, z: 6.5, ang: -Math.PI / 2 },
    { x: 44.5, z: 10, ang: Math.PI },
  ];
  intel = { x: 42.5, z: 3.8, taken: false, group: new THREE.Group(), light: null as THREE.PointLight | null };
  private doorLeafs: THREE.Object3D[] = [];
  private time = 0;

  idx(x: number, z: number) { return Math.max(0, Math.min(H - 1, Math.floor(z))) * W + Math.max(0, Math.min(W - 1, Math.floor(x))); }
  closedDoorAt(ix: number, iz: number): Door | null {
    const d = this.doorAt.get(iz * W + ix); return d && d.state === 'closed' ? d : null;
  }
  /** Cell is a hard obstacle for collision (walls, props, closed doors). */
  hard(ix: number, iz: number) {
    if (ix < 0 || iz < 0 || ix >= W || iz >= H) return true;
    return this.blockMove[iz * W + ix] === 1 || !!this.closedDoorAt(ix, iz);
  }
  isOpaque(ix: number, iz: number) {
    if (ix < 0 || iz < 0 || ix >= W || iz >= H) return true;
    return this.opaque[iz * W + ix] === 1 || !!this.closedDoorAt(ix, iz);
  }
  /** Grid line-of-sight (end cell is exempt so walls can be "seen"). */
  los(x0: number, z0: number, x1: number, z1: number): boolean {
    let cx = Math.floor(x0), cz = Math.floor(z0);
    const ex = Math.floor(x1), ez = Math.floor(z1);
    if (cx === ex && cz === ez) return true;
    const dx = x1 - x0, dz = z1 - z0;
    const sx = Math.sign(dx), sz = Math.sign(dz);
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdz = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tx = dx > 0 ? (cx + 1 - x0) * tdx : dx < 0 ? (x0 - cx) * tdx : Infinity;
    let tz = dz > 0 ? (cz + 1 - z0) * tdz : dz < 0 ? (z0 - cz) * tdz : Infinity;
    for (let n = 0; n < 90; n++) {
      if (tx < tz) { cx += sx; tx += tdx; } else { cz += sz; tz += tdz; }
      if (cx === ex && cz === ez) return true;
      if (this.isOpaque(cx, cz)) return false;
    }
    return true;
  }
  rayLen(x: number, z: number, ang: number, max: number): number {
    const dx = Math.sin(ang), dz = Math.cos(ang);
    for (let d = 0.4; d < max; d += 0.2) if (this.isOpaque(Math.floor(x + dx * d), Math.floor(z + dz * d))) return d;
    return max;
  }
  coverNear(x: number, z: number): { prop: Prop; dist: number; nx: number; nz: number }[] {
    const out: { prop: Prop; dist: number; nx: number; nz: number }[] = [];
    for (const p of this.coverProps) {
      const cx = Math.max(p.x0, Math.min(p.x1, x)), cz = Math.max(p.z0, Math.min(p.z1, z));
      const d = Math.hypot(cx - x, cz - z);
      if (d < 0.95) out.push({ prop: p, dist: d, nx: (cx - x) / (d || 1), nz: (cz - z) / (d || 1) });
    }
    return out;
  }
  breach(d: Door) {
    if (d.state !== 'closed') return;
    d.state = 'opening'; d.t = 0;
  }
  update(dt: number) {
    this.time += dt;
    for (const d of this.doors) {
      if (d.state === 'opening') {
        d.t = Math.min(1, d.t + dt / 0.32);
        const t = d.t, e = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); // easeOutBack
        d.group.rotation.y = d.a0 + d.delta * e;
        if (d.t >= 1) { d.state = 'open'; for (const [x, z] of d.cells) this.doorAt.delete(z * W + x); }
      }
    }
    for (const l of this.lamps) l.light.intensity = l.base * (1 - l.flick * (0.5 + 0.5 * Math.sin(this.time * 37 + l.base) * Math.sin(this.time * 11.3)) * (Math.sin(this.time * 2.1) > 0.6 ? 1 : 0.15));
    const g = this.intel.group;
    if (!this.intel.taken) { g.position.y = 0.92 + Math.sin(this.time * 2) * 0.06; g.rotation.y = this.time * 0.8; }
    if (this.intel.light) this.intel.light.intensity = this.intel.taken ? 0 : 6 + Math.sin(this.time * 3) * 1.5;
  }
}

export function buildLevel(scene: THREE.Scene): Level {
  const L = new Level();
  const fillRect = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { L.solid[z * W + x] = 1; L.blockMove[z * W + x] = 1; L.opaque[z * W + x] = 1; } };
  // ---- layout ----
  fillRect(0, 0, W - 1, 0); fillRect(0, H - 1, W - 1, H - 1); fillRect(0, 0, 0, H - 1); fillRect(W - 1, 0, W - 1, H - 1);
  fillRect(0, 0, 12, 13);
  fillRect(12, 14, 12, H - 1);
  fillRect(12, 15, W - 1, 15);
  fillRect(29, 1, 29, 14);
  const carve = (x: number, z: number) => { const i = z * W + x; L.solid[i] = 0; L.blockMove[i] = 0; L.opaque[i] = 0; };
  const doorDefs = [
    { cells: [[12, 25], [12, 26]] as [number, number][], cx: 12.5, cz: 26, hx: 12.5, hz: 27, a0: Math.PI / 2, delta: -1.75, vert: true },
    { cells: [[20, 15], [21, 15]] as [number, number][], cx: 21, cz: 15.5, hx: 20, hz: 15.5, a0: 0, delta: 1.75, vert: false },
    { cells: [[29, 7], [29, 8]] as [number, number][], cx: 29.5, cz: 8, hx: 29.5, hz: 9, a0: Math.PI / 2, delta: -1.75, vert: true },
  ];

  const addProp = (kind: Prop['kind'], x0c: number, z0c: number, w: number, d: number, cover: boolean, opaque: boolean) => {
    const p: Prop = { kind, x: x0c + w / 2, z: z0c + d / 2, x0: x0c, z0: z0c, x1: x0c + w, z1: z0c + d, cover, opaque };
    for (let z = z0c; z < z0c + d; z++) for (let x = x0c; x < x0c + w; x++) { L.blockMove[z * W + x] = 1; if (opaque) L.opaque[z * W + x] = 1; }
    L.props.push(p); if (cover) L.coverProps.push(p);
    return p;
  };

  // ---- materials ----
  T.reseed(11);
  const floorP = T.repeat(T.concreteFloor(512), 12, 8);
  const floorM = std({ map: floorP.map, normalMap: floorP.normalMap, roughnessMap: floorP.roughnessMap, roughness: 1, metalness: 0.05, normalScale: new THREE.Vector2(0.6, 0.6) });
  const wallP = T.wallPanel(512);
  const wallM = std({ map: wallP.map, normalMap: wallP.normalMap, roughnessMap: wallP.roughnessMap, roughness: 1, metalness: 0.02 });
  const capM = std({ color: 0x15181b, roughness: 0.8, metalness: 0.2 });
  const contM = [0x8a3a2a, 0x2c5a78, 0x3d6a4a, 0x9a7a2a].map((c) => { const p = T.containerMetal(c, 512); return std({ map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, metalness: 0.55, normalScale: new THREE.Vector2(1.1, 1.1) }); });
  const woodP = T.woodPlanks(512);
  const woodM = std({ map: woodP.map, normalMap: woodP.normalMap, roughnessMap: woodP.roughnessMap, roughness: 1, metalness: 0.0 });
  const doorP = T.steelDoor(512);
  const doorM = std({ map: doorP.map, normalMap: doorP.normalMap, roughnessMap: doorP.roughnessMap, roughness: 1, metalness: 0.7 });
  const steelM = std({ color: 0x4a5058, roughness: 0.45, metalness: 0.85, normalMap: T.brushed(), normalScale: new THREE.Vector2(0.6, 0.6) });
  const darkM = std({ color: 0x1a1d20, roughness: 0.6, metalness: 0.6 });
  const yellowM = std({ color: 0xd6a418, roughness: 0.5, metalness: 0.3 });
  const tankM = std({ color: 0x3c4b57, roughness: 0.4, metalness: 0.75, normalMap: T.brushed(), normalScale: new THREE.Vector2(0.8, 0.8) });
  const barrelM = std({ color: 0xb02a1e, roughness: 0.38, metalness: 0.6 });
  const deskM = std({ color: 0x3a2a1e, roughness: 0.55, metalness: 0.1 });
  const cabM = std({ color: 0x4d5a52, roughness: 0.5, metalness: 0.6 });
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o;
  };

  // ---- floor / outside ----
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), floorM);
  floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true; scene.add(floor);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0a0d12, roughness: 0.9 }));
  outside.position.set(W / 2, -0.05, H / 2); outside.receiveShadow = true; scene.add(outside);

  // ---- markings decal ----
  {
    const S = 24, c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    const x = c.getContext('2d')!;
    x.strokeStyle = 'rgba(130,210,255,0.10)'; x.lineWidth = 1.5;
    for (let i = 0; i <= W; i += 4) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, H * S); x.stroke(); }
    for (let j = 0; j <= H; j += 4) { x.beginPath(); x.moveTo(0, j * S); x.lineTo(W * S, j * S); x.stroke(); }
    x.strokeStyle = 'rgba(160,230,255,0.28)'; x.lineWidth = 2;
    for (let i = 0; i <= W; i += 4) for (let j = 0; j <= H; j += 4) { x.beginPath(); x.moveTo(i * S - 6, j * S); x.lineTo(i * S + 6, j * S); x.moveTo(i * S, j * S - 6); x.lineTo(i * S, j * S + 6); x.stroke(); }
    const room = (a: number, b: number, c2: number, d: number) => { x.setLineDash([]); x.strokeStyle = 'rgba(232,184,30,0.62)'; x.lineWidth = 0.13 * S; x.strokeRect((a + 0.5) * S, (b + 0.5) * S, (c2 - a - 1) * S, (d - b - 1) * S); };
    room(1, 14, 12, 31); room(13, 16, 47, 31); room(13, 1, 29, 15); room(30, 1, 47, 15);
    x.setLineDash([S * 0.9, S * 0.7]); x.strokeStyle = 'rgba(235,235,235,0.35)'; x.lineWidth = 0.1 * S;
    for (const zz of [21, 29]) { x.beginPath(); x.moveTo(14 * S, zz * S); x.lineTo(46 * S, zz * S); x.stroke(); }
    x.setLineDash([]);
    x.fillStyle = 'rgba(235,235,235,0.22)'; x.textAlign = 'center';
    x.font = `bold ${S * 1.7}px Arial`; x.fillText('COLD CARGO // BAY 3', 31 * S, 20.2 * S);
    x.font = `bold ${S * 1.3}px Arial`; x.fillText('PIER 14', 6.5 * S, 17.8 * S); x.fillText('PUMP STATION', 21 * S, 3.4 * S); x.fillText('SITE OFFICE', 38.5 * S, 13.7 * S);
    x.font = `bold ${S * 1.0}px Arial`; x.fillStyle = 'rgba(235,235,235,0.18)'; x.fillText('B-07', 17 * S, 29.6 * S); x.fillText('B-08', 44 * S, 29.6 * S);
    // hazard stripes at doors
    for (const d of doorDefs) {
      x.save(); x.beginPath();
      if (d.vert) x.rect((d.cx - 1.3) * S, (d.cz - 1) * S, 2.6 * S, 2 * S); else x.rect((d.cx - 1) * S, (d.cz - 1.3) * S, 2 * S, 2.6 * S);
      x.clip(); x.strokeStyle = 'rgba(220,170,20,0.55)'; x.lineWidth = 7;
      for (let k = -60; k < 120; k += 14) { x.beginPath(); x.moveTo(d.cx * S - 60 + k, d.cz * S - 60); x.lineTo(d.cx * S + 60 + k, d.cz * S + 60); x.stroke(); }
      x.restore();
    }
    // arrows
    x.fillStyle = 'rgba(235,235,235,0.22)';
    for (const [ax, az] of [[16, 24.5], [26, 17], [43, 26]]) { x.save(); x.translate(ax * S, az * S); x.beginPath(); x.moveTo(0, -S * 0.6); x.lineTo(S * 1.4, 0); x.lineTo(0, S * 0.6); x.closePath(); x.fill(); x.fillRect(-S * 1.2, -S * 0.2, S * 1.3, S * 0.4); x.restore(); }
    // puddles
    T.reseed(5);
    for (let k = 0; k < 16; k++) {
      const px = (14 + T.R() * 32) * S, pz = (2 + T.R() * 28) * S, rx = (0.8 + T.R() * 1.8) * S;
      const g = x.createRadialGradient(px, pz, 0, px, pz, rx);
      g.addColorStop(0, 'rgba(8,12,18,0.55)'); g.addColorStop(0.75, 'rgba(8,12,18,0.4)'); g.addColorStop(1, 'rgba(8,12,18,0)');
      x.fillStyle = g; x.save(); x.translate(px, pz); x.scale(1, 0.55 + T.R() * 0.3); x.translate(-px, -pz); x.beginPath(); x.arc(px, pz, rx, 0, 6.3); x.fill(); x.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), fogify(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    decal.position.set(W / 2, 0.012, H / 2); decal.receiveShadow = true; scene.add(decal);
  }

  // ---- doors ----
  doorDefs.forEach((dd, id) => {
    for (const [x, z] of dd.cells) carve(x, z);
    const d: Door = { id, cells: dd.cells, cx: dd.cx, cz: dd.cz, hx: dd.hx, hz: dd.hz, a0: dd.a0, delta: dd.delta, state: 'closed', t: 0, group: new THREE.Group() };
    d.group.position.set(dd.hx, 0, dd.hz); d.group.rotation.y = dd.a0;
    const leaf = mesh(texBox(1.9, 2.2, 0.16, 1.9), doorM, 0.97, 1.1, 0);
    d.group.add(leaf);
    d.group.add(mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), steelM, 1.55, 1.05, 0.12));
    d.group.add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.2), darkM, 1.7, 1.05, 0.0));
    scene.add(d.group);
    // frame posts + lintel
    const fx = dd.vert ? 0.0 : 1, fz = dd.vert ? 1 : 0;
    for (const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(dd.vert ? 1.1 : 0.2, 2.4, dd.vert ? 0.2 : 1.1), darkM, dd.cx + fx * s * 1.0, 1.2, dd.cz + fz * s * 1.0));
    scene.add(mesh(new THREE.BoxGeometry(dd.vert ? 1.1 : 2.2, 0.25, dd.vert ? 2.2 : 1.1), darkM, dd.cx, 2.28, dd.cz));
    L.doors.push(d); for (const [x, z] of dd.cells) L.doorAt.set(z * W + x, d);
  });

  // ---- walls ----
  {
    const cells: number[] = []; for (let i = 0; i < W * H; i++) if (L.solid[i]) cells.push(i);
    const wm = new THREE.InstancedMesh(texBox(1, WALL_H, 1, 1), wallM, cells.length);
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.02, 0.1, 1.02), capM, cells.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    cells.forEach((c, k) => {
      const x = c % W + 0.5, z = Math.floor(c / W) + 0.5;
      m4.makeTranslation(x, WALL_H / 2, z); wm.setMatrixAt(k, m4);
      const v = 0.78 + ((c * 7919) % 100) / 100 * 0.35; wm.setColorAt(k, col.setRGB(v, v, v));
      m4.makeTranslation(x, WALL_H + 0.05, z); cm.setMatrixAt(k, m4);
    });
    wm.castShadow = true; wm.receiveShadow = true; cm.castShadow = true; cm.receiveShadow = true;
    scene.add(wm, cm);
  }

  // ---- props ----
  const crate = (x: number, z: number, w = 1, d = 1, h = 1.0) => {
    addProp('crate', x, z, w, d, true, false);
    const g = new THREE.Group(); g.position.set(x + w / 2, 0, z + d / 2); g.rotation.y = ((x * 31 + z * 17) % 7 - 3) * 0.012;
    g.add(mesh(texBox(w * 0.96, h, d * 0.96, 1), woodM, 0, h / 2, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.1, h + 0.02, 0.1), darkM, sx * w * 0.48, h / 2, sz * d * 0.48));
    g.add(mesh(new THREE.BoxGeometry(w * 0.99, 0.08, d * 0.99), darkM, 0, h, 0));
    scene.add(g);
  };
  const container = (x: number, z: number, w: number, d: number, ci: number) => {
    addProp('container', x, z, w, d, true, true);
    const h = 2.3, g = new THREE.Group(); g.position.set(x + w / 2, 0, z + d / 2);
    g.add(mesh(texBox(w * 0.98, h, d * 0.96, 2), contM[ci], 0, h / 2 + 0.1, 0));
    g.add(mesh(new THREE.BoxGeometry(w * 0.98, 0.08, d * 0.96), darkM, 0, 0.06, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [0.12, h + 0.08]) g.add(mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), darkM, sx * (w * 0.49 - 0.1), yy, sz * (d * 0.48 - 0.1)));
    const along = w >= d;
    for (const s of [-1, 1]) for (const o of [-0.12, 0.12]) g.add(mesh(new THREE.BoxGeometry(along ? 0.05 : 0.05, h - 0.1, 0.05), steelM, along ? s * (w * 0.49) : o * 2, h / 2 + 0.1, along ? o * 2 : s * (d * 0.48)));
    scene.add(g);
  };
  const pillar = (x: number, z: number) => {
    addProp('pillar', x, z, 1, 1, true, true);
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.BoxGeometry(0.62, WALL_H + 0.2, 0.62), steelM, 0, (WALL_H + 0.2) / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(0.68, 0.7, 0.68), yellowM, 0, 0.35, 0));
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), darkM, 0, 0.06, 0));
    scene.add(g);
  };
  const tank = (x: number, z: number) => {
    addProp('tank', x, z, 3, 3, true, true);
    const g = new THREE.Group(); g.position.set(x + 1.5, 0, z + 1.5);
    g.add(mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.2, 28), tankM, 0, 1.1, 0));
    g.add(mesh(new THREE.TorusGeometry(1.36, 0.06, 6, 28).rotateX(Math.PI / 2), darkM, 0, 0.5, 0));
    g.add(mesh(new THREE.TorusGeometry(1.36, 0.06, 6, 28).rotateX(Math.PI / 2), darkM, 0, 1.7, 0));
    g.add(mesh(new THREE.SphereGeometry(1.35, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), tankM, 0, 2.2, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.4, 8), steelM, 1.0, 2.9, 0.2));
    scene.add(g);
  };
  const desk = (x: number, z: number, w: number, d: number) => {
    addProp('desk', x, z, w, d, true, false);
    const g = new THREE.Group(); g.position.set(x + w / 2, 0, z + d / 2);
    g.add(mesh(new THREE.BoxGeometry(w * 0.98, 0.08, d * 0.95), deskM, 0, 0.85, 0));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.85, d * 0.9), darkM, sx * (w * 0.46), 0.42, 0));
    g.add(mesh(new THREE.BoxGeometry(w * 0.9, 0.5, 0.06), darkM, 0, 0.55, -d * 0.4));
    scene.add(g); return g;
  };
  const cabinet = (x: number, z: number) => {
    addProp('cabinet', x, z, 1, 1, true, true);
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.BoxGeometry(0.9, 1.7, 0.85), cabM, 0, 0.85, 0));
    for (const yy of [0.35, 0.9, 1.45]) g.add(mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), darkM, 0, yy, 0.44));
    scene.add(g);
  };
  const barrel = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.0, 16), barrelM, 0, 0.5, 0));
    for (const yy of [0.25, 0.75]) g.add(mesh(new THREE.TorusGeometry(0.385, 0.03, 6, 16).rotateX(Math.PI / 2), darkM, 0, yy, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), darkM, 0, 1.01, 0));
    const hz = mesh(new THREE.BoxGeometry(0.26, 0.26, 0.02), std({ map: T.sign(['FUEL'], '#e8c11a', '#1a1a1a', 64, 64), roughness: 0.6 }), 0, 0.5, 0.385); g.add(hz);
    scene.add(g); L.barrels.push({ x: x + 0.5, z: z + 0.5, alive: true, group: g }); L.blockMove[z * W + x] = 1;
  };

  // spawn room (PIER 14)
  crate(3, 19, 2, 1); crate(8, 17, 1, 1); crate(9, 22, 1, 1); crate(2, 24, 1, 1); barrel(10, 29); barrel(10, 28); pillar(6, 23);
  // cargo hall
  container(16, 18, 6, 2, 0); container(26, 22, 6, 2, 1); container(36, 18, 6, 2, 2); container(33, 26, 5, 2, 3);
  crate(15, 22); crate(24, 27, 2, 1); crate(34, 22); crate(44, 24, 1, 2); crate(18, 28); crate(28, 17); crate(41, 28, 2, 1);
  pillar(23, 20); pillar(32, 19); pillar(40, 24); pillar(14, 16);
  barrel(45, 29); barrel(44, 29); barrel(14, 29); barrel(31, 17); barrel(39, 22);
  // pump station
  tank(20, 5); pillar(15, 5); pillar(25, 4); pillar(16, 10); pillar(25, 9);
  crate(14, 13, 2, 1); crate(26, 2, 1, 1); crate(27, 13); barrel(14, 2); barrel(27, 12); barrel(22, 11);
  // office
  const deskG = desk(40, 3, 3, 1.4); void deskG;
  cabinet(31, 1); cabinet(32, 1); cabinet(33, 1); cabinet(45, 8); desk(35, 8, 3, 1);
  crate(44, 12, 2, 1); crate(31, 12); barrel(45, 1);

  // intel folder
  {
    const g = L.intel.group; g.position.set(L.intel.x, 0.92, L.intel.z);
    const folder = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.38), new THREE.MeshStandardMaterial({ color: 0x1a2a30, emissive: new THREE.Color(0x4ad8ff), emissiveIntensity: 3.2, roughness: 0.4 }));
    g.add(folder);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.056, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) })));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.1, 1.8), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 1.7; g.add(beam);
    scene.add(g);
    const pl = new THREE.PointLight(0x4ad8ff, 6, 7, 1.6); pl.position.set(L.intel.x, 1.6, L.intel.z); scene.add(pl); L.intel.light = pl;
  }

  // ---- catwalk beams + lamps ----
  const lampDefs = [
    { x: 20, z: 24, shadow: true }, { x: 34, z: 21, shadow: true }, { x: 42, z: 27, shadow: false },
    { x: 17, z: 8, shadow: true }, { x: 38, z: 9, shadow: false }, { x: 6, z: 22, shadow: false },
  ];
  for (const l of lampDefs) {
    const g = new THREE.Group(); g.position.set(l.x, 0, l.z);
    g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 5), darkM, 0, 3.55, 0, false));
    g.add(mesh(new THREE.ConeGeometry(0.5, 0.35, 16, 1, true), darkM, 0, 3.0, 0, false));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.8) }));
    bulb.position.y = 2.88; g.add(bulb);
    scene.add(g);
    const sp = new THREE.SpotLight(0xffc98a, 70, 26, 1.15, 0.75, 1.7);
    sp.position.set(l.x, 3.1, l.z); sp.target.position.set(l.x, 0, l.z);
    if (l.shadow) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.05; sp.shadow.camera.near = 0.5; sp.shadow.camera.far = 24; }
    scene.add(sp, sp.target);
    L.lamps.push({ light: sp, base: 70, flick: l.x === 38 || l.x === 6 ? 0.7 : 0 });
  }
  for (const [x, z, len, along] of [[24, 22.5, 30, 'x'], [38, 10, 16, 'x'], [21, 8, 14, 'x'], [24, 18, 0, '']] as [number, number, number, string][]) {
    if (!len) continue;
    scene.add(mesh(new THREE.BoxGeometry(along === 'x' ? len : 0.3, 0.3, along === 'x' ? 0.3 : len), steelM, x, 3.65, z, false));
  }

  // ---- wall signs ----
  const signAt = (lines: string[], bg: string, fg: string, x: number, z: number, ry: number) => {
    const m = mesh(new THREE.PlaneGeometry(1.6, 0.8), std({ map: T.sign(lines, bg, fg), roughness: 0.6, metalness: 0.2 }), x, 1.7, z, false);
    m.rotation.y = ry; scene.add(m);
  };
  signAt(['DANGER', 'HIGH VOLTAGE'], '#c9a014', '#151515', 24, 16.02, 0);
  signAt(['BAY 3', 'COLD CARGO'], '#16384e', '#e8f6ff', 36, 16.02, 0);
  signAt(['EXIT'], '#0e5a2a', '#e8ffe8', 11.98, 22, -Math.PI / 2);
  signAt(['PUMP', 'STATION'], '#4a1a14', '#ffe6d6', 16, 1.02, 0);
  signAt(['MANAGER'], '#222a30', '#d6e6f0', 36, 1.02, 0);
  return L;
}
