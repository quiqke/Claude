import * as THREE from 'three';

export type Weapon = 'pistols' | 'rifle' | 'shotgun';
export interface PlayerRig {
  root: THREE.Group; hips: THREE.Group; torso: THREE.Group; hipL: THREE.Group; hipR: THREE.Group; knL: THREE.Group; knR: THREE.Group;
  shL: THREE.Group; shR: THREE.Group; guns: Record<Weapon, THREE.Group>; muzzles: Record<Weapon, THREE.Object3D[]>; flash: THREE.Sprite; lamp: THREE.Object3D; hitMats: THREE.MeshStandardMaterial[];
}
const Std = THREE.MeshStandardMaterial;
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const limb = (r: number, len: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 3, 8), m); o.position.y = -(len + 2 * r) / 2; return o; };

export function flashSpriteMat() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,220,140,0.9)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(255,240,200,0.9)'; x.lineWidth = 4; x.beginPath(); x.moveTo(32, 0); x.lineTo(32, 64); x.moveTo(0, 32); x.lineTo(64, 32); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, color: new THREE.Color(5, 3.6, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
}

export function createMarine(): PlayerRig {
  const armor = new Std({ color: 0x2c343c, roughness: 0.45, metalness: 0.55 });
  const suit = new Std({ color: 0x1c2126, roughness: 0.85 });
  const plate = new Std({ color: 0x3e4852, roughness: 0.35, metalness: 0.7 });
  const accent = new Std({ color: 0x111, emissive: new THREE.Color(0x30e0ff), emissiveIntensity: 3 });
  const gun = new Std({ color: 0x1a1c1f, roughness: 0.35, metalness: 0.85 });
  const poly = new Std({ color: 0x2a2d30, roughness: 0.6 });
  const hitMats = [armor, suit, plate];
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.98; root.add(hips);
  hips.add(box(0.38, 0.2, 0.26, suit));
  const torso = new THREE.Group(); hips.add(torso);
  torso.add(box(0.44, 0.56, 0.26, suit, 0, 0.3, 0));
  torso.add(box(0.5, 0.46, 0.34, armor, 0, 0.36, 0));
  torso.add(box(0.36, 0.2, 0.06, plate, 0, 0.42, 0.18));
  for (const x of [-0.13, 0, 0.13]) torso.add(box(0.1, 0.12, 0.07, poly, x, 0.2, 0.19));
  torso.add(box(0.06, 0.18, 0.02, accent, -0.18, 0.4, 0.18));
  torso.add(box(0.34, 0.3, 0.14, poly, 0, 0.36, -0.22)); // backpack
  // shoulder pads + flashlight on left shoulder
  for (const s of [-1, 1]) { const p = box(0.2, 0.1, 0.26, plate, s * 0.31, 0.6, 0); p.rotation.z = s * 0.35; torso.add(p); }
  const lampBody = box(0.09, 0.09, 0.18, gun, -0.27, 0.72, 0.08); torso.add(lampBody);
  torso.add(box(0.07, 0.07, 0.01, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5) }), -0.27, 0.72, 0.18));
  const lamp = new THREE.Object3D(); lamp.position.set(-0.27, 0.72, 0.2); torso.add(lamp);
  // head
  const head = new THREE.Group(); head.position.y = 0.72; torso.add(head);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), armor); helm.scale.set(1, 1.05, 1.12); helm.position.y = 0.1; head.add(helm);
  head.add(box(0.24, 0.07, 0.06, new Std({ color: 0x051010, emissive: new THREE.Color(0x30e0ff), emissiveIntensity: 4 }), 0, 0.1, 0.17));
  head.add(box(0.18, 0.08, 0.08, poly, 0, 0.0, 0.14));
  // arms
  const arm = (s: number) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.3, 0.54, 0); sh.rotation.order = 'YXZ'; torso.add(sh);
    sh.add(limb(0.065, 0.22, suit)); const el = new THREE.Group(); el.position.y = -0.34; sh.add(el); el.add(limb(0.058, 0.2, armor));
    return sh;
  };
  const shL = arm(-1), shR = arm(1);
  shL.rotation.set(-1.45, 0.45, 0); shR.rotation.set(-1.4, -0.35, 0);
  (shL.children[1] as THREE.Group).rotation.x = -0.25; (shR.children[1] as THREE.Group).rotation.x = -0.3;
  const leg = (s: number) => {
    const hp = new THREE.Group(); hp.position.set(s * 0.11, -0.02, 0); hips.add(hp); hp.add(limb(0.09, 0.3, suit));
    hp.add(box(0.14, 0.14, 0.08, plate, 0, -0.42, 0.08));
    const kn = new THREE.Group(); kn.position.y = -0.48; hp.add(kn); kn.add(limb(0.075, 0.28, armor)); kn.add(box(0.14, 0.14, 0.26, poly, 0, -0.44, 0.04));
    return { hp, kn };
  };
  const lL = leg(-1), lR = leg(1);
  // weapons (held at chest, pointing +z)
  const mk = () => { const g = new THREE.Group(); g.position.set(0, 0.4, 0.3); torso.add(g); return g; };
  const guns = { pistols: mk(), rifle: mk(), shotgun: mk() } as Record<Weapon, THREE.Group>;
  const muzzles = { pistols: [] as THREE.Object3D[], rifle: [] as THREE.Object3D[], shotgun: [] as THREE.Object3D[] };
  for (const s of [-1, 1]) {
    const g = guns.pistols; g.add(box(0.06, 0.1, 0.28, gun, s * 0.2, -0.02, 0.12)); g.add(box(0.05, 0.12, 0.06, poly, s * 0.2, -0.1, 0.03));
    const m = new THREE.Object3D(); m.position.set(s * 0.2, 0, 0.3); g.add(m); muzzles.pistols.push(m);
  }
  { const g = guns.rifle; g.position.x = 0.12; g.add(box(0.08, 0.12, 0.7, gun, 0, 0, 0.18)); g.add(box(0.06, 0.2, 0.08, gun, 0, -0.14, 0.15)); g.add(box(0.07, 0.11, 0.26, poly, 0, -0.02, -0.25)); g.add(box(0.05, 0.05, 0.1, accent, 0, 0.09, 0.1)); const m = new THREE.Object3D(); m.position.set(0, 0.0, 0.58); g.add(m); muzzles.rifle.push(m); }
  { const g = guns.shotgun; g.position.x = 0.12; g.add(box(0.09, 0.11, 0.78, gun, 0, 0, 0.2)); g.add(box(0.1, 0.08, 0.24, new Std({ color: 0x4a2e1a, roughness: 0.6 }), 0, -0.07, 0.3)); g.add(box(0.08, 0.13, 0.28, new Std({ color: 0x4a2e1a, roughness: 0.6 }), 0, -0.04, -0.28)); const m = new THREE.Object3D(); m.position.set(0, 0.02, 0.62); g.add(m); muzzles.shotgun.push(m); }
  const flash = new THREE.Sprite(flashSpriteMat()); flash.visible = false; flash.scale.setScalar(0.8); root.add(flash);
  root.scale.setScalar(1.4);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  root.rotation.order = 'YXZ';
  return { root, hips, torso, hipL: lL.hp, hipR: lR.hp, knL: lL.kn, knR: lR.kn, shL, shR, guns, muzzles, flash, lamp, hitMats };
}

