import * as THREE from 'three';
import {
  EXT, HALF, BOUND, RIVER_HW, WATER_Y, BRIDGES, MINE_SPOTS, PLAYER_BASE, ENEMY_BASE,
  riverZ, terrainY, fbm, noise2, rand, randRange, roadDist, slopeAt, smooth, inWater,
} from './map';
import { birchGeo, oakGeo, poplarGeo, bushGeo, wheatGeo, grassGeo, flowerGeo, rockGeo, bridgeGeo, oreGeo, palisadeLogGeo, haystackGeo, wellGeo, cartGeo } from './models';
import { GB } from './geo';
import { addSway, uTime } from './scene';
import type { Team } from './config';

export const STD = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.0, flatShading: true });

// ===================== РЕЛЬЕФ =====================
export function buildTerrain(scene: THREE.Scene) {
  const SEG = 300;
  const size = EXT * 2;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const grassA = new THREE.Color(0x6f8f3c), grassB = new THREE.Color(0x93a64c), dry = new THREE.Color(0xbfa95e);
  const lush = new THREE.Color(0x587d34), sand = new THREE.Color(0xc8b487), bed = new THREE.Color(0x5f553f);
  const rock = new THREE.Color(0x8b8273), road = new THREE.Color(0xa38862), trodden = new THREE.Color(0x9a8a58);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainY(x, z);
    pos.setY(i, h);
    const n1 = fbm(x * 0.03 + 7, z * 0.03, 3) * 0.5 + 0.5;
    const n2 = fbm(x * 0.12, z * 0.12 + 3, 2) * 0.5 + 0.5;
    c.copy(grassA).lerp(grassB, smooth(0.35, 0.65, n1));
    c.lerp(dry, smooth(0.55, 0.85, fbm(x * 0.012 - 40, z * 0.012 + 11, 3) * 0.5 + 0.5) * 0.85);
    c.lerp(lush, smooth(2.2, 0.8, h) * 0.5);
    const dr = Math.abs(z - riverZ(x));
    c.lerp(sand, smooth(RIVER_HW + 3.5, RIVER_HW + 0.8, dr) * 0.9);
    c.lerp(bed, smooth(0.0, -1.2, h));
    const rd = roadDist(x, z);
    c.lerp(road, smooth(2.6, 1.0, rd) * 0.85 * (1 - smooth(RIVER_HW + 3, RIVER_HW, dr)));
    for (const b of [PLAYER_BASE, ENEMY_BASE]) {
      const d = Math.hypot(x - b.x, z - b.z);
      c.lerp(trodden, smooth(30, 8, d) * 0.45 * (0.6 + n2 * 0.4));
    }
    for (const m of MINE_SPOTS) c.lerp(rock, smooth(7.5, 3, Math.hypot(x - m.x, z - m.z)) * 0.8);
    const sl = slopeAt(x, z);
    c.lerp(rock, smooth(0.9, 1.6, sl) * 0.7);
    tmp.setRGB(n2 * 0.06 - 0.03, n2 * 0.05 - 0.025, 0);
    c.r += tmp.r; c.g += tmp.g;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = -2;
  scene.add(mesh);

  // кольцо горизонта
  const ring = new THREE.Mesh(new THREE.RingGeometry(EXT * 0.95, 1300, 48, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa89a58, roughness: 1 }));
  ring.position.y = 3.95;
  scene.add(ring);
  return mesh;
}

