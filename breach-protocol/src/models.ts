import * as THREE from 'three';
import * as T from './textures';

export interface Rig {
  root: THREE.Group; hips: THREE.Group; torso: THREE.Group; head: THREE.Group;
  shL: THREE.Group; shR: THREE.Group; elL: THREE.Group; elR: THREE.Group;
  hipL: THREE.Group; hipR: THREE.Group; knL: THREE.Group; knR: THREE.Group;
  rifle: THREE.Group; muzzle: THREE.Object3D; flash: THREE.Sprite; visor?: THREE.MeshStandardMaterial;
  hitMats: THREE.MeshStandardMaterial[];
}
export const SCALE = 1.55;
const Std = THREE.MeshStandardMaterial;
let fab: THREE.CanvasTexture | null = null;
let flashTex: THREE.CanvasTexture | null = null;
function flashMat() {
  if (!flashTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,160,0.9)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = 'rgba(255,240,200,0.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(32, 2); x.lineTo(32, 62); x.moveTo(2, 32); x.lineTo(62, 32); x.stroke();
    flashTex = new THREE.CanvasTexture(c); flashTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(4, 3, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
}

function limb(r: number, len: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), mat); m.position.y = -(len + 2 * r) / 2; return m;
}
const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };

export function createHuman(kind: 'op' | 'guard', idx: number): Rig {
  fab ??= T.fabric();
  const hitMats: THREE.MeshStandardMaterial[] = [];
  const hm = (m: THREE.MeshStandardMaterial) => { hitMats.push(m); return m; };
  const op = kind === 'op';
  const suit = hm(new Std(op ? { color: 0x3b444a, roughness: 0.92, normalMap: fab, normalScale: new THREE.Vector2(1.2, 1.2) } : { color: 0x2e241c, roughness: 0.95, normalMap: fab }));
  const vest = hm(new Std(op ? { color: 0x252c31, roughness: 0.85, normalMap: fab } : { color: 0x35332a, roughness: 0.9, normalMap: fab }));
  const pants = new Std({ color: op ? 0x23282b : 0x25272b, roughness: 0.9, normalMap: fab });
  const pouch = new Std({ color: op ? 0x3a4132 : 0x4a3a2a, roughness: 0.9 });
  const glove = new Std({ color: 0x101213, roughness: 0.8 });
  const boot = new Std({ color: 0x0f1011, roughness: 0.6 });
  const mask = new Std({ color: 0x0f1013, roughness: 0.9 });
  const gun = new Std({ color: 0x1a1c1f, roughness: 0.35, metalness: 0.85 });
  const poly = new Std({ color: 0x27292c, roughness: 0.5, metalness: 0.2 });
  const woodM = new Std({ color: 0x5a3820, roughness: 0.6 });

  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.98; root.add(hips);
  hips.add(box(0.34, 0.18, 0.22, pants, 0, 0.0, 0));
  if (!op) hips.add(box(0.42, 0.34, 0.3, suit, 0, -0.1, 0)); // long coat skirt
  const torso = new THREE.Group(); hips.add(torso);
  torso.add(box(op ? 0.38 : 0.44, 0.52, op ? 0.22 : 0.27, suit, 0, 0.3, 0));
  torso.add(box(op ? 0.43 : 0.48, op ? 0.44 : 0.4, op ? 0.28 : 0.31, vest, 0, 0.34, 0.005));
  if (op) {
    for (const x of [-0.12, 0, 0.12]) torso.add(box(0.1, 0.13, 0.06, pouch, x, 0.22, 0.17));
    torso.add(box(0.2, 0.1, 0.05, pouch, 0, 0.42, 0.16));
    torso.add(box(0.1, 0.1, 0.08, new Std({ color: 0x111, roughness: 0.6 }), 0.22, 0.5, 0.0)); // radio
    const band = new Std({ color: 0x111111, emissive: new THREE.Color(idx === 0 ? 0x37f0ff : 0xffa030), emissiveIntensity: 2.4 });
    torso.add(box(0.07, 0.05, 0.1, band, -0.28, 0.54, 0)); torso.add(box(0.07, 0.05, 0.1, band, 0.28, 0.54, 0));
  } else {
    torso.add(box(0.07, 0.07, 0.1, new Std({ color: 0x300, emissive: new THREE.Color(0xff2a20), emissiveIntensity: 1.8 }), 0.3, 0.46, 0));
    for (const x of [-0.12, 0.12]) torso.add(box(0.11, 0.12, 0.06, pouch, x, 0.2, 0.19));
  }
  // head
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  head.add(box(0.1, 0.1, 0.1, mask, 0, 0.0, 0));
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), op ? mask : new Std({ color: 0x14100e, roughness: 0.9 })); face.position.y = 0.1; head.add(face);
  let visor: THREE.MeshStandardMaterial | undefined;
  if (op) {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), new Std({ color: 0x1b1f22, roughness: 0.45, metalness: 0.3 }));
    helm.position.y = 0.1; helm.scale.set(1.05, 1, 1.15); head.add(helm);
    head.add(box(0.2, 0.025, 0.05, poly, 0, 0.17, 0.12)); // NVG mount
    visor = new Std({ color: 0x051510, emissive: new THREE.Color(idx === 0 ? 0x39ffb2 : 0x38b8ff), emissiveIntensity: 4.2, roughness: 0.2 });
    head.add(box(0.19, 0.05, 0.05, visor, 0, 0.1, 0.13));
    head.add(box(0.025, 0.06, 0.025, poly, 0.12, 0.1, 0.06)); // comms
  } else {
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), new Std({ color: 0x3b1514, roughness: 1 }));
    beanie.position.y = 0.11; beanie.scale.set(1.0, 1.1, 1.05); head.add(beanie);
    head.add(box(0.14, 0.03, 0.04, new Std({ color: 0xc8b090, roughness: 0.8 }), 0, 0.07, 0.12)); // eye slit
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.5), suit); hood.position.set(0, 0.1, -0.06); head.add(hood);
  }
  // arms
  const arm = (side: number) => {
    const sh = new THREE.Group(); sh.position.set(side * (op ? 0.25 : 0.29), 0.5, 0); sh.rotation.order = 'YXZ'; torso.add(sh);
    sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), suit));
    sh.add(limb(0.058, 0.2, suit));
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    el.add(limb(0.05, 0.17, suit));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), glove); hand.position.y = -0.31; el.add(hand);
    return { sh, el };
  };
  const aL = arm(-1), aR = arm(1);
  // legs
  const leg = (side: number) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.1, -0.02, 0); hips.add(hip);
    hip.add(limb(0.085, 0.3, pants));
    if (op) hip.add(box(0.1, 0.1, 0.06, pouch, side * 0.09, -0.3, 0.04));
    const kn = new THREE.Group(); kn.position.y = -0.47; hip.add(kn);
    kn.add(limb(0.07, 0.28, pants));
    if (op) kn.add(box(0.12, 0.1, 0.06, glove, 0, 0.02, 0.07));
    kn.add(box(0.12, 0.13, 0.2, boot, 0, -0.44, 0.03));
    kn.add(box(0.12, 0.05, 0.27, boot, 0, -0.5, 0.06));
    return { hip, kn };
  };
  const lL = leg(-1), lR = leg(1);
  // rifle
  const rifle = new THREE.Group(); rifle.position.set(0.1, 0.37, 0.2); torso.add(rifle);
  rifle.add(box(0.06, 0.09, 0.38, gun, 0, 0, 0.12));
  rifle.add(box(0.05, 0.05, 0.26, poly, 0, -0.01, 0.4));
  rifle.add(box(0.05, 0.12, 0.05, poly, 0, -0.1, 0.08));
  rifle.add(box(0.04, 0.17, 0.07, gun, 0, -0.14, 0.2, ));
  rifle.add(box(0.05, 0.1, 0.2, op ? poly : woodM, 0, -0.01, -0.14));
  if (op) {
    const sup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 10).rotateX(Math.PI / 2), gun); sup.position.set(0, 0, 0.7); rifle.add(sup);
    rifle.add(box(0.05, 0.04, 0.1, gun, 0.055, 0.0, 0.46));
    rifle.add(box(0.012, 0.012, 0.012, new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.2, 0.2) }), 0.055, 0.0, 0.52)); // laser aperture
    rifle.add(box(0.07, 0.05, 0.03, gun, 0, 0.075, 0.1)); // sight
  } else {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8).rotateX(Math.PI / 2), gun); bar.position.set(0, 0.01, 0.62); rifle.add(bar);
    const mag = box(0.04, 0.2, 0.07, gun, 0, -0.17, 0.2); mag.rotation.x = 0.35; rifle.add(mag);
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, op ? 0.88 : 0.8); rifle.add(muzzle);
  const flash = new THREE.Sprite(flashMat()); flash.position.copy(muzzle.position); flash.scale.setScalar(0.5); flash.visible = false; rifle.add(flash);

  root.scale.setScalar(SCALE);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { root, hips, torso, head, shL: aL.sh, shR: aR.sh, elL: aL.el, elR: aR.el, hipL: lL.hip, hipR: lR.hip, knL: lL.kn, knR: lR.kn, rifle, muzzle, flash, visor, hitMats };
}

