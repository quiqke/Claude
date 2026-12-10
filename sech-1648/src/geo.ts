import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Сборщик слитой геометрии с вершинными цветами. */
export class GB {
  parts: THREE.BufferGeometry[] = [];
  jitter = 0.04;

  add(
    g: THREE.BufferGeometry, color: THREE.ColorRepresentation,
    x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1,
  ): this {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
    return this.addM(g, color, _m);
  }

  addM(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, m: THREE.Matrix4): this {
    const geo = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    geo.applyMatrix4(m);
    _c.set(color);
    if (this.jitter > 0) {
      const j = this.jitter;
      _c.offsetHSL((Math.random() - 0.5) * j * 0.3, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j);
    }
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(geo);
    return this;
  }

  /** Добавить уже раскрашенную геометрию из другого сборщика. */
  addGeo(g: THREE.BufferGeometry, m?: THREE.Matrix4): this {
    const geo = g.clone();
    if (m) geo.applyMatrix4(m);
    this.parts.push(geo);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// ---------- примитивы ----------
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);
export const sphere = (r: number, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
export const ico = (r: number, d = 0) => new THREE.IcosahedronGeometry(r, d);
export const dodeca = (r: number) => new THREE.DodecahedronGeometry(r, 0);

/** Треугольная призма (двускатная крыша) вдоль оси Z, основание на y=0. */
export function prism(len: number, width: number, height: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, len, 3, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.5, 0);
  g.scale(width / 1.732, height / 1.5, 1);
  return g;
}

/** Вальмовая (четырёхскатная) крыша: пирамида на прямоугольнике w x d. */
export function hipRoof(w: number, d: number, h: number): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, 0.5, 0);
  g.scale(w, h, d);
  return g;
}

/** Деформировать вершины шумом (для крон, камней). */
export function wobble(g: THREE.BufferGeometry, amt: number, seed = 1): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const p = geo.attributes.position as THREE.BufferAttribute;
  // одинаковые позиции → одинаковое смещение (чтобы не рвать сетку)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const f = (h - Math.floor(h)) - 0.5;
    const s = 1 + f * amt;
    p.setXYZ(i, x * s, y * s, z * s);
  }
  geo.computeVertexNormals();
  return geo;
}
