import * as THREE from 'three';
export class CamCtl {
  tx = 8; tz = 25; dist = 22; tDist = 22; pitch = (56 * Math.PI) / 180;
  menu = 1; menuT = 0; deploying = false;
  private look = new THREE.Vector3();
  constructor(public cam: THREE.PerspectiveCamera) {}
  resize(w: number, h: number) {
    const a = w / h; this.cam.aspect = a; this.cam.fov = a < 0.8 ? 56 : a < 1.2 ? 46 : 38; this.cam.updateProjectionMatrix();
  }
  get minD() { return this.cam.aspect < 0.8 ? 14 : 10; }
  get maxD() { return this.cam.aspect < 0.8 ? 52 : 42; }
  zoomBy(f: number) { this.tDist = Math.max(this.minD, Math.min(this.maxD, this.tDist * f)); }
  panPixels(dx: number, dy: number, viewH: number) {
    const s = (2 * this.dist * Math.tan((this.cam.fov * Math.PI) / 360)) / viewH;
    this.tx -= dx * s; this.tz -= (dy * s) / Math.sin(this.pitch);
    this.clamp();
  }
  pan(dx: number, dz: number) { this.tx += dx; this.tz += dz; this.clamp(); }
  focus(x: number, z: number) { this.tx = x; this.tz = z + 2.5; this.clamp(); }
  private clamp() { this.tx = Math.max(3, Math.min(45, this.tx)); this.tz = Math.max(3, Math.min(30, this.tz)); }
  update(dt: number, shake: number) {
    this.dist += (this.tDist - this.dist) * Math.min(1, dt * 8);
    if (this.deploying) this.menu = Math.max(0, this.menu - dt / 1.6);
    this.menuT += dt;
    const e = this.menu * this.menu * (3 - 2 * this.menu);
    const gy = Math.sin(this.pitch) * this.dist, gz = Math.cos(this.pitch) * this.dist;
    const a = this.menuT * 0.07 + 0.6, ox = 24 + Math.sin(a) * 34, oz = 15 + Math.cos(a) * 30 + 8;
    const px = this.tx + (ox - this.tx) * e, py = gy + (17 - gy) * e, pz = this.tz + gz + (oz - (this.tz + gz)) * e;
    const lx = this.tx + (24 - this.tx) * e, lz = this.tz + (15 - this.tz) * e;
    const sh = shake * 0.35;
    this.cam.position.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz + (Math.random() - 0.5) * sh);
    this.look.set(lx, 0, lz); this.cam.lookAt(this.look);
  }
}