/** Legs follow the movement direction relative to the aim; upper body aims. */
export function poseMarine(r: PlayerRig, phase: number, move: number, rel: number, recoil: number, dead: number, hit: number) {
  const fwd = Math.cos(rel), side = Math.sin(rel), sw = Math.sin(phase) * move;
  r.hipL.rotation.set(-sw * 0.85 * fwd, 0, sw * 0.4 * side); r.hipR.rotation.set(sw * 0.85 * fwd, 0, -sw * 0.4 * side);
  r.knL.rotation.x = Math.max(0, Math.sin(phase + 1.7)) * move; r.knR.rotation.x = Math.max(0, -Math.sin(phase + 1.7)) * move;
  r.hips.position.y = 0.98 - Math.abs(Math.cos(phase)) * 0.04 * move;
  r.torso.rotation.x = 0.06 * move - recoil * 0.08;
  for (const g of Object.values(r.guns)) g.position.z = 0.3 - recoil * 0.07;
  if (dead > 0) { r.root.rotation.x = -1.45 * Math.min(1, dead); r.root.position.y = 0.15 * Math.min(1, dead); } else { r.root.rotation.x = 0; r.root.position.y = 0; }
  for (const m of r.hitMats) m.emissive.setRGB(hit * 1.5, hit * 0.2, hit * 0.1);
}