export interface Pose { phase: number; move: number; crouch: number; recoil: number; stun: number; kick: number; throwT: number; dead: number; t: number; hit: number }

export function poseRig(r: Rig, p: Pose) {
  const c = p.crouch, ph = p.phase, mv = p.move;
  r.hips.position.y = 0.98 - 0.38 * c - Math.abs(Math.cos(ph)) * 0.03 * mv;
  r.hipL.rotation.x = Math.sin(ph) * 0.8 * mv - 1.0 * c; r.hipR.rotation.x = -Math.sin(ph) * 0.8 * mv - 1.0 * c;
  r.knL.rotation.x = Math.max(0, Math.sin(ph + 1.7)) * 1.0 * mv + 1.9 * c;
  r.knR.rotation.x = Math.max(0, -Math.sin(ph + 1.7)) * 1.0 * mv + 1.9 * c;
  if (p.kick > 0) { const k = Math.sin(p.kick * Math.PI); r.hipR.rotation.x = -1.45 * k; r.knR.rotation.x = 0.1 + (1 - k) * 0.8; r.torso.rotation.x = -0.25 * k; }
  else r.torso.rotation.x = 0.1 * c + 0.06 * mv - p.recoil * 0.07;
  r.torso.rotation.y = Math.sin(ph) * 0.07 * mv;
  r.head.rotation.x = -0.05 + Math.sin(p.t * 1.7) * 0.01 - p.recoil * 0.05;
  // rifle ready pose
  const sway = Math.sin(ph) * 0.05 * mv;
  r.shR.rotation.set(-1.0 - p.recoil * 0.06 + sway, -0.32, 0.05); r.elR.rotation.x = -1.25;
  r.shL.rotation.set(-1.36 + sway, 0.62, -0.05); r.elL.rotation.x = -0.42;
  r.rifle.position.z = 0.2 - p.recoil * 0.05; r.rifle.rotation.x = -p.recoil * 0.05;
  if (p.stun > 0) {
    const s = Math.min(1, p.stun * 4), w = Math.sin(p.t * 6) * 0.12 * s;
    r.shL.rotation.set(-2.3 * s + (1 - s) * -1.36, 0.3, 0); r.shR.rotation.set(-2.2 * s + (1 - s) * -1, -0.3, 0); r.elL.rotation.x = -1.7 * s; r.elR.rotation.x = -1.7 * s;
    r.torso.rotation.z = w; r.head.rotation.x = 0.35 * s; r.rifle.rotation.x = 0.7 * s;
  } else r.torso.rotation.z = 0;
  if (p.throwT > 0) { const t = p.throwT; r.shR.rotation.set(-3.0 + t * 2.4, -0.1, 0); r.elR.rotation.x = -0.2 - (1 - t) * 1.2; r.torso.rotation.y = -0.4 + t * 0.7; }
  if (p.dead > 0) {
    const e = 1 - Math.pow(1 - Math.min(1, p.dead), 3);
    r.root.rotation.x = -1.5 * e; r.root.position.y = 0.12 * e;
    r.shL.rotation.set(0.3 * e - (1 - e) * 1.36, 0.6, -0.5 * e); r.shR.rotation.set(0.1 * e - (1 - e), -0.2, 0.7 * e); r.elL.rotation.x = -0.3; r.elR.rotation.x = -0.3;
    r.hipL.rotation.x = 0.1 * e; r.hipR.rotation.x = -0.2 * e; r.knL.rotation.x = 0.3 * e; r.knR.rotation.x = 0.1; r.hips.position.y = 0.98;
  } else { r.root.rotation.x = 0; r.root.position.y = 0; }
  for (const m of r.hitMats) { m.emissive.setRGB(p.hit * 1.2, p.hit * 0.9, p.hit * 0.8); m.emissiveIntensity = 1; }
  if (r.visor) r.visor.emissiveIntensity = p.dead > 0 ? 0 : 3.6 + Math.sin(p.t * 3) * 0.6;
}
