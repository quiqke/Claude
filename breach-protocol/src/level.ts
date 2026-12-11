import * as THREE from 'three';
import { fogify } from './fog';
import * as T from './textures';

export const W = 84, H = 58;
export const WALL_H = 2.4;

export interface Prop { kind: 'crate' | 'container' | 'pillar' | 'tank' | 'desk' | 'cabinet' | 'truck' | 'glass' | 'forklift' | 'gen'; x: number; z: number; x0: number; z0: number; x1: number; z1: number; cover: boolean; opaque: boolean }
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
  opSpawns: Spawn[] = [{ x: 7.5, z: 46.5, ang: Math.PI }, { x: 9.5, z: 47.5, ang: Math.PI }];
  enemySpawns: Spawn[] = [
    { x: 33.5, z: 45.5, ang: Math.PI, patrol: [{ x: 33.5, z: 45.5 }, { x: 38.5, z: 52.5 }] },
    { x: 49.5, z: 45.5, ang: -Math.PI / 2 },
    { x: 67, z: 51, ang: Math.PI, patrol: [{ x: 67, z: 51 }, { x: 77, z: 41 }] },
    { x: 18.5, z: 23.5, ang: 0 },
    { x: 34.5, z: 30.5, ang: -Math.PI / 2, patrol: [{ x: 34.5, z: 30.5 }, { x: 24.5, z: 35 }] },
    { x: 41.5, z: 20.5, ang: Math.PI / 2 },
    { x: 57.5, z: 30.5, ang: -Math.PI / 2 },
    { x: 49.5, z: 20.5, ang: 0 },
    { x: 70.5, z: 29, ang: Math.PI, patrol: [{ x: 70.5, z: 29 }, { x: 77.5, z: 20.5 }] },
    { x: 12.5, z: 8.5, ang: 0 },
    { x: 40.5, z: 7.5, ang: -Math.PI / 2 },
    { x: 50.5, z: 12.5, ang: Math.PI },
    { x: 70.5, z: 9.5, ang: Math.PI / 2 },
  ];
  intel = { x: 76.5, z: 5.6, taken: false, group: new THREE.Group(), light: null as THREE.PointLight | null };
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