// ===================== ВОДА =====================
export function buildWater(scene: THREE.Scene) {
  const geo = new THREE.PlaneGeometry(EXT * 2, 60, 200, 30);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const depth = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + riverZ(x);
    pos.setZ(i, z);
    pos.setY(i, WATER_Y);
    depth[i] = WATER_Y - terrainY(x, z);
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depth, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2e6d7a, roughness: 0.08, metalness: 0.15, transparent: true, envMapIntensity: 1.6 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'attribute float aDepth; varying float vDepth; varying vec3 vWP;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>', '#include <worldpos_vertex>\n vDepth = aDepth; vWP = (modelMatrix * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = 'uniform float uTime; varying float vDepth; varying vec3 vWP;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dd = clamp(vDepth / 2.4, 0.0, 1.0);
        diffuseColor.rgb = mix(vec3(0.42,0.55,0.40), vec3(0.10,0.30,0.36), dd);
        diffuseColor.a = smoothstep(0.0, 0.5, vDepth) * 0.9 + 0.05;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 q = vWP.xz;
        float t = uTime;
        vec3 pn = vec3(0.0);
        pn.x += sin(q.x*0.9 + t*1.7 + sin(q.y*0.5)) * 0.08 + sin(q.x*2.7 - t*2.3 + q.y*1.3) * 0.04 + sin(q.x*5.1+q.y*3.7+t*3.1)*0.02;
        pn.z += cos(q.y*1.1 - t*1.3 + sin(q.x*0.4)) * 0.08 + cos(q.y*3.1 + t*2.0 - q.x*0.9) * 0.04 + cos(q.y*6.3-q.x*2.1-t*3.7)*0.02;
        normal = normalize(normal + (viewMatrix * vec4(pn.x, 0.0, pn.z, 0.0)).xyz);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float foam = smoothstep(0.35, 0.0, vDepth) * (0.5 + 0.5*sin(vWP.x*1.7 + uTime*1.2 + vWP.z*2.0));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.95,0.92,0.82), foam*0.45);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// ===================== ДЕРЕВЬЯ (ресурс) =====================
export interface Tree { id: number; x: number; z: number; kind: number; idx: number; amount: number; alive: boolean; scale: number; rot: number; fall: number }

export class Forest {
  trees: Tree[] = [];
  meshes: THREE.InstancedMesh[] = [];
  grid = new Map<number, Tree[]>();
  private m = new THREE.Matrix4();
  falling: Tree[] = [];

