import * as THREE from 'three';
import { Unit, Building } from './entities';
import { terrainY, groundY } from './map';
import { buildingModel } from './models';
import { BUILDINGS, type BuildingKind } from './config';

interface OrderMark { pts: { x: number; z: number }[]; x: number; z: number; fx: number; fz: number; t: number; attack: boolean }

export class Markers {
  rings: THREE.InstancedMesh;
  barBg: THREE.InstancedMesh;
  barFg: THREE.InstancedMesh;
  dots: THREE.InstancedMesh;
  arrows: THREE.InstancedMesh;
  orders: OrderMark[] = [];
  ghost: THREE.Group | null = null;
  ghostKind: BuildingKind | null = null;
  ghostRing: THREE.Mesh;
  rallyFlag: THREE.Mesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  private ghostMat = new THREE.MeshStandardMaterial({ color: 0x66ff66, transparent: true, opacity: 0.5, depthWrite: false, emissive: 0x114411 });

  constructor(private scene: THREE.Scene) {
    const ringGeo = new THREE.RingGeometry(0.86, 1.0, 32).rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });
    this.rings = new THREE.InstancedMesh(ringGeo, ringMat, 900);
    this.rings.renderOrder = 2;
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.rings.setColorAt(0, this.c);
    scene.add(this.rings);

    const barGeo = new THREE.PlaneGeometry(1, 1);
    this.barBg = new THREE.InstancedMesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x1a120a, depthTest: false, depthWrite: false, transparent: true, opacity: 0.85 }), 1000);
    this.barFg = new THREE.InstancedMesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, depthWrite: false, transparent: true }), 1000);
    this.barFg.setColorAt(0, this.c);
    for (const b of [this.barBg, this.barFg]) { b.frustumCulled = false; b.count = 0; b.renderOrder = 20; scene.add(b); }
    this.barFg.renderOrder = 21;

    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.28, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }), 900);
    this.dots.setColorAt(0, this.c);
    this.dots.frustumCulled = false; this.dots.count = 0; this.dots.renderOrder = 3;
    scene.add(this.dots);
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-0.35, -1.2); arrowShape.lineTo(0.35, -1.2); arrowShape.lineTo(0.35, 0.2); arrowShape.lineTo(0.9, 0.2);
    arrowShape.lineTo(0, 1.3); arrowShape.lineTo(-0.9, 0.2); arrowShape.lineTo(-0.35, 0.2); arrowShape.closePath();
    const ag = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);
    // ShapeGeometry в XY → после поворота «вверх» фигуры = -Z; разворачиваем, чтобы острие было по +Z
    ag.rotateY(Math.PI);
    this.arrows = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9, side: THREE.DoubleSide }), 20);
    this.arrows.setColorAt(0, this.c);
    this.arrows.frustumCulled = false; this.arrows.count = 0; this.arrows.renderOrder = 3;
    scene.add(this.arrows);

    this.ghostRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x66ff66, depthTest: false, transparent: true, opacity: 0.8 }));
    this.ghostRing.renderOrder = 3;
    this.ghostRing.visible = false;
    scene.add(this.ghostRing);

    const rf = new THREE.Group();
    this.rallyFlag = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xf4c430 }));
    void rf;
    this.rallyFlag.visible = false;
    scene.add(this.rallyFlag);
  }

  addOrder(pts: { x: number; z: number }[], x: number, z: number, fx: number, fz: number, attack: boolean) {
    this.orders.push({ pts, x, z, fx, fz, t: 0, attack });
    if (this.orders.length > 6) this.orders.shift();
  }

  setGhost(kind: BuildingKind | null) {
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    this.ghostKind = kind;
    this.ghostRing.visible = !!kind;
    if (!kind) return;
    const m = buildingModel(kind, 0);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(m.geo, this.ghostMat));
    if (m.blades) { const b = new THREE.Mesh(m.blades, this.ghostMat); b.position.copy(m.bladesPos!); g.add(b); }
    this.ghost = g;
    this.scene.add(g);
    const r = BUILDINGS[kind].radius;
    this.ghostRing.scale.set(r, 1, r);
  }
  moveGhost(x: number, z: number, ok: boolean) {
    if (!this.ghost) return;
    this.ghost.position.set(x, terrainY(x, z), z);
    this.ghostRing.position.set(x, terrainY(x, z) + 0.2, z);
    const col = ok ? 0x55ee55 : 0xee4433;
    this.ghostMat.color.setHex(col);
    this.ghostMat.emissive.setHex(ok ? 0x114411 : 0x441111);
    (this.ghostRing.material as THREE.MeshBasicMaterial).color.setHex(col);
  }

  update(dt: number, camera: THREE.Camera, selUnits: Unit[], selBuilding: Building | null, units: Unit[], buildings: Building[], time: number) {
    // кольца выделения
    let k = 0;
    const ring = (x: number, z: number, r: number, color: number, y?: number) => {
      this.m.compose(this.v.set(x, (y ?? groundY(x, z)) + 0.1, z), this.q.identity(), this.s.set(r, 1, r));
      this.rings.setMatrixAt(k, this.m);
      this.rings.setColorAt(k, this.c.setHex(color));
      k++;
    };
    for (const u of selUnits) if (!u.dead) ring(u.x, u.z, u.radius * 1.25 + 0.15, u.team === 0 ? 0x7dff6a : 0xff5544, u.y);
    if (selBuilding && !selBuilding.dead) ring(selBuilding.x, selBuilding.z, selBuilding.st.radius + 0.8, selBuilding.team === 0 ? 0x7dff6a : 0xff5544, selBuilding.y + 0.3);
    this.rings.count = k;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;

    // полоски здоровья (billboard)
    const cq = camera.quaternion;
    let n = 0;
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cq);
    const bar = (x: number, y: number, z: number, w: number, frac: number, color: THREE.Color) => {
      this.m.compose(this.v.set(x, y, z), cq, this.s.set(w + 0.16, 0.34, 1));
      this.barBg.setMatrixAt(n, this.m);
      const fw = w * Math.max(0, Math.min(1, frac));
      this.v.set(x, y, z).addScaledVector(camRight, -(w - fw) / 2);
      this.m.compose(this.v, cq, this.s.set(Math.max(0.001, fw), 0.2, 1));
      this.barFg.setMatrixAt(n, this.m);
      this.barFg.setColorAt(n, color);
      n++;
    };
    const hpCol = (f: number) => this.c.setRGB(f < 0.5 ? 0.95 : 0.95 - (f - 0.5) * 1.6, f < 0.5 ? f * 1.8 : 0.9, 0.15);
    const sel = new Set(selUnits);
    for (const u of units) {
      if (u.dead || n >= 990) continue;
      const show = sel.has(u) || (time - u.lastHit < 3 && u.hp < u.st.hp);
      if (!show) continue;
      const h = u.kind === 'cavalry' ? 3.4 : u.kind === 'cannon' ? 2.4 : 2.55;
      bar(u.x, u.y + h, u.z, u.kind === 'cavalry' || u.kind === 'cannon' ? 1.6 : 1.1, u.hp / u.st.hp, hpCol(u.hp / u.st.hp));
    }
    for (const b of buildings) {
      if (b.dead || n >= 998) continue;
      const show = b === selBuilding || b.hp < b.st.hp * 0.999 || !b.complete;
      if (!show) continue;
      const y = b.y + (b.complete ? b.height : Math.max(3, b.height * b.progress)) + 1.2;
      if (!b.complete) bar(b.x, y, b.z, 6, b.progress, this.c.setRGB(0.95, 0.75, 0.2));
      else bar(b.x, y, b.z, 6, b.hp / b.st.hp, hpCol(b.hp / b.st.hp));
    }
    this.barBg.count = n; this.barFg.count = n;
    this.barBg.instanceMatrix.needsUpdate = true; this.barFg.instanceMatrix.needsUpdate = true;
    if (this.barFg.instanceColor) this.barFg.instanceColor.needsUpdate = true;

    // маркеры приказов
    let d = 0, a = 0;
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const o = this.orders[i];
      o.t += dt;
      if (o.t > 1.4) { this.orders.splice(i, 1); continue; }
      const life = 1 - o.t / 1.4;
      const pop = Math.min(1, o.t * 8);
      const col = o.attack ? this.c.setRGB(1, 0.35, 0.25) : this.c.setRGB(0.5, 1, 0.45);
      for (const p of o.pts) {
        if (d >= 900) break;
        const s = pop * (0.4 + life * 0.6);
        this.m.compose(this.v.set(p.x, groundY(p.x, p.z) + 0.12, p.z), this.q.identity(), this.s.set(s, 1, s));
        this.dots.setMatrixAt(d, this.m);
        this.dots.setColorAt(d, col);
        d++;
      }
      if (a < 20) {
        const s = pop * (0.6 + life * 0.6) * 1.3;
        this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(o.fx, o.fz));
        const off = (1 - life) * 1.2;
        this.m.compose(this.v.set(o.x + o.fx * off, groundY(o.x, o.z) + 0.15, o.z + o.fz * off), this.q, this.s.set(s, 1, s));
        this.arrows.setMatrixAt(a, this.m);
        this.arrows.setColorAt(a, col);
        a++;
        this.q.identity();
      }
    }
    this.dots.count = d; this.arrows.count = a;
    this.dots.instanceMatrix.needsUpdate = true; this.arrows.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    if (this.arrows.instanceColor) this.arrows.instanceColor.needsUpdate = true;

    // флажок точки сбора
    if (selBuilding && selBuilding.team === 0 && selBuilding.st.trains.length && !selBuilding.dead) {
      this.rallyFlag.visible = true;
      this.rallyFlag.position.set(selBuilding.rallyX, groundY(selBuilding.rallyX, selBuilding.rallyZ) + 1.0 + Math.sin(time * 4) * 0.15, selBuilding.rallyZ);
      this.rallyFlag.rotation.y = time * 2;
    } else this.rallyFlag.visible = false;
  }
}
