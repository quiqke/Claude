import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { pistol, rifle, shotgun, rb } from './weapons';

export type Weapon = 'pistols' | 'rifle' | 'shotgun';
export interface Marine {
  root: THREE.Group; guns: Record<Weapon, THREE.Group>; muzzles: Record<Weapon, THREE.Object3D[]>; flash: THREE.Sprite; lamp: THREE.Object3D;
  glb: boolean;
  update(dt: number, weapon: Weapon, speed: number, rel: number, recoil: number, dead: number, hit: number, phase: number): void;
}

export function flashSpriteMat() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,220,140,0.9)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(255,240,200,0.9)'; x.lineWidth = 4; x.beginPath(); x.moveTo(32, 0); x.lineTo(32, 64); x.moveTo(0, 32); x.lineTo(64, 32); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, color: new THREE.Color(5, 3.6, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
}

/** Shared gear: weapons, shoulder spotlight housing, backpack, muzzle flash. */
function gear(root: THREE.Group) {
  const guns = { pistols: new THREE.Group(), rifle: new THREE.Group(), shotgun: new THREE.Group() } as Record<Weapon, THREE.Group>;
  const muzzles: Record<Weapon, THREE.Object3D[]> = { pistols: [], rifle: [], shotgun: [] };
  for (const s of [-1, 1]) { const p = pistol(); p.g.position.x = s * 0.001; const holder = new THREE.Group(); holder.add(p.g); holder.name = s < 0 ? 'L' : 'R'; guns.pistols.add(holder); muzzles.pistols.push(p.muzzle); }
  const r = rifle(); guns.rifle.add(r.g); muzzles.rifle.push(r.muzzle);
  const sg = shotgun(); guns.shotgun.add(sg.g); muzzles.shotgun.push(sg.muzzle);
  for (const g of Object.values(guns)) root.add(g);
  const flash = new THREE.Sprite(flashSpriteMat()); flash.visible = false; root.add(flash);
  const lampM = new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.3, metalness: 0.9 });
  const lampG = new THREE.Group(); lampG.add(rb(0.12, 0.12, 0.2, lampM, 0, 0, 0, 0.03));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5) })); lens.position.z = 0.102; lampG.add(lens);
  const lamp = new THREE.Object3D(); lamp.position.z = 0.12; lampG.add(lamp); root.add(lampG);
  const pack = new THREE.Group(); const pm = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.55, metalness: 0.4 });
  pack.add(rb(0.36, 0.42, 0.16, pm, 0, 0, 0, 0.05)); pack.add(rb(0.1, 0.3, 0.1, pm, 0.21, -0.02, 0.0, 0.03)); pack.add(rb(0.03, 0.18, 0.005, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.6, 3.2) }), -0.1, 0.05, -0.085, 0.004));
  root.add(pack);
  return { guns, muzzles, flash, lampG, lamp, pack };
}

// ---------------------------------------------------------------- GLB marine (three.js Soldier.glb, Mixamo rig)
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _d = new THREE.Vector3();
/** Rotate a bone so that the bone→child direction points along `dir` (world space). */
function aimBone(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.getWorldPosition(_v); child.getWorldPosition(_c); _d.subVectors(_c, _v).normalize();
  _q.setFromUnitVectors(_d, dir);
  bone.getWorldQuaternion(_wq); bone.parent!.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(_q.multiply(_wq)));
  bone.updateMatrixWorld(true);
}