  constructor(scene: THREE.Scene, blockers: (x: number, z: number) => boolean) {
    const geos = [birchGeo(), oakGeo(), poplarGeo()];
    const mat = STD.clone();
    addSway(mat, 0.0016, 1.2, 2.5);
    const pts: { x: number; z: number; kind: number }[] = [];
    // рощи у баз (гарантированный лес)
    const groves = [
      { x: -64, z: 100, r: 13 }, { x: 38, z: 98, r: 12 }, { x: -84, z: 70, r: 10 },
      { x: -32, z: -98, r: 12 }, { x: 96, z: -90, r: 12 }, { x: 60, z: -30, r: 8 },
      { x: -100, z: -10, r: 14 }, { x: 100, z: 14, r: 14 }, { x: -32, z: 34, r: 7 }, { x: 40, z: -36, r: 7 },
    ];
    for (let gx = -EXT + 2; gx < EXT - 2; gx += 3.2) {
      for (let gz = -EXT + 2; gz < EXT - 2; gz += 3.2) {
        const x = gx + randRange(-1.4, 1.4), z = gz + randRange(-1.4, 1.4);
        let dens = fbm(x * 0.025 + 100, z * 0.025 - 50, 3) * 0.5 + 0.5;
        for (const g of groves) dens = Math.max(dens, smooth(g.r + 6, g.r * 0.4, Math.hypot(x - g.x, z - g.z)) * 0.95);
        if (dens < 0.66 + rand() * 0.12) continue;
        if (blockers(x, z)) continue;
        if (Math.abs(z - riverZ(x)) < RIVER_HW + 4) continue;
        if (terrainY(x, z) < 0.8 || slopeAt(x, z) > 1.3) continue;
        const kn = noise2(x * 0.05, z * 0.05);
        const kind = kn > 0.25 ? 1 : kn < -0.35 ? 2 : 0;
        pts.push({ x, z, kind });
      }
    }
    // отдельные деревья в степи
    for (let i = 0; i < 160; i++) {
      const x = randRange(-EXT + 5, EXT - 5), z = randRange(-EXT + 5, EXT - 5);
      if (blockers(x, z) || Math.abs(z - riverZ(x)) < RIVER_HW + 3 || terrainY(x, z) < 0.8) continue;
      pts.push({ x, z, kind: rand() < 0.5 ? 2 : 1 });
    }
    // ивы/тополя вдоль реки
    for (let x = -EXT + 4; x < EXT - 4; x += 5) {
      for (const s of [-1, 1]) {
        if (rand() < 0.45) continue;
        const z = riverZ(x) + s * (RIVER_HW + randRange(4.5, 9));
        if (blockers(x, z)) continue;
        if (BRIDGES.some((b) => Math.abs(x - b.x) < 9)) continue;
        pts.push({ x, z, kind: rand() < 0.6 ? 2 : 0 });
      }
    }
    const counts = [0, 0, 0];
    for (const p of pts) counts[p.kind]++;
    for (let k = 0; k < 3; k++) {
      const im = new THREE.InstancedMesh(geos[k], mat, Math.max(1, counts[k]));
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      this.meshes.push(im);
      scene.add(im);
    }
    const idx = [0, 0, 0];
    const col = new THREE.Color();
    for (const p of pts) {
      const t: Tree = { id: this.trees.length, x: p.x, z: p.z, kind: p.kind, idx: idx[p.kind]++, amount: 150, alive: true, scale: randRange(0.8, 1.3), rot: rand() * 6.28, fall: 0 };
      this.trees.push(t);
      this.setMatrix(t);
      // осенние оттенки
      const r = rand();
      if (t.kind === 0 && r < 0.25) col.setRGB(1.25, 1.05, 0.55);
      else if (r < 0.1) col.setRGB(1.15, 0.95, 0.6);
      else col.setRGB(0.92 + rand() * 0.16, 0.92 + rand() * 0.16, 0.9 + rand() * 0.1);
      this.meshes[t.kind].setColorAt(t.idx, col);
      if (Math.abs(t.x) < BOUND && Math.abs(t.z) < BOUND) {
        const key = this.key(t.x, t.z);
        let arr = this.grid.get(key);
        if (!arr) this.grid.set(key, (arr = []));
        arr.push(t);
      } else t.amount = 0;
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }

  key(x: number, z: number) { return (Math.floor((x + 128) / 8) << 8) | Math.floor((z + 128) / 8); }

  setMatrix(t: Tree) {
    const s = t.alive || t.fall < 1.5 ? t.scale : 0;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.rot, 0));
    if (!t.alive) {
      const a = Math.min(1, t.fall / 0.9);
      const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a * a * 1.45);
      q.multiply(tilt);
    }
    this.m.compose(new THREE.Vector3(t.x, terrainY(t.x, t.z) - 0.2 - (t.fall > 0.9 ? (t.fall - 0.9) * 1.5 : 0), t.z), q, new THREE.Vector3(s, s, s));
    this.meshes[t.kind].setMatrixAt(t.idx, this.m);
    this.meshes[t.kind].instanceMatrix.needsUpdate = true;
  }

  nearest(x: number, z: number, maxR: number): Tree | null {
    let best: Tree | null = null, bd = maxR * maxR;
    const cr = Math.ceil(maxR / 8);
    const cx = Math.floor((x + 128) / 8), cz = Math.floor((z + 128) / 8);
    for (let i = cx - cr; i <= cx + cr; i++) for (let j = cz - cr; j <= cz + cr; j++) {
      const arr = this.grid.get((i << 8) | j);
      if (!arr) continue;
      for (const t of arr) {
        if (!t.alive || t.amount <= 0) continue;
        const d = (t.x - x) ** 2 + (t.z - z) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
    }
    return best;
  }

  chop(t: Tree, amt: number): number {
    const got = Math.min(amt, t.amount);
    t.amount -= got;
    if (t.amount <= 0 && t.alive) { t.alive = false; t.fall = 0; this.falling.push(t); }
    return got;
  }

  /** Удалить деревья в радиусе (под постройку). */
  clear(x: number, z: number, r: number) {
    for (const t of this.trees) if (t.alive && Math.hypot(t.x - x, t.z - z) < r) { t.alive = false; t.fall = 2; t.amount = 0; this.setMatrix(t); }
  }

  anyIn(x: number, z: number, r: number): boolean {
    for (const t of this.trees) if (t.alive && Math.abs(t.x - x) < r && Math.abs(t.z - z) < r && Math.hypot(t.x - x, t.z - z) < r) return true;
    return false;
  }

  update(dt: number) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const t = this.falling[i];
      t.fall += dt;
      this.setMatrix(t);
      if (t.fall > 2) this.falling.splice(i, 1);
    }
  }
}

