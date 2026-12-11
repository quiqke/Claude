import * as THREE from 'three';
import type { Game, Unit } from './game';

export const OP_COL = [0x37f0ff, 0xffa030];
const hdr = (c: number, k = 2.2) => new THREE.Color(c).multiplyScalar(k);

export class Markers {
  rings: THREE.Mesh[] = []; dest: THREE.Mesh[] = []; dots: THREE.InstancedMesh; aim: THREE.Mesh; aimEnd: THREE.Mesh; thr: THREE.Mesh; thrR: THREE.Mesh; thrB: THREE.Mesh; pulse: THREE.Mesh;
  pulseT = 9;
  private m = new THREE.Matrix4(); private c = new THREE.Color();
  constructor(scene: THREE.Scene, private g: Game) {
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(OP_COL[i]), transparent: true, opacity: 0.95, depthWrite: false })); r.renderOrder = 5; scene.add(r); this.rings.push(r);
      const d = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.4, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(OP_COL[i]), transparent: true, opacity: 0.9, depthWrite: false })); d.renderOrder = 5; d.visible = false; scene.add(d); this.dest.push(d);
    }
    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }), 400);
    this.dots.count = 0; this.dots.frustumCulled = false; this.dots.setColorAt(0, this.c.setRGB(1, 1, 1)); this.dots.renderOrder = 5; scene.add(this.dots);
    this.aim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 2), transparent: true, opacity: 0.8 })); this.aim.visible = false; scene.add(this.aim);
    this.aimEnd = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.33, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 2) })); this.aimEnd.visible = false; scene.add(this.aimEnd);
    this.thr = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(0xffe08a, 1.4), transparent: true, opacity: 0.55, depthWrite: false })); this.thr.visible = false; scene.add(this.thr);
    this.thrR = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 2.4), transparent: true, opacity: 0.95, depthWrite: false })); this.thrR.visible = false; scene.add(this.thrR);
    this.thrB = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(0xfff2c0, 1.2), transparent: true, opacity: 0.12, depthWrite: false })); this.thrB.visible = false; scene.add(this.thrB);
    this.pulse = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: hdr(0xffffff, 2), transparent: true, opacity: 0, depthWrite: false })); this.pulse.visible = false; scene.add(this.pulse);
  }
  ping(x: number, z: number) { this.pulse.position.set(x, 0.06, z); this.pulseT = 0; }
  update(dt: number, t: number, pointer: { x: number; z: number } | null) {
    const g = this.g; let k = 0;
    g.ops.forEach((u: Unit, i) => {
      const sel = g.sel.includes(u) && u.alive;
      const r = this.rings[i]; r.visible = u.alive; r.position.set(u.x, 0.05, u.z); const s = sel ? 1.12 + Math.sin(t * 5) * 0.05 : 0.9; r.scale.set(s, 1, s); (r.material as THREE.MeshBasicMaterial).opacity = sel ? 1 : 0.35;
      const d = this.dest[i]; const show = u.alive && u.goal && u.path.length > 0; d.visible = !!show;
      if (show) {
        d.position.set(u.goal!.x, 0.05, u.goal!.z); const ds = 1 + Math.sin(t * 6) * 0.1; d.scale.set(ds, 1, ds);
        let px = u.x, pz = u.z; this.c.set(OP_COL[i]);
        for (const w of u.path) {
          const len = Math.hypot(w.x - px, w.z - pz), n = Math.floor(len / 0.55);
          for (let j = 1; j <= n && k < 399; j++) { this.m.makeTranslation(px + ((w.x - px) * j) / n, 0.05, pz + ((w.z - pz) * j) / n); this.dots.setMatrixAt(k, this.m); this.dots.setColorAt(k, this.c.set(OP_COL[i]).multiplyScalar(1.6)); k++; }
          px = w.x; pz = w.z;
        }
      }
    });
    this.dots.count = k; this.dots.instanceMatrix.needsUpdate = true; if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    const ap = g.aimPreview;
    if (ap) {
      const len = 5; this.aim.visible = this.aimEnd.visible = true; this.aim.position.set(ap.u.x, 0.06, ap.u.z); this.aim.rotation.y = ap.ang; this.aim.scale.z = len;
      this.aimEnd.position.set(ap.u.x + Math.sin(ap.ang) * len, 0.06, ap.u.z + Math.cos(ap.ang) * len);
      const col = hdr(OP_COL[ap.u.id] ?? 0xffffff, 2); (this.aim.material as THREE.MeshBasicMaterial).color.copy(col); (this.aimEnd.material as THREE.MeshBasicMaterial).color.copy(col);
    } else this.aim.visible = this.aimEnd.visible = false;
    const tm = g.throwMode && pointer;
    this.thr.visible = this.thrR.visible = this.thrB.visible = !!tm;
    if (tm && pointer) {
      const th = (g.sel.length ? g.sel : g.ops).find((u) => u.alive); if (th) { this.thr.position.set(th.x, 0.04, th.z); this.thr.scale.set(15, 1, 15); }
      this.thrR.position.set(pointer.x, 0.07, pointer.z); const s = 0.6 + (Math.sin(t * 8) * 0.5 + 0.5) * 0.25; this.thrR.scale.set(s, 1, s);
      this.thrB.position.set(pointer.x, 0.05, pointer.z); this.thrB.scale.set(7, 1, 7);
    }
    if (this.pulseT < 0.6) {
      this.pulseT += dt; const p = this.pulseT / 0.6; this.pulse.visible = true; this.pulse.scale.set(0.3 + p * 1.1, 1, 0.3 + p * 1.1); (this.pulse.material as THREE.MeshBasicMaterial).opacity = 1 - p;
    } else this.pulse.visible = false;
  }
}
