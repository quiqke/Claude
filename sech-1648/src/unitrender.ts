import * as THREE from 'three';
import type { Unit, Squad } from './entities';
import { flagMat, FLAG_GEO } from './entities';
import type { Team } from './config';
import { bodyGeo, legGeo, pikeGeo, musketGeo, saberGeo, axeGeo, carryGeo, horseGeo, horseLegGeo, carriageGeo, barrelGeo, bannerPoleGeo } from './unitmodels';

const CAP = 900;
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, flatShading: true });

class Pool {
  mesh: THREE.InstancedMesh;
  n = 0;
  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, cap = CAP, mat: THREE.Material = MAT) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  push(m: THREE.Matrix4, c: THREE.Color) {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n, c);
    this.n++;
  }
  begin() { this.n = 0; }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

type BodyKey = 'villager' | 'pike' | 'musket' | 'cavalry' | 'crew';

export class UnitRenderer {
  bodies: Record<BodyKey, Pool>[] = [];
  legs: Pool[] = [];
  vlegs: Pool[] = [];
  horses: Pool[] = [];
  carriages: Pool[] = [];
  barrels: Pool[] = [];
  pike: Pool; musket: Pool; saber: Pool; axe: Pool; carry: Pool; hleg: Pool; pole: Pool;
  banners: THREE.Mesh[][] = [[], []];
  private frustum = new THREE.Frustum();
  private pm = new THREE.Matrix4();
  private sph = new THREE.Sphere();
  private base = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private loc = new THREE.Matrix4();
  private col = new THREE.Color();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(private scene: THREE.Scene) {
    for (const t of [0, 1] as Team[]) {
      this.bodies.push({
        villager: new Pool(scene, bodyGeo(t, 'villager'), 400),
        pike: new Pool(scene, bodyGeo(t, 'pike')),
        musket: new Pool(scene, bodyGeo(t, 'musket')),
        cavalry: new Pool(scene, bodyGeo(t, 'cavalry'), 300),
        crew: new Pool(scene, bodyGeo(t, 'crew'), 120),
      });
      this.legs.push(new Pool(scene, legGeo(t, false), CAP * 2));
      this.vlegs.push(new Pool(scene, legGeo(t, true), 800));
      this.horses.push(new Pool(scene, horseGeo(t), 300));
      this.carriages.push(new Pool(scene, carriageGeo(t), 60));
      this.barrels.push(new Pool(scene, barrelGeo(t), 60));
    }
    this.pike = new Pool(scene, pikeGeo());
    this.musket = new Pool(scene, musketGeo());
    this.saber = new Pool(scene, saberGeo(), 300);
    this.axe = new Pool(scene, axeGeo(), 400);
    this.carry = new Pool(scene, carryGeo(), 400);
    this.hleg = new Pool(scene, horseLegGeo(), 1200);
    this.pole = new Pool(scene, bannerPoleGeo(), 120);
  }

  private all(): Pool[] {
    const a: Pool[] = [this.pike, this.musket, this.saber, this.axe, this.carry, this.hleg, this.pole];
    for (const t of [0, 1]) a.push(...Object.values(this.bodies[t]), this.legs[t], this.vlegs[t], this.horses[t], this.carriages[t], this.barrels[t]);
    return a;
  }