// ===================== РУДНИКИ =====================
export interface Mine { id: number; x: number; z: number; type: 'gold' | 'iron'; amount: number; radius: number }

export function buildMines(scene: THREE.Scene): Mine[] {
  const g = new GB();
  const mines: Mine[] = [];
  const oreG = new GB();
  for (const s of MINE_SPOTS) {
    const y = terrainY(s.x, s.z);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.71 + rand(), r = i === 0 ? 0 : 1.6 + rand() * 2.0;
      const sc = i === 0 ? 2.1 : 0.7 + rand() * 0.9;
      const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      g.addGeo(rockGeo(i + s.x), new THREE.Matrix4().compose(new THREE.Vector3(x, terrainY(x, z) + sc * 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(), rand() * 6, rand())), new THREE.Vector3(sc, sc * 0.8, sc)));
    }
    oreG.addGeo(oreGeo(s.type), new THREE.Matrix4().makeTranslation(s.x, y + 0.6, s.z));
    mines.push({ id: mines.length, x: s.x, z: s.z, type: s.type, amount: 6000, radius: 3.4 });
  }
  const rm = new THREE.Mesh(g.build(), STD);
  rm.castShadow = true; rm.receiveShadow = true;
  scene.add(rm);
  const om = new THREE.Mesh(oreG.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.6, flatShading: true, emissive: 0x3a2a08, emissiveIntensity: 0.6 }));
  om.castShadow = true;
  scene.add(om);
  return mines;
}

// ===================== ПОЛЯ ПШЕНИЦЫ =====================
export interface Field { x: number; z: number; inner: number; outer: number; team: Team }

