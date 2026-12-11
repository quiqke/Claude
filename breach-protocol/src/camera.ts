import * as THREE from 'three';
import { W, H } from './level';
export class CamCtl {
  tx = 8; tz = 50; dist = 15; tDist = 15; lastManual = -99; clock = 0; pitch = (56 * Math.PI) / 180;
  menu = 1; menuT = 0; deploying = false;
  private look = new THREE.Vector3();
  constructor(public cam: THREE.PerspectiveCamera) {}
  resize(w: number, h: number) {
    const a = w / h; this.cam.aspect = a; this.cam.fov = a < 0.8 ? 56 : a < 1.2 ? 46 : 38; this.cam.updateProjectionMatrix();
  }
  get minD() { return this.cam.aspect < 0.8 ? 9 : 7; }
  get maxD() { return this.cam.aspect < 0.8 ? 60 : 50; }
  zoomBy(f: number) { this.tDist = Math.max(this.minD, Math.min(this.maxD, this.tDist * f)); }
  panPixels(dx: number, dy: number, viewH: number) {
    const s = (2 * this.dist * Math.tan((this.cam.fov * Math.PI) / 360)) / viewH;
    this.tx -= dx * s; this.tz -= (dy * s) / Math.sin(this.pitch);
    this.clamp(); this.lastManual = this.clock;
  }
  pan(dx: number, dz: number) { this.tx += dx; this.tz += dz; this.clamp(); this.lastManual = this.clock; }
  follow(x: number, z: number, dt: number) { if (this.clock - this.lastManual < 1.6) return; const k = Math.min(1, dt * 2.6); this.tx += (x - this.tx) * k; this.tz += (z + 1.5 - this.tz) * k; this.clamp(); }
  focus(x: number, z: number) { this.tx = x; this.tz = z + 2.5; this.clamp(); }
  private clamp() { this.tx = Math.max(3, Math.min(W - 3, this.tx)); this.tz = Math.max(3, Math.min(H - (this.cam.aspect < 0.8 ? 14 : 9), this.tz)); }
  update(dt: number, shake: number) {
    this.clock += dt; this.dist += (this.tDist - this.dist) * Math.min(1, dt * 8);
    if (this.deploying) this.menu = Math.max(0, this.menu - dt / 1.6);
    this.menuT += dt;
    const e = this.menu * this.menu * (3 - 2 * this.menu);
    const gy = Math.sin(this.pitch) * this.dist, gz = Math.cos(this.pitch) * this.dist;
    const a = this.menuT * 0.06 + 0.6, ox = W / 2 + Math.sin(a) * 52, oz = H / 2 + Math.cos(a) * 44 + 10;
    const px = this.tx + (ox - this.tx) * e, py = gy + (30 - gy) * e, pz = this.tz + gz + (oz - (this.tz + gz)) * e;
    const lx = this.tx + (W / 2 - this.tx) * e, lz = this.tz + (H / 2 - this.tz) * e;
    const sh = shake * 0.35;
    this.cam.position.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz + (Math.random() - 0.5) * sh);
    this.look.set(lx, 0, lz); this.cam.lookAt(this.look);
  }
}