export async function loadSoldier(url: string): Promise<Marine | null> {
  try {
    const gltf = await new GLTFLoader().loadAsync(url);
    const model = gltf.scene;
    const root = new THREE.Group(); root.rotation.order = 'YXZ';
    const holder = new THREE.Group(); holder.add(model); root.add(holder);
    model.rotation.y = Math.PI; // asset faces -Z
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true); const h = box.max.y - box.min.y || 1.8;
    const S = 2.35 / h; holder.scale.setScalar(S);
    const hitMats: THREE.MeshStandardMaterial[] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const mat = (m.material as THREE.MeshStandardMaterial).clone(); m.material = mat;
      if (m.name.includes('visor')) { mat.emissive = new THREE.Color(0x30e0ff); mat.emissiveIntensity = 2.6; mat.color.setHex(0x0a2a30); }
      else { mat.color.setHex(0x4e5864); mat.roughness = 0.42; mat.metalness = 0.55; hitMats.push(mat); }
    });
    const bone = (n: string) => model.getObjectByName('mixamorig' + n)!;
    const B = { spine: bone('Spine2'), head: bone('Head'), rA: bone('RightArm'), rF: bone('RightForeArm'), rH: bone('RightHand'), rM: bone('RightHandMiddle1'), lA: bone('LeftArm'), lF: bone('LeftForeArm'), lH: bone('LeftHand'), lM: bone('LeftHandMiddle1'), lS: bone('LeftShoulder') };
    if (Object.values(B).some((b) => !b)) return null;
    const mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => gltf.animations.find((a) => a.name === n)!;
    const idle = mixer.clipAction(clip('Idle')), walk = mixer.clipAction(clip('Walk')), run = mixer.clipAction(clip('Run'));
    for (const a of [idle, walk, run]) { a.play(); a.setEffectiveWeight(0); }
    idle.setEffectiveWeight(1);
    const G = gear(root);
    const tmp = new THREE.Vector3(), f = new THREE.Vector3(), r = new THREE.Vector3(), dn = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3();
    const comb = (a: number, b: number, c: number) => dir.set(0, 0, 0).addScaledVector(f, a).addScaledVector(dn, b).addScaledVector(r, c).normalize();
    const mk: Marine = {
      root, glb: true, ...G,
      update(dt, weapon, speed, rel, recoil, dead, hit) {
        const back = Math.cos(rel) < -0.3, run01 = Math.min(1, Math.max(0, (speed - 2.5) / 3.5)), mv = Math.min(1, speed / 1.5);
        idle.setEffectiveWeight(1 - mv); walk.setEffectiveWeight(mv * (1 - run01)); run.setEffectiveWeight(mv * run01);
        const ts = back ? -0.9 : 1; walk.timeScale = ts * Math.max(0.6, speed / 2.6); run.timeScale = ts * Math.max(0.7, speed / 6);
        mixer.update(dead > 0 ? 0 : dt);
        root.updateMatrixWorld(true);
        // upper body aiming override (forward = root +Z)
        const ry = root.rotation.y; f.set(Math.sin(ry), 0, Math.cos(ry)); r.set(-f.z, 0, f.x);
        if (dead <= 0) {
          if (weapon === 'pistols') {
            aimBone(B.rA, B.rF, comb(0.92, 0.32, 0.12)); aimBone(B.rF, B.rH, comb(1, 0.05, 0.05));
            aimBone(B.lA, B.lF, comb(0.92, 0.32, -0.12)); aimBone(B.lF, B.lH, comb(1, 0.05, -0.05));
          } else {
            aimBone(B.rA, B.rF, comb(0.3, 0.9, 0.12)); aimBone(B.rF, B.rH, comb(0.95, 0.1, -0.35));
            aimBone(B.lA, B.lF, comb(0.62, 0.62, -0.38)); aimBone(B.lF, B.lH, comb(0.85, 0.05, -0.5));
          }
        }
        // weapons follow the hands, always pointing forward
        const place = (g: THREE.Object3D, hand: THREE.Object3D, mid: THREE.Object3D, back: number) => { mid.getWorldPosition(tmp); root.worldToLocal(tmp); g.position.set(tmp.x, tmp.y, tmp.z - back - recoil * 0.06); };
        G.guns.rifle.visible = weapon === 'rifle'; G.guns.shotgun.visible = weapon === 'shotgun'; G.guns.pistols.visible = weapon === 'pistols';
        if (weapon === 'pistols') { const [L, R] = G.guns.pistols.children; place(L, B.lH, B.lM, 0.02); place(R, B.rH, B.rM, 0.02); G.guns.pistols.position.set(0, 0, 0); }
        else place(G.guns[weapon], B.rH, B.rM, 0.04);
        B.lS.getWorldPosition(tmp); root.worldToLocal(tmp); G.lampG.position.set(tmp.x + 0.02, tmp.y + 0.14, tmp.z + 0.04);
        B.spine.getWorldPosition(tmp); root.worldToLocal(tmp); G.pack.position.set(tmp.x, tmp.y + 0.05, tmp.z - 0.27);
        root.rotation.x = dead > 0 ? -1.45 * Math.min(1, dead) : 0; root.position.y = dead > 0 ? 0.2 * Math.min(1, dead) : 0;
        for (const m of hitMats) { m.emissive.setRGB(hit * 1.6, hit * 0.2, hit * 0.1); }
      },
    };
    return mk;
  } catch (e) { console.warn('GLB marine unavailable, using procedural model', e); return null; }
}