export class Wheat {
  mesh: THREE.InstancedMesh;
  count = 0;
  fields: Field[] = [];
  private soilMat = new THREE.MeshStandardMaterial({ color: 0x7a5a36, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  constructor(private scene: THREE.Scene) {
    const mat = STD.clone();
    mat.flatShading = false;
    addSway(mat, 0.09, 2.2, 0.0);
    this.mesh = new THREE.InstancedMesh(wheatGeo(), mat, 9000);
    this.mesh.count = 0;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  addField(x: number, z: number, team: Team, inner = 4.6, outer = 10, ok: (x: number, z: number) => boolean = () => true): Field {
    const f: Field = { x, z, inner, outer, team };
    this.fields.push(f);
    // пашня
    const n = 20;
    const sg = new THREE.PlaneGeometry(outer * 2, outer * 2, n, n).rotateX(-Math.PI / 2);
    const p = sg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, terrainY(p.getX(i) + x, p.getZ(i) + z) + 0.06);
    sg.computeVertexNormals();
    const soil = new THREE.Mesh(sg, this.soilMat);
    soil.position.set(x, 0, z);
    soil.receiveShadow = true;
    this.scene.add(soil);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    for (let gx = -outer + 0.4; gx < outer; gx += 0.72) {
      for (let gz = -outer + 0.4; gz < outer; gz += 0.72) {
        if (Math.abs(gx) < inner && Math.abs(gz) < inner) continue;
        const wx = x + gx + randRange(-0.2, 0.2), wz = z + gz + randRange(-0.2, 0.2);
        if (!ok(wx, wz) || inWater(wx, wz, 1.5)) continue;
        if (this.count >= 9000) break;
        q.setFromEuler(new THREE.Euler(0, rand() * 6.28, 0));
        const s = randRange(0.85, 1.2);
        m.compose(new THREE.Vector3(wx, terrainY(wx, wz), wz), q, new THREE.Vector3(s, s * randRange(0.9, 1.15), s));
        this.mesh.setMatrixAt(this.count, m);
        const v = randRange(0.85, 1.1);
        col.setRGB(v, v * randRange(0.92, 1.0), v * 0.9);
        this.mesh.setColorAt(this.count, col);
        this.count++;
      }
    }
    this.mesh.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return f;
  }
}

// ===================== ДЕКОР =====================
export function buildDecor(scene: THREE.Scene, blockers: (x: number, z: number) => boolean) {
  // мосты
  for (const b of BRIDGES) {
    const g = bridgeGeo(b.halfW, b.halfL, b.deckY, (dz) => terrainY(b.x, b.z + dz));
    const m = new THREE.Mesh(g, STD);
    m.position.set(b.x, 0, b.z);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }
  // трава, кусты, цветы, камни
  const sets: { geo: THREE.BufferGeometry; n: number; shadow: boolean; sway: number; filter: (x: number, z: number) => boolean; scale: [number, number] }[] = [
    { geo: grassGeo(), n: 5000, shadow: false, sway: 0.25, scale: [0.8, 1.6], filter: (x, z) => fbm(x * 0.06, z * 0.06, 2) > -0.1 },
    { geo: bushGeo(), n: 500, shadow: true, sway: 0.0, scale: [0.7, 1.4], filter: (x, z) => fbm(x * 0.03 + 9, z * 0.03, 2) > 0.05 },
    { geo: flowerGeo(), n: 900, shadow: false, sway: 0.2, scale: [0.8, 1.3], filter: (x, z) => fbm(x * 0.05 - 20, z * 0.05 + 4, 2) > 0.2 },
  ];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const s of sets) {
    const mat = STD.clone();
    if (s.sway) addSway(mat, s.sway, 2.0);
    const im = new THREE.InstancedMesh(s.geo, mat, s.n);
    let k = 0;
    for (let tries = 0; tries < s.n * 6 && k < s.n; tries++) {
      const x = randRange(-170, 170), z = randRange(-170, 170);
      if (!s.filter(x, z) || blockers(x, z) || inWater(x, z, 2) || roadDist(x, z) < 2) continue;
      q.setFromEuler(new THREE.Euler(0, rand() * 6.28, 0));
      const sc = randRange(s.scale[0], s.scale[1]);
      m.compose(new THREE.Vector3(x, terrainY(x, z) - 0.05, z), q, new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(k++, m);
    }
    im.count = k;
    im.castShadow = s.shadow; im.receiveShadow = true;
    scene.add(im);
  }
  // камыш у воды
  {
    const g = new GB();
    g.jitter = 0.1;
    for (let i = 0; i < 6; i++) g.add(new THREE.ConeGeometry(0.05, 1.6, 3), 0x7d8a3c, Math.cos(i) * 0.2, 0.8, Math.sin(i * 2) * 0.2, Math.cos(i) * 0.15, 0, Math.sin(i) * 0.15);
    g.add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 5), 0x5a3a20, 0.1, 1.5, 0.05);
    const mat = STD.clone();
    addSway(mat, 0.08, 1.8);
    const im = new THREE.InstancedMesh(g.build(), mat, 700);
    let k = 0;
    for (let i = 0; i < 2400 && k < 700; i++) {
      const x = randRange(-EXT, EXT);
      const s = rand() < 0.5 ? -1 : 1;
      const z = riverZ(x) + s * (RIVER_HW + randRange(-1.6, 0.8));
      if (BRIDGES.some((b) => Math.abs(x - b.x) < b.halfW + 2)) continue;
      const y = terrainY(x, z);
      if (y < -0.9) continue;
      q.setFromEuler(new THREE.Euler(0, rand() * 6.28, 0));
      const sc = randRange(0.8, 1.3);
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sc, sc, sc));
      im.setMatrixAt(k++, m);
    }
    im.count = k;
    scene.add(im);
  }
}

