import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const M = {
  gun: new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.32, metalness: 0.9 }),
  poly: new THREE.MeshStandardMaterial({ color: 0x34383d, roughness: 0.6, metalness: 0.2 }),
  tan: new THREE.MeshStandardMaterial({ color: 0x7a6a4e, roughness: 0.55, metalness: 0.15 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.5, metalness: 0.05 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.25, metalness: 0.95 }),
  glowC: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3.5, 4.5) }),
  glowR: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2) }),
};
const rb = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = 0.015) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); o.position.set(x, y, z); return o; };
const cyl = (r: number, len: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 14) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2), m); o.position.set(x, y, z); return o; };

/** All guns point along +Z, grip origin at (0,0,0). Returns group + muzzle anchor. */
export function pistol(): { g: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(rb(0.06, 0.07, 0.24, M.gun, 0, 0.05, 0.08));            // slide
  g.add(rb(0.055, 0.05, 0.2, M.poly, 0, 0.0, 0.07));            // frame
  const grip = rb(0.05, 0.13, 0.07, M.poly, 0, -0.06, -0.01); grip.rotation.x = 0.25; g.add(grip);
  g.add(cyl(0.012, 0.05, M.steel, 0, 0.05, 0.215, 8));
  g.add(rb(0.03, 0.015, 0.03, M.glowR, 0, 0.09, 0.0, 0.005)); // sight dot
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.05, 0.25); g.add(muzzle);
  return { g, muzzle };
}
export function rifle(): { g: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(rb(0.075, 0.1, 0.36, M.gun, 0, 0.03, 0.1));            // receiver
  g.add(rb(0.07, 0.075, 0.3, M.tan, 0, 0.02, 0.42));           // handguard
  for (let k = 0; k < 4; k++) g.add(rb(0.075, 0.012, 0.03, M.gun, 0, 0.065, 0.32 + k * 0.06, 0.004)); // rail ribs
  g.add(cyl(0.016, 0.26, M.gun, 0, 0.03, 0.68)); g.add(cyl(0.024, 0.07, M.gun, 0, 0.03, 0.83)); // barrel + brake
  const mag = rb(0.045, 0.2, 0.08, M.poly, 0, -0.1, 0.16); mag.rotation.x = 0.28; g.add(mag);
  const grip = rb(0.045, 0.13, 0.06, M.poly, 0, -0.07, -0.02); grip.rotation.x = 0.35; g.add(grip);
  g.add(rb(0.06, 0.09, 0.24, M.tan, 0, 0.0, -0.22));            // stock
  g.add(rb(0.07, 0.11, 0.04, M.poly, 0, -0.005, -0.35));
  g.add(rb(0.05, 0.06, 0.12, M.gun, 0, 0.12, 0.08)); g.add(rb(0.04, 0.035, 0.005, M.glowC, 0, 0.125, 0.142, 0.002)); // optic
  g.add(cyl(0.02, 0.07, M.gun, 0.045, 0.02, 0.46)); g.add(rb(0.008, 0.008, 0.008, M.glowR, 0.045, 0.02, 0.5, 0.002)); // laser
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.03, 0.88); g.add(muzzle);
  return { g, muzzle };
}
export function shotgun(): { g: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  g.add(rb(0.08, 0.1, 0.34, M.gun, 0, 0.03, 0.08));
  g.add(cyl(0.022, 0.6, M.gun, 0, 0.055, 0.5)); g.add(cyl(0.02, 0.5, M.gun, 0, 0.0, 0.45)); // barrel + tube mag
  const pump = rb(0.075, 0.07, 0.2, M.wood, 0, 0.005, 0.42); pump.name = 'pump'; g.add(pump);
  for (let k = 0; k < 4; k++) g.add(rb(0.078, 0.01, 0.015, M.poly, 0, 0.042, 0.35 + k * 0.045, 0.003));
  const grip = rb(0.05, 0.12, 0.06, M.wood, 0, -0.07, -0.03); grip.rotation.x = 0.4; g.add(grip);
  g.add(rb(0.065, 0.1, 0.3, M.wood, 0, -0.01, -0.24, 0.03));
  for (let k = 0; k < 4; k++) g.add(rb(0.02, 0.05, 0.02, new THREE.MeshStandardMaterial({ color: 0xc8281a, roughness: 0.5 }), 0.05, 0.03, -0.05 + k * 0.03, 0.006)); // side shell carrier
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.055, 0.82); g.add(muzzle);
  return { g, muzzle };
}
export const WMAT = M;
export { rb, cyl };