export function buildLevel(scene: THREE.Scene, lowGfx = false): Level {
  const L = new Level();
  const setCell = (x: number, z: number, v: number) => { const i = z * W + x; L.solid[i] = v; L.blockMove[i] = v; L.opaque[i] = v; };
  const fillRect = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) setCell(x, z, 1); };
  // ---- layout: exterior yard (south) + warehouse with 6 rooms (north) ----
  fillRect(0, 0, W - 1, 0); fillRect(0, H - 1, W - 1, H - 1); fillRect(0, 0, 0, H - 1); fillRect(W - 1, 0, W - 1, H - 1);
  fillRect(0, 0, W - 1, 2); fillRect(0, 0, 2, 38); fillRect(81, 0, W - 1, 38);
  fillRect(2, 38, 81, 38);          // south facade
  fillRect(2, 17, 81, 17);          // north/south split
  fillRect(29, 3, 29, 16); fillRect(56, 3, 56, 16);   // sorting | office | vault
  fillRect(45, 18, 45, 37); fillRect(62, 18, 62, 37); // hall | checkpoint | generators
  const D = (x: number, z: number, vert: boolean, swing: number) => vert
    ? { cells: [[x, z], [x, z + 1]] as [number, number][], cx: x + 0.5, cz: z + 1, hx: x + 0.5, hz: z + 2, a0: Math.PI / 2, delta: -1.75 * swing, vert }
    : { cells: [[x, z], [x + 1, z]] as [number, number][], cx: x + 1, cz: z + 0.5, hx: x, hz: z + 0.5, a0: 0, delta: 1.75 * swing, vert };
  const doorDefs = [
    D(34, 38, false, 1),   // front loading gate (opens inward / north)
    D(70, 38, false, 1),   // side maintenance door
    D(14, 17, false, 1),   // hall -> sorting
    D(50, 17, false, 1),   // checkpoint -> office
    D(74, 17, false, 1),   // generators -> vault
    D(29, 9, true, 1),     // sorting -> office
    D(56, 6, true, 1),     // office -> vault
    D(45, 27, true, 1),    // hall -> checkpoint
    D(62, 21, true, 1),    // checkpoint -> generators
  ];
  const addProp = (kind: Prop['kind'], x0c: number, z0c: number, w: number, d: number, cover: boolean, opaque: boolean) => {
    const p: Prop = { kind, x: x0c + w / 2, z: z0c + d / 2, x0: x0c, z0: z0c, x1: x0c + w, z1: z0c + d, cover, opaque };
    for (let z = z0c; z < z0c + d; z++) for (let x = x0c; x < x0c + w; x++) { L.blockMove[z * W + x] = 1; if (opaque) L.opaque[z * W + x] = 1; }
    L.props.push(p); if (cover) L.coverProps.push(p);
    return p;
  };

  // ---- materials ----
  T.reseed(11);
  const floorP = T.repeat(T.concreteFloor(512), W / 4, H / 4);
  const floorM = std({ map: floorP.map, normalMap: floorP.normalMap, roughnessMap: floorP.roughnessMap, roughness: 1, metalness: 0.05, normalScale: new THREE.Vector2(0.6, 0.6) });
  const wallP = T.wallPanel(512);
  const wallM = std({ map: wallP.map, normalMap: wallP.normalMap, roughnessMap: wallP.roughnessMap, roughness: 1, metalness: 0.02 });
  const capM = std({ color: 0x2a3036, roughness: 0.8, metalness: 0.2 });
  const contM = [0x8a3a2a, 0x2c5a78, 0x3d6a4a, 0x9a7a2a, 0x6a6e72].map((c) => { const p = T.containerMetal(c, 512); return std({ map: p.map, normalMap: p.normalMap, roughnessMap: p.roughnessMap, roughness: 1, metalness: 0.55, normalScale: new THREE.Vector2(1.1, 1.1) }); });
  const woodP = T.woodPlanks(512);
  const woodM = std({ map: woodP.map, normalMap: woodP.normalMap, roughnessMap: woodP.roughnessMap, roughness: 1, metalness: 0.0 });
  const doorP = T.steelDoor(512);
  const doorM = std({ map: doorP.map, normalMap: doorP.normalMap, roughnessMap: doorP.roughnessMap, roughness: 1, metalness: 0.7 });
  const steelM = std({ color: 0x5a616a, roughness: 0.45, metalness: 0.85, normalMap: T.brushed(), normalScale: new THREE.Vector2(0.6, 0.6) });
  const darkM = std({ color: 0x23272b, roughness: 0.6, metalness: 0.6 });
  const yellowM = std({ color: 0xd6a418, roughness: 0.5, metalness: 0.3 });
  const tankM = std({ color: 0x3c4b57, roughness: 0.4, metalness: 0.75, normalMap: T.brushed(), normalScale: new THREE.Vector2(0.8, 0.8) });
  const barrelM = std({ color: 0xb02a1e, roughness: 0.38, metalness: 0.6 });
  const deskM = std({ color: 0x4a3626, roughness: 0.55, metalness: 0.1 });
  const cabM = std({ color: 0x55625a, roughness: 0.5, metalness: 0.6 });
  const rackM = std({ color: 0x15181c, roughness: 0.4, metalness: 0.7 });
  const glassM = fogify(new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false }));
  const truckM = [0xd8d4c8, 0x2b4a7a].map((c) => std({ color: c, roughness: 0.35, metalness: 0.5 }));
  const tireM = std({ color: 0x111214, roughness: 0.9 });
  const ledM = [0x30ff8a, 0x38b8ff, 0xffb030].map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.5) }));
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, cast = true) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; return o;
  };

  // ---- floor / outside / water ----
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), floorM);
  floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true; scene.add(floor);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(500, 500).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.9 }));
  outside.position.set(W / 2, -0.05, H / 2); outside.receiveShadow = true; scene.add(outside);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(500, 120).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0b1a26, roughness: 0.08, metalness: 0.6 }));
  water.position.set(W / 2, -0.6, H + 60); scene.add(water);
  for (let x = 4; x < W; x += 8) scene.add(mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.7, 10), yellowM, x, 0.35, H - 0.5));

  // ---- markings decal ----
  {
    const S = 24, c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    const x = c.getContext('2d')!;
    // exterior asphalt tint
    x.fillStyle = 'rgba(10,14,20,0.35)'; x.fillRect(0, 39 * S, W * S, (H - 39) * S);
    x.strokeStyle = 'rgba(130,210,255,0.10)'; x.lineWidth = 1.5;
    for (let i = 0; i <= W; i += 4) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, H * S); x.stroke(); }
    for (let j = 0; j <= H; j += 4) { x.beginPath(); x.moveTo(0, j * S); x.lineTo(W * S, j * S); x.stroke(); }
    x.strokeStyle = 'rgba(160,230,255,0.3)'; x.lineWidth = 2;
    for (let i = 0; i <= W; i += 4) for (let j = 0; j <= H; j += 4) { x.beginPath(); x.moveTo(i * S - 6, j * S); x.lineTo(i * S + 6, j * S); x.moveTo(i * S, j * S - 6); x.lineTo(i * S, j * S + 6); x.stroke(); }
    const room = (a: number, b: number, c2: number, d: number) => { x.setLineDash([]); x.strokeStyle = 'rgba(232,184,30,0.62)'; x.lineWidth = 0.13 * S; x.strokeRect((a + 0.5) * S, (b + 0.5) * S, (c2 - a - 1) * S, (d - b - 1) * S); };
    room(3, 18, 45, 38); room(46, 18, 62, 38); room(63, 18, 81, 38); room(3, 3, 29, 17); room(30, 3, 56, 17); room(57, 3, 81, 17);
    // yard truck bays
    x.strokeStyle = 'rgba(240,240,240,0.4)'; x.lineWidth = 0.12 * S;
    for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo((14 + i * 8) * S, 40 * S); x.lineTo((14 + i * 8) * S, 47 * S); x.stroke(); }
    x.setLineDash([S * 0.9, S * 0.7]); x.strokeStyle = 'rgba(235,235,235,0.35)'; x.lineWidth = 0.1 * S;
    for (const zz of [26, 34]) { x.beginPath(); x.moveTo(4 * S, zz * S); x.lineTo(44 * S, zz * S); x.stroke(); }
    x.beginPath(); x.moveTo(3 * S, 50 * S); x.lineTo(80 * S, 50 * S); x.stroke();
    x.setLineDash([]);
    x.fillStyle = 'rgba(235,235,235,0.22)'; x.textAlign = 'center';
    x.font = `bold ${S * 2}px Arial`; x.fillText('PIER 14', 10 * S, 47 * S); x.fillText('COLD CARGO // MAIN HALL', 24 * S, 24 * S);
    x.font = `bold ${S * 1.2}px Arial`;
    x.fillText('SECURITY CHECKPOINT', 54 * S, 36 * S); x.fillText('GENERATORS / SERVERS', 72 * S, 36 * S);
    x.fillText('CARGO SORTING', 16 * S, 15.5 * S); x.fillText('EXECUTIVE OFFICE', 43 * S, 15.5 * S); x.fillText('CONTRABAND VAULT', 69 * S, 15.5 * S);
    x.fillText('FRONT GATE', 35 * S, 41.2 * S); x.fillText('MAINT.', 71 * S, 41.2 * S);
    for (const d of doorDefs) {
      x.save(); x.beginPath();
      if (d.vert) x.rect((d.cx - 1.3) * S, (d.cz - 1) * S, 2.6 * S, 2 * S); else x.rect((d.cx - 1) * S, (d.cz - 1.3) * S, 2 * S, 2.6 * S);
      x.clip(); x.strokeStyle = 'rgba(220,170,20,0.6)'; x.lineWidth = 7;
      for (let k = -60; k < 120; k += 14) { x.beginPath(); x.moveTo(d.cx * S - 60 + k, d.cz * S - 60); x.lineTo(d.cx * S + 60 + k, d.cz * S + 60); x.stroke(); }
      x.restore();
    }
    T.reseed(5);
    for (let k = 0; k < 40; k++) {
      const px = (4 + T.R() * 76) * S, pz = (4 + T.R() * 51) * S, rx = (0.8 + T.R() * 2) * S;
      const g = x.createRadialGradient(px, pz, 0, px, pz, rx);
      g.addColorStop(0, 'rgba(8,12,18,0.5)'); g.addColorStop(0.75, 'rgba(8,12,18,0.35)'); g.addColorStop(1, 'rgba(8,12,18,0)');
      x.fillStyle = g; x.save(); x.translate(px, pz); x.scale(1, 0.55 + T.R() * 0.3); x.translate(-px, -pz); x.beginPath(); x.arc(px, pz, rx, 0, 6.3); x.fill(); x.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), fogify(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.55, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    decal.position.set(W / 2, 0.012, H / 2); decal.receiveShadow = true; scene.add(decal);
  }

  // ---- doors ----
  doorDefs.forEach((dd, id) => {
    for (const [x, z] of dd.cells) setCell(x, z, 0);
    const d: Door = { id, cells: dd.cells, cx: dd.cx, cz: dd.cz, hx: dd.hx, hz: dd.hz, a0: dd.a0, delta: dd.delta, state: 'closed', t: 0, group: new THREE.Group() };
    d.group.position.set(dd.hx, 0, dd.hz); d.group.rotation.y = dd.a0;
    d.group.add(mesh(texBox(1.9, 2.2, 0.16, 1.9), doorM, 0.97, 1.1, 0));
    d.group.add(mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), steelM, 1.55, 1.05, 0.12));
    d.group.add(mesh(new THREE.BoxGeometry(0.08, 0.5, 0.2), darkM, 1.7, 1.05, 0.0));
    scene.add(d.group);
    const fx = dd.vert ? 0.0 : 1, fz = dd.vert ? 1 : 0;
    for (const s of [-1, 1]) scene.add(mesh(new THREE.BoxGeometry(dd.vert ? 1.1 : 0.2, 2.4, dd.vert ? 0.2 : 1.1), darkM, dd.cx + fx * s * 1.0, 1.2, dd.cz + fz * s * 1.0));
    scene.add(mesh(new THREE.BoxGeometry(dd.vert ? 1.1 : 2.2, 0.25, dd.vert ? 2.2 : 1.1), darkM, dd.cx, 2.28, dd.cz));
    L.doors.push(d); for (const [x, z] of dd.cells) L.doorAt.set(z * W + x, d);
  });

  // ---- walls ----
  {
    const cells: number[] = [];
    for (let i = 0; i < W * H; i++) {
      if (!L.solid[i]) continue;
      const x = i % W, z = (i / W) | 0; let edge = false;
      for (let dz = -1; dz <= 1 && !edge; dz++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, nz = z + dz; if (nx >= 0 && nz >= 0 && nx < W && nz < H && !L.solid[nz * W + nx]) { edge = true; break; } }
      if (edge) cells.push(i);
    }
    const wm = new THREE.InstancedMesh(texBox(1, WALL_H, 1, 1), wallM, cells.length);
    const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.02, 0.1, 1.02), capM, cells.length);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    cells.forEach((c, k) => {
      const x = c % W + 0.5, z = Math.floor(c / W) + 0.5;
      m4.makeTranslation(x, WALL_H / 2, z); wm.setMatrixAt(k, m4);
      const v = 0.85 + ((c * 7919) % 100) / 100 * 0.3; wm.setColorAt(k, col.setRGB(v, v, v));
      m4.makeTranslation(x, WALL_H + 0.05, z); cm.setMatrixAt(k, m4);
    });
    wm.castShadow = true; wm.receiveShadow = true; cm.castShadow = true; cm.receiveShadow = true;
    scene.add(wm, cm);
    // roof mass over the solid filler (north/side strips) so the building reads as a block
    const roofM = std({ color: 0x1f252b, roughness: 0.9 });
    for (const [x0, z0, x1, z1] of [[0, 0, W, 2], [0, 0, 2, 38], [81, 0, W, 38]]) scene.add(mesh(new THREE.BoxGeometry(x1 - x0, 0.2, z1 - z0), roofM, (x0 + x1) / 2, WALL_H + 0.1, (z0 + z1) / 2, false));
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
  const container = (x: number, z: number, w: number, d: number, ci: number, stack = 1) => {
    addProp('container', x, z, w, d, true, true);
    const h = 2.3, g = new THREE.Group(); g.position.set(x + w / 2, 0, z + d / 2);
    for (let s = 0; s < stack; s++) {
      const y0 = s * (h + 0.12), m = contM[(ci + s * 2) % contM.length];
      g.add(mesh(texBox(w * 0.98, h, d * 0.96, 2), m, 0, y0 + h / 2 + 0.1, 0));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [0.12, h + 0.08]) g.add(mesh(new THREE.BoxGeometry(0.22, 0.2, 0.22), darkM, sx * (w * 0.49 - 0.1), y0 + yy, sz * (d * 0.48 - 0.1)));
    }
    scene.add(g);
  };
  const pillar = (x: number, z: number) => {
    addProp('pillar', x, z, 1, 1, true, true);
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.BoxGeometry(0.62, WALL_H + 1.2, 0.62), steelM, 0, (WALL_H + 1.2) / 2, 0));
    g.add(mesh(new THREE.BoxGeometry(0.68, 0.7, 0.68), yellowM, 0, 0.35, 0));
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), darkM, 0, 0.06, 0));
    scene.add(g);
  };
  const desk = (x: number, z: number, w: number, d: number) => {
    addProp('desk', x, z, w, d, true, false);
    const g = new THREE.Group(); g.position.set(x + w / 2, 0, z + d / 2);
    g.add(mesh(new THREE.BoxGeometry(w * 0.98, 0.08, d * 0.95), deskM, 0, 0.85, 0));
    for (const sx of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.85, d * 0.9), darkM, sx * (w * 0.46), 0.42, 0));
    g.add(mesh(new THREE.BoxGeometry(w * 0.9, 0.5, 0.06), darkM, 0, 0.55, -d * 0.4));
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.32, 0.04), darkM, -w * 0.25, 1.06, -d * 0.2));
    g.add(mesh(new THREE.BoxGeometry(0.44, 0.26, 0.01), ledM[1], -w * 0.25, 1.06, -d * 0.2 + 0.03, false));
    scene.add(g);
  };
  const cabinet = (x: number, z: number, rack = false) => {
    addProp('cabinet', x, z, 1, 1, true, true);
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.BoxGeometry(0.9, rack ? 2.1 : 1.7, 0.85), rack ? rackM : cabM, 0, rack ? 1.05 : 0.85, 0));
    if (rack) for (let k = 0; k < 7; k++) g.add(mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), ledM[k % 3], -0.3 + (k % 3) * 0.12, 0.35 + k * 0.24, 0.44, false));
    else for (const yy of [0.35, 0.9, 1.45]) g.add(mesh(new THREE.BoxGeometry(0.7, 0.04, 0.04), darkM, 0, yy, 0.44));
    scene.add(g);
  };
  const barrel = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, z + 0.5);
    g.add(mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.0, 16), barrelM, 0, 0.5, 0));
    for (const yy of [0.25, 0.75]) g.add(mesh(new THREE.TorusGeometry(0.385, 0.03, 6, 16).rotateX(Math.PI / 2), darkM, 0, yy, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), darkM, 0, 1.01, 0));
    g.add(mesh(new THREE.BoxGeometry(0.26, 0.26, 0.02), std({ map: T.sign(['FUEL'], '#e8c11a', '#1a1a1a', 64, 64), roughness: 0.6 }), 0, 0.5, 0.385));
    scene.add(g); L.barrels.push({ x: x + 0.5, z: z + 0.5, alive: true, group: g }); L.blockMove[z * W + x] = 1;
  };
  const truck = (x: number, z: number, ci: number) => { // along x, 8 x 3, cab at +x
    addProp('truck', x, z, 8, 3, true, true);
    const g = new THREE.Group(); g.position.set(x + 4, 0, z + 1.5);
    g.add(mesh(texBox(5.6, 2.7, 2.6, 2), contM[(ci + 1) % contM.length], -1.1, 1.85, 0));
    g.add(mesh(new THREE.BoxGeometry(7.6, 0.25, 2.2), darkM, 0, 0.55, 0));
    g.add(mesh(new THREE.BoxGeometry(1.9, 2.0, 2.5), truckM[ci % 2], 2.75, 1.55, 0));
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.8, 2.1), std({ color: 0x223040, roughness: 0.1, metalness: 0.6 }), 3.71, 2.0, 0));
    for (const sz of [-0.85, 0.85]) g.add(mesh(new THREE.BoxGeometry(0.06, 0.18, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.6, 2.6) }), 3.73, 1.05, sz, false));
    for (const wx of [-3.1, -2.1, 2.6]) for (const sz of [-1.15, 1.15]) g.add(mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16).rotateX(Math.PI / 2), tireM, wx, 0.48, sz));
    scene.add(g);
  };
  const forklift = (x: number, z: number) => {
    addProp('forklift', x, z, 2, 3, true, false);
    const g = new THREE.Group(); g.position.set(x + 1, 0, z + 1.5);
    g.add(mesh(new THREE.BoxGeometry(1.5, 0.9, 2.0), yellowM, 0, 0.75, 0.2));
    g.add(mesh(new THREE.BoxGeometry(1.4, 0.6, 0.6), darkM, 0, 0.7, 1.0));
    for (const sx of [-0.65, 0.65]) g.add(mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), darkM, sx, 1.9, 0.2), mesh(new THREE.BoxGeometry(0.08, 1.4, 0.08), darkM, sx, 1.9, 1.0));
    g.add(mesh(new THREE.BoxGeometry(1.45, 0.08, 0.9), darkM, 0, 2.62, 0.6));
    for (const sx of [-0.4, 0.4]) { g.add(mesh(new THREE.BoxGeometry(0.1, 2.4, 0.1), steelM, sx, 1.3, -0.85)); g.add(mesh(new THREE.BoxGeometry(0.14, 0.05, 1.0), steelM, sx, 0.12, -1.35)); }
    for (const sx of [-0.78, 0.78]) for (const sz of [-0.5, 0.9]) g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 12).rotateZ(Math.PI / 2), tireM, sx, 0.3, sz));
    scene.add(g);
  };
  const generator = (x: number, z: number) => {
    addProp('gen', x, z, 3, 2, true, true);
    const g = new THREE.Group(); g.position.set(x + 1.5, 0, z + 1);
    g.add(mesh(texBox(2.9, 1.8, 1.9, 1), contM[2], 0, 0.95, 0));
    for (let k = 0; k < 6; k++) g.add(mesh(new THREE.BoxGeometry(2.0, 0.05, 0.03), darkM, 0, 0.6 + k * 0.16, 0.96));
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 10), steelM, 1.0, 2.3, -0.4));
    g.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 0.02), ledM[0], -1.1, 1.5, 0.96, false));
    g.add(mesh(new THREE.BoxGeometry(2.92, 0.2, 1.92), yellowM, 0, 0.1, 0));
    scene.add(g);
  };
  const glass = (x: number, z0: number, z1: number) => {
    for (let z = z0; z <= z1; z++) addProp('glass', x, z, 1, 1, true, false);
    const len = z1 - z0 + 1, g = new THREE.Group(); g.position.set(x + 0.5, 0, z0 + len / 2);
    g.add(mesh(new THREE.BoxGeometry(0.3, 1.0, len), darkM, 0, 0.5, 0));
    const pane = mesh(new THREE.BoxGeometry(0.06, 1.4, len - 0.1), glassM, 0, 1.7, 0, false); pane.renderOrder = 4; g.add(pane);
    for (let k = 0; k <= len; k += 2) g.add(mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), steelM, 0, 1.75, -len / 2 + k));
    g.add(mesh(new THREE.BoxGeometry(0.16, 0.1, len), steelM, 0, 2.42, 0));
    scene.add(g);
  };

  // ===== EXTERIOR YARD =====
  truck(20, 47, 0); truck(55, 42, 1);
  container(3, 40, 6, 2, 0, 2); container(42, 49, 6, 2, 1, 2); container(42, 52, 6, 2, 3); container(75, 44, 2, 6, 4, 2); container(60, 51, 6, 2, 2, 2);
  crate(14, 41, 2, 1); crate(30, 44); crate(31, 44); crate(38, 45, 1, 2); crate(52, 47); crate(66, 46, 2, 1); crate(12, 49); crate(72, 53);
  barrel(28, 41); barrel(29, 41); barrel(64, 41); barrel(50, 53); barrel(78, 52);
  pillar(26, 52); pillar(54, 52);
  // ===== MAIN STORAGE HALL =====
  forklift(24, 28);
  for (const [px, pz] of [[10, 22], [10, 32], [20, 22], [20, 32], [32, 22], [32, 32], [40, 27]]) pillar(px, pz);
  container(13, 25, 6, 2, 1); container(34, 34, 6, 2, 3);
  crate(5, 20, 2, 1); crate(5, 21); crate(15, 34, 2, 1); crate(26, 20); crate(27, 20); crate(28, 36, 2, 1); crate(37, 25); crate(42, 33); crate(6, 29, 1, 2, 0.6); crate(29, 26, 2, 1, 0.6);
  barrel(4, 36); barrel(43, 19); barrel(22, 36); barrel(38, 21);
  // ===== SECURITY CHECKPOINT =====
  glass(53, 25, 35);
  desk(55, 27, 3, 1.4); cabinet(60, 36); cabinet(61, 36); cabinet(60, 19); crate(47, 33); crate(48, 36); crate(57, 34, 2, 1); barrel(46, 19);
  // ===== GENERATORS / SERVERS =====
  generator(65, 32); generator(71, 32); generator(76, 32);
  for (let x = 66; x <= 70; x++) cabinet(x, 22, true);
  for (let x = 73; x <= 77; x++) cabinet(x, 26, true);
  crate(64, 19); barrel(79, 36); barrel(64, 27);
  // ===== CARGO SORTING =====
  desk(6, 11, 10, 1); container(18, 4, 6, 2, 0); crate(4, 4, 2, 1); crate(24, 13, 2, 1); crate(10, 5); crate(20, 10); crate(21, 10); pillar(15, 6); pillar(25, 8); barrel(27, 4); barrel(4, 15);
  // ===== EXECUTIVE OFFICE =====
  desk(36, 5, 3, 1.4); desk(44, 10, 3, 1.4); desk(36, 12, 3, 1); cabinet(31, 3); cabinet(32, 3); cabinet(53, 3); cabinet(54, 3); crate(48, 4, 2, 1); crate(31, 14); pillar(42, 6); barrel(54, 15);
  // ===== CONTRABAND VAULT =====
  for (let z = 9; z <= 14; z++) { cabinet(61, z); cabinet(66, z); }
  desk(75, 5, 3, 1.2); crate(58, 4, 2, 1); crate(79, 12, 1, 2); crate(70, 13, 2, 1); barrel(80, 3);
  { // vault door decor on the north wall
    const vd = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 32).rotateX(Math.PI / 2), steelM, 69, 1.3, 3.12); scene.add(vd);
    for (let k = 0; k < 6; k++) { const s = mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), darkM, 69 + Math.cos(k) * 0.4, 1.3 + Math.sin(k) * 0.4, 3.25); s.rotation.z = k; scene.add(s); }
  }

  // intel folder
  {
    const g = L.intel.group; g.position.set(L.intel.x, 0.92, L.intel.z);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.38), new THREE.MeshStandardMaterial({ color: 0x1a2a30, emissive: new THREE.Color(0x4ad8ff), emissiveIntensity: 3.2, roughness: 0.4 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.056, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5) })));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.1, 1.8), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 1.7; g.add(beam);
    scene.add(g);
    const pl = new THREE.PointLight(0x4ad8ff, 6, 7, 1.6); pl.position.set(L.intel.x, 1.6, L.intel.z); scene.add(pl); L.intel.light = pl;
  }

  // ---- lighting: real lamps (limited) + emissive fixtures + fake light pools ----
  const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const pool = (x: number, z: number, r: number, color: number, k = 0.55) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(x, 0.03, z); m.renderOrder = 2; scene.add(m);
  };
  const fixture = (x: number, z: number) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.0, 5), darkM, 0, 3.55, 0, false));
    g.add(mesh(new THREE.ConeGeometry(0.5, 0.35, 16, 1, true), darkM, 0, 3.0, 0, false));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.6, 1.8) })); bulb.position.y = 2.88; g.add(bulb);
    scene.add(g);
  };
  const lamps: { x: number; z: number; shadow: boolean; real: boolean; flick?: boolean }[] = [
    { x: 12, z: 27, shadow: true, real: true }, { x: 27, z: 24, shadow: false, real: true }, { x: 38, z: 31, shadow: true, real: true }, { x: 8, z: 35, shadow: false, real: false }, { x: 28, z: 35, shadow: false, real: false },
    { x: 55, z: 23, shadow: false, real: true }, { x: 50, z: 32, shadow: false, real: false },
    { x: 72, z: 27, shadow: true, real: true, flick: true }, { x: 68, z: 20, shadow: false, real: false },
    { x: 15, z: 9, shadow: false, real: true }, { x: 7, z: 5, shadow: false, real: false },
    { x: 42, z: 9, shadow: false, real: true }, { x: 50, z: 6, shadow: false, real: false },
    { x: 70, z: 9, shadow: false, real: true, flick: true }, { x: 77, z: 13, shadow: false, real: false },
  ];
  for (const l of lamps) {
    fixture(l.x, l.z); pool(l.x, l.z, 4.2, 0xffb070, 0.3);
    if (!l.real || (lowGfx && !l.shadow)) continue;
    const sp = new THREE.SpotLight(0xffc98a, 55, 22, 1.2, 0.75, 1.6);
    sp.position.set(l.x, 3.1, l.z); sp.target.position.set(l.x, 0, l.z);
    if (l.shadow) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.05; sp.shadow.camera.near = 0.5; sp.shadow.camera.far = 24; }
    scene.add(sp, sp.target);
    L.lamps.push({ light: sp, base: 55, flick: l.flick ? 0.6 : 0 });
  }
  // exterior floodlights on poles
  for (const [x, z, tx, tz, sh] of [[17, 40, 22, 46, 1], [50, 40, 46, 46, 0], [79, 55, 70, 48, 0], [5, 55, 9, 49, 0]] as number[][]) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 6, 8), steelM, 0, 3, 0));
    g.add(mesh(new THREE.BoxGeometry(0.9, 0.35, 0.5), darkM, 0, 6.05, 0));
    g.add(mesh(new THREE.BoxGeometry(0.8, 0.06, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.4) }), 0, 5.86, 0, false));
    scene.add(g);
    pool(tx, tz, 7.5, 0xdfe8ff, 0.16);
    if (lowGfx && !sh) continue;
    const sp = new THREE.SpotLight(0xdde8ff, 90, 30, 0.8, 0.6, 1.4);
    sp.position.set(x, 6, z); sp.target.position.set(tx, 0, tz);
    if (sh) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0006; sp.shadow.camera.near = 1; sp.shadow.camera.far = 34; }
    scene.add(sp, sp.target);
  }
  // exit signs over doors (green glow)
  const exitTex = T.sign(['EXIT'], '#0a5a28', '#d8ffe0', 128, 64);
  for (const d of doorDefs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(d.vert ? 0.12 : 0.7, 0.3, d.vert ? 0.7 : 0.12), new THREE.MeshBasicMaterial({ map: exitTex, color: new THREE.Color(1.8, 1.8, 1.8) }));
    m.position.set(d.cx, 2.62, d.cz); scene.add(m); pool(d.cx, d.cz, 1.8, 0x30ff80, 0.25);
  }
  // catwalk beams
  for (const [x, z, len, along] of [[24, 27, 40, 'x'], [24, 32, 40, 'x'], [54, 27, 15, 'z'], [72, 27, 18, 'x'], [43, 9, 26, 'x'], [69, 9, 24, 'x'], [16, 9, 26, 'x']] as [number, number, number, string][]) {
    scene.add(mesh(new THREE.BoxGeometry(along === 'x' ? len : 0.3, 0.3, along === 'x' ? 0.3 : len), steelM, x, 3.65, z, false));
  }
  // wall signs
  const signAt = (lines: string[], bg: string, fg: string, x: number, z: number, ry: number) => {
    const m = mesh(new THREE.PlaneGeometry(1.6, 0.8), std({ map: T.sign(lines, bg, fg), roughness: 0.6, metalness: 0.2 }), x, 1.7, z, false);
    m.rotation.y = ry; scene.add(m);
  };
  signAt(['DANGER', 'HIGH VOLTAGE'], '#c9a014', '#151515', 70, 18.02, 0);
  signAt(['BAY 3', 'COLD CARGO'], '#16384e', '#e8f6ff', 24, 18.02, 0);
  signAt(['PIER 14', 'LOADING'], '#16384e', '#e8f6ff', 28, 39.02, 0);
  signAt(['NO', 'ENTRY'], '#7a1414', '#ffe6d6', 66, 39.02, 0);
  signAt(['SECURITY', 'CHECKPOINT'], '#222a30', '#d6e6f0', 52, 18.02, 0);
  signAt(['MANAGER'], '#222a30', '#d6e6f0', 40, 3.02, 0);
  signAt(['VAULT', 'RESTRICTED'], '#4a1a14', '#ffe6d6', 74, 3.02, 0);
  return L;
}