/** Частокол вдоль ломаной. Возвращает точки-коллайдеры. */
export function buildPalisade(scene: THREE.Scene, pts: { x: number; z: number }[]): { x: number; z: number; r: number }[] {
  const g = new GB();
  const logG = palisadeLogGeo();
  const colliders: { x: number; z: number; r: number }[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.ceil(L / 0.56);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
      const s = randRange(0.9, 1.1);
      g.addGeo(logG, new THREE.Matrix4().compose(new THREE.Vector3(x, terrainY(x, z), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(randRange(-0.05, 0.05), rand() * 6, randRange(-0.05, 0.05))), new THREE.Vector3(1, s, 1)));
      if (k % 2 === 0) colliders.push({ x, z, r: 0.75 });
    }
    // поперечина
    const ang = Math.atan2(b.x - a.x, b.z - a.z);
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
    g.add(new THREE.BoxGeometry(0.15, 0.2, L), 0x5c4128, mx, terrainY(mx, mz) + 1.4, mz, 0, ang, 0);
  }
  const mesh = new THREE.Mesh(g.build(), STD);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return colliders;
}

export function placeProp(scene: THREE.Scene, kind: 'hay' | 'well' | 'cart', x: number, z: number, rot = 0) {
  const geo = kind === 'hay' ? haystackGeo() : kind === 'well' ? wellGeo() : cartGeo();
  const mesh = new THREE.Mesh(geo, STD);
  mesh.position.set(x, terrainY(x, z), z);
  mesh.rotation.y = rot;
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
}

/** Картинка рельефа для мини-карты. */
export function minimapImage(size: number, forest: Forest, mines: Mine[]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const img = x.createImageData(size, size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const wx = (i / size) * HALF * 2 - HALF, wz = (j / size) * HALF * 2 - HALF;
    const h = terrainY(wx, wz);
    let r = 120 + h * 6, g = 140 + h * 5, b = 70;
    const n = fbm(wx * 0.012 - 40, wz * 0.012 + 11, 3) * 0.5 + 0.5;
    r += n * 40; g += n * 15;
    if (roadDist(wx, wz) < 1.8) { r = 170; g = 145; b = 100; }
    if (h < WATER_Y - 0.1 && !BRIDGES.some((bb) => Math.abs(wx - bb.x) < bb.halfW && Math.abs(wz - bb.z) < bb.halfL)) { r = 60; g = 120; b = 140; }
    else if (BRIDGES.some((bb) => Math.abs(wx - bb.x) < bb.halfW && Math.abs(wz - bb.z) < bb.halfL)) { r = 120; g = 90; b = 55; }
    const k = (j * size + i) * 4;
    img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  x.fillStyle = 'rgba(40,70,30,0.75)';
  for (const t of forest.trees) {
    if (!t.alive || Math.abs(t.x) > HALF || Math.abs(t.z) > HALF) continue;
    x.fillRect(((t.x + HALF) / (HALF * 2)) * size - 1, ((t.z + HALF) / (HALF * 2)) * size - 1, 2, 2);
  }
  for (const m of mines) {
    x.fillStyle = m.type === 'gold' ? '#f2c23a' : '#9a6a50';
    x.beginPath();
    x.arc(((m.x + HALF) / (HALF * 2)) * size, ((m.z + HALF) / (HALF * 2)) * size, 3, 0, 6.3);
    x.fill();
  }
  return c;
}