// ---------------------------------------------------------------- procedural fallback (sculpted, smooth)
export function createMarine(): Marine {
  const armor = new THREE.MeshStandardMaterial({ color: 0x2f3842, roughness: 0.4, metalness: 0.6 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x1e2328, roughness: 0.85 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x062026, emissive: new THREE.Color(0x30e0ff), emissiveIntensity: 3, roughness: 0.2 });
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const cap = (r: number, l: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m); o.position.y = -(l + 2 * r) / 2; return o; };
  const hips = new THREE.Group(); hips.position.y = 1.15; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.32, 6, 16), suit); chest.position.y = 0.38; torso.add(chest);
  torso.add(rb(0.56, 0.5, 0.36, armor, 0, 0.42, 0.02, 0.1));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), armor); head.position.y = 0.92; head.scale.set(1, 1.05, 1.12); torso.add(head);
  torso.add(rb(0.28, 0.07, 0.08, visor, 0, 0.93, 0.19, 0.03));
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(s * 0.14, -0.02, 0); hips.add(hp); hp.add(cap(0.1, 0.42, suit));
    const kn = new THREE.Group(); kn.position.y = -0.6; hp.add(kn); kn.add(cap(0.09, 0.38, armor)); legs.push(hp, kn);
    const sh = new THREE.Group(); sh.position.set(s * 0.36, 0.66, 0.05); sh.rotation.set(-1.35, s * -0.3, 0); torso.add(sh); sh.add(cap(0.08, 0.3, suit));
    torso.add(rb(0.26, 0.14, 0.3, armor, s * 0.36, 0.74, 0, 0.06));
  }
  const G = gear(root);
  G.guns.rifle.position.set(-0.12, 1.55, 0.35); G.guns.shotgun.position.set(-0.12, 1.55, 0.35);
  const [L, R] = G.guns.pistols.children; L.position.set(0.22, 1.6, 0.55); R.position.set(-0.22, 1.6, 0.55);
  G.lampG.position.set(0.3, 1.95, 0.1); G.pack.position.set(0, 1.5, -0.3);
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return {
    root, glb: false, ...G,
    update(_dt, weapon, speed, rel, recoil, dead, hit, phase) {
      const mv = Math.min(1, speed / 5), fw = Math.cos(rel), sw = Math.sin(phase) * mv;
      legs[0].rotation.x = -sw * 0.8 * fw; legs[2].rotation.x = sw * 0.8 * fw; legs[1].rotation.x = Math.max(0, Math.sin(phase + 1.7)) * mv; legs[3].rotation.x = Math.max(0, -Math.sin(phase + 1.7)) * mv;
      for (const w of ['pistols', 'rifle', 'shotgun'] as Weapon[]) { G.guns[w].visible = weapon === w; }
      G.guns.rifle.position.z = G.guns.shotgun.position.z = 0.35 - recoil * 0.06;
      root.rotation.x = dead > 0 ? -1.45 * Math.min(1, dead) : 0; root.position.y = dead > 0 ? 0.2 * Math.min(1, dead) : 0;
      armor.emissive.setRGB(hit * 1.5, hit * 0.2, hit * 0.1);
    },
  };
}