  /** base * local(x,y,z, rx,ry,rz) */
  private part(pool: Pool, x: number, y: number, z: number, rx: number, ry: number, rz: number, c: THREE.Color) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.loc.compose(this.v.set(x, y, z), this.q, this.one);
    this.tmp.multiplyMatrices(this.base, this.loc);
    pool.push(this.tmp, c);
  }
  private partM(pool: Pool, parent: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, c: THREE.Color) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.loc.compose(this.v.set(x, y, z), this.q, this.one);
    this.tmp.multiplyMatrices(parent, this.loc);
    pool.push(this.tmp, c);
  }

  update(units: Unit[], squads: Squad[], camera: THREE.Camera, time: number) {
    const pools = this.all();
    for (const p of pools) p.begin();
    this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pm);
    const rider = new THREE.Matrix4();
    const carryCols: Record<string, THREE.Color> = { wood: new THREE.Color(0x8a6238), food: new THREE.Color(0xe8cf7a), gold: new THREE.Color(0xf6cb3a), iron: new THREE.Color(0x6a6e74) };

    for (const u of units) {
      if (u.removed) continue;
      this.sph.center.set(u.x, u.y + 1, u.z);
      this.sph.radius = u.kind === 'cannon' ? 4 : u.kind === 'pike' ? 5 : 2.5;
      if (!this.frustum.intersectsSphere(this.sph)) continue;
      // цвет: вспышка при попадании, затемнение павших
      const f = u.hitFlash;
      const sh = u.dead ? 0.7 : u.shade;
      this.col.setRGB(sh + f * 2.2, sh + f * 1.2, sh + f * 1.0);
      const c = this.col;
      const t = u.team;
      // базовая матрица
      this.e.set(u.dead ? u.tilt : 0, u.rot, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      const walk = u.moving && !u.dead;
      const bob = walk && u.kind !== 'cavalry' && u.kind !== 'cannon' ? Math.abs(Math.sin(u.phase)) * 0.07 : 0;
      this.base.compose(this.v.set(u.x, u.y + bob + (u.dead && !u.fly ? 0.15 : 0), u.z), this.q, this.one);
      this.e.order = 'XYZ';
      const sw = walk ? Math.sin(u.phase) * 0.65 : 0;

      if (u.kind === 'cavalry') {
        const g = walk ? u.phase * 2.2 : 0;
        const amp = walk ? 0.7 : 0;
        this.part(this.horses[t], 0, 0, 0, walk ? Math.sin(g) * 0.04 : 0, 0, 0, c);
        this.part(this.hleg, -0.22, 1.0, 0.8, Math.sin(g) * amp, 0, 0, c);
        this.part(this.hleg, 0.22, 1.0, 0.8, Math.sin(g + 0.6) * amp, 0, 0, c);
        this.part(this.hleg, -0.22, 1.0, -0.8, Math.sin(g + Math.PI) * amp, 0, 0, c);
        this.part(this.hleg, 0.22, 1.0, -0.8, Math.sin(g + Math.PI + 0.6) * amp, 0, 0, c);
        const rb = walk ? Math.abs(Math.sin(g)) * 0.12 : 0;
        this.e.set(0, 0, 0); this.q.setFromEuler(this.e);
        this.loc.compose(this.v.set(0, 1.12 + rb, -0.1), this.q, this.one);
        rider.multiplyMatrices(this.base, this.loc);
        this.bodies[t].cavalry.push(rider, c);
        const sa = u.atk > 0 ? -2.2 + (1 - u.atk) * 2.8 : walk && u.chargeT > 0.6 ? -1.9 : -0.35;
        this.partM(this.saber, rider, 0.4, 1.3, 0.2, sa, 0, -0.15, c);
      } else if (u.kind === 'cannon') {
        this.part(this.carriages[t], 0, 0, 0, 0, 0, 0, c);
        const rec = u.fire * u.fire * 0.6;
        this.part(this.barrels[t], 0, 1.05, 0.15 - rec, -u.barrelElev, 0, 0, c);
        // расчёт
        for (const s of [-1, 1]) {
          const cx = s * 1.25, cz = -1.6 + (u.fire > 0.5 ? 0.2 : 0);
          this.part(this.bodies[t].crew, cx, 0, cz, 0, s * -0.25, 0, c);
          this.part(this.legs[t], cx - 0.13, 0.86, cz, sw, 0, 0, c);
          this.part(this.legs[t], cx + 0.13, 0.86, cz, -sw, 0, 0, c);
        }
      } else {
        const vill = u.kind === 'villager';
        const lp = vill ? this.vlegs[t] : this.legs[t];
        const body = this.bodies[t][u.kind as BodyKey];
        const working = vill && !u.moving && (u.order === 'build' || (u.order === 'gather' && !u.returning)) && !u.path.length;
        // наклон корпуса при работе в поле
        if (working && u.nodeKind === 'field' && u.order === 'gather') {
          this.part(body, 0, -0.1, 0.05, 0.35 + Math.sin(time * 5 + u.id) * 0.08, 0, 0, c);
        } else this.part(body, 0, 0, 0, 0, 0, 0, c);
        this.part(lp, -0.13, 0.86, 0, sw, 0, 0, c);
        this.part(lp, 0.13, 0.86, 0, -sw, 0, 0, c);
        if (u.kind === 'pike') {
          const fighting = !!u.target && !u.dead;
          if (fighting) {
            const th = u.atk > 0 ? Math.sin(u.atk * Math.PI) * 0.7 : 0;
            this.part(this.pike, 0.22, 1.25, -0.4 + th, Math.PI / 2 - 0.06, 0, 0, c);
          } else this.part(this.pike, 0.36, 0.95, 0.2, 0.04 + (walk ? Math.sin(u.phase) * 0.04 : 0), 0, -0.04, c);
        } else if (u.kind === 'musket') {
          if (u.dead) this.part(this.musket, 0.4, 0.5, 0.3, 1.2, 0, 0.3, c);
          else if (u.inRange && u.reload <= 0) {
            this.part(this.musket, 0.12, 1.5, 0.22 - u.fire * 0.15, Math.PI / 2 - 0.03, 0, 0, c);
          } else if (u.reload > 0 && !u.moving) {
            // перезарядка: мушкет стоймя, шомпол
            this.part(this.musket, 0.18, 0.72 + Math.sin(time * 9 + u.id) * 0.04, 0.38, 0.12, 0, 0, c);
          } else if (u.atk > 0) {
            this.part(this.musket, 0.15, 1.2, 0.3 + Math.sin(u.atk * Math.PI) * 0.4, Math.PI / 2, 0, 0, c);
          } else this.part(this.musket, 0.3, 1.25, -0.08, -0.35, 0, -0.12, c);
        } else if (vill) {
          let a = 0.35;
          if (working) a = u.nodeKind === 'field' ? 1.4 + Math.sin(time * 5 + u.id) * 0.5 : 0.3 + Math.max(0, Math.sin(time * 7 + u.id)) * 1.5;
          else if (u.atk > 0) a = 0.3 + Math.sin(u.atk * Math.PI) * 1.4;
          this.part(this.axe, 0.34, 1.0, 0.18, a, 0, 0, c);
          if (u.carry > 0 && u.res) this.part(this.carry, 0, 1.35, -0.34, 0, 0, 0, carryCols[u.res]);
        }
      }
    }

    // знамёна отрядов
    let bi = [0, 0];
    for (const s of squads) {
      const L = s.leader;
      if (!L || L.dead || s.alive() < 4) continue;
      const t = L.team;
      const sx = this.sph.center.set(L.x, L.y + 3, L.z);
      this.sph.radius = 5;
      if (!this.frustum.intersectsSphere(this.sph)) continue;
      let m = this.banners[t][bi[t]];
      if (!m) {
        m = new THREE.Mesh(FLAG_GEO, flagMat(t as Team));
        m.castShadow = true;
        this.scene.add(m);
        this.banners[t].push(m);
      }
      bi[t]++;
      m.visible = true;
      const hy = L.kind === 'cavalry' ? 1.2 : 0;
      const px = L.x - Math.sin(L.rot) * 0.35 - Math.cos(L.rot) * 0.3;
      const pz = L.z - Math.cos(L.rot) * 0.35 + Math.sin(L.rot) * 0.3;
      m.position.set(px, L.y + 4.55 + hy, pz);
      m.rotation.set(0, L.rot + Math.PI / 2 + Math.sin(time * 0.7 + s.id) * 0.2, 0);
      this.e.set(0, L.rot, 0);
      this.q.setFromEuler(this.e);
      this.base.compose(this.v.set(px, L.y + hy, pz), this.q, this.one);
      this.col.setRGB(1, 1, 1);
      this.pole.push(this.base, this.col);
      void sx;
    }
    for (const t of [0, 1]) for (let i = bi[t]; i < this.banners[t].length; i++) this.banners[t][i].visible = false;
    for (const p of pools) p.end();
  }
}
