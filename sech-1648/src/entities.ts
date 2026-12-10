import * as THREE from 'three';
import { UNITS, BUILDINGS, type UnitKind, type BuildingKind, type Team, type ResKind, type UnitStats, type BuildingStats } from './config';
import { buildingModel, scaffoldGeo } from './models';
import { STD, type Tree, type Mine, type Field } from './world';
import { terrainY } from './map';
import { flagTexture } from './unitmodels';
import { addSway } from './scene';

export type Formation = 'line' | 'square' | 'loose';
export type Order = 'idle' | 'move' | 'attack' | 'amove' | 'gather' | 'build';

let NEXT_ID = 1;

export class Squad {
  id = NEXT_ID++;
  members: Unit[] = [];
  formation: Formation = 'line';
  waitT = 0;
  fresh = false; // набирается у казармы
  constructor(public team: Team) {}
  get leader(): Unit | null {
    for (const m of this.members) if (!m.dead && UNITS[m.kind].military) return m;
    return null;
  }
  alive(): number { let n = 0; for (const m of this.members) if (!m.dead) n++; return n; }
}

export type Target = Unit | Building;

export class Unit {
  id = NEXT_ID++;
  st: UnitStats;
  x: number; z: number; y: number;
  rot = 0; faceRot: number | null = null;
  hp: number;
  order: Order = 'idle';
  path: { x: number; z: number }[] = [];
  pi = 0;
  speedCap = Infinity;
  slotX = 0; slotZ = 0; hasSlot = false;
  guardX = 0; guardZ = 0;
  target: Target | null = null;
  engaged = false; // автоцель (не по приказу)
  cd = 0; reload = 0; aimT = 0; volleyAt = -1; inRange = false;
  res: ResKind | null = null; carry = 0;
  node: Tree | Mine | Field | null = null; nodeKind: 'tree' | 'mine' | 'field' | null = null;
  spotX = 0; spotZ = 0; gatherT = 0; returning = false;
  buildB: Building | null = null;
  squad: Squad | null = null;
  // анимация/физика
  vx = 0; vz = 0; moving = false; phase = Math.random() * 6; atk = 0; fire = 0; hitFlash = 0;
  dead = false; deathT = 0; fly = false; fvx = 0; fvy = 0; fvz = 0; spin = 0; spinAxis = 0; tilt = 0;
  lastHit = -99; lastAttacker: Unit | null = null; retargetT = Math.random() * 0.4; chargeT = 0;
  stuckT = 0; lastX = 0; lastZ = 0; repathT = 0;
  removed = false;
  shade = 0.88 + Math.random() * 0.2;
  barrelElev = 0;

  constructor(public kind: UnitKind, public team: Team, x: number, z: number) {
    this.st = UNITS[kind];
    this.x = x; this.z = z; this.y = terrainY(x, z);
    this.hp = this.st.hp;
    this.guardX = x; this.guardZ = z;
  }
  get radius() { return this.st.radius; }
  get alive() { return !this.dead; }
}

export class Building {
  id = NEXT_ID++;
  st: BuildingStats;
  hp: number;
  progress: number;
  complete: boolean;
  queue: { kind: UnitKind; t: number }[] = [];
  rallyX: number; rallyZ: number;
  group = new THREE.Group();
  body: THREE.Mesh;
  scaffold: THREE.Mesh | null = null;
  blades: THREE.Mesh | null = null;
  flags: THREE.Mesh[] = [];
  height: number;
  chimney?: THREE.Vector3;
  glow?: THREE.Vector3;
  builders = 0;
  towerCd = 0;
  dead = false; deathT = 0;
  field: Field | null = null;
  squads: Partial<Record<UnitKind, Squad>> = {};
  y: number;
  lastHit = -99;
  produceAcc = 0;

  constructor(public kind: BuildingKind, public team: Team, public x: number, public z: number, built: boolean) {
    this.st = BUILDINGS[kind];
    this.progress = built ? 1 : 0;
    this.complete = built;
    this.hp = built ? this.st.hp : this.st.hp * 0.1;
    this.rallyX = x; this.rallyZ = z + this.st.radius + 7;
    const m = buildingModel(kind, team);
    // фундамент на минимальной высоте под зданием
    let y = Infinity;
    const r = this.st.radius * 0.8;
    for (const [dx, dz] of [[0, 0], [r, r], [-r, r], [r, -r], [-r, -r], [r, 0], [-r, 0], [0, r], [0, -r]]) y = Math.min(y, terrainY(x + dx, z + dz));
    this.y = y;
    this.group.position.set(x, y, z);
    this.body = new THREE.Mesh(m.geo, STD);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.body.userData.building = this;
    this.group.add(this.body);
    this.height = m.height;
    if (m.blades) {
      this.blades = new THREE.Mesh(m.blades, STD);
      this.blades.position.copy(m.bladesPos!);
      this.blades.castShadow = true;
      this.blades.userData.building = this;
      this.body.add(this.blades);
    }
    for (const fp of m.flags) {
      const f = new THREE.Mesh(FLAG_GEO, flagMat(team));
      f.position.copy(fp);
      f.castShadow = true;
      this.body.add(f);
      this.flags.push(f);
    }
    this.chimney = m.chimney;
    this.glow = m.glow;
    if (!built) {
      this.scaffold = new THREE.Mesh(scaffoldGeo(this.st.radius, Math.min(this.height, 9)), STD);
      this.scaffold.castShadow = true;
      this.group.add(this.scaffold);
    }
    this.applyProgress();
  }

  applyProgress() {
    const p = this.complete ? 1 : this.progress;
    this.body.scale.set(1, 0.04 + 0.96 * Math.pow(p, 0.8), 1);
    if (this.complete && this.scaffold) {
      this.group.remove(this.scaffold);
      this.scaffold = null;
    }
  }
}

const FLAG_GEO = (() => {
  const g = new THREE.PlaneGeometry(1.7, 1.05, 10, 4);
  g.translate(0.85, -0.5, 0);
  return g;
})();
const flagMats: THREE.MeshStandardMaterial[] = [];
export function flagMat(team: Team): THREE.MeshStandardMaterial {
  if (!flagMats[team]) {
    const m = new THREE.MeshStandardMaterial({ map: flagTexture(team), side: THREE.DoubleSide, roughness: 0.8 });
    // флаг колышется: амплитуда растёт от древка к краю
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTimeRef;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float fx = max(position.x, 0.0);
        vec3 wp0 = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
        transformed.z += sin(fx * 3.2 - uTime * 6.0 + wp0.x * 0.3) * 0.16 * fx;
        transformed.y += sin(fx * 2.1 - uTime * 4.0) * 0.04 * fx;`);
    };
    flagMats[team] = m;
  }
  return flagMats[team];
}
import { uTime as uTimeRef } from './scene';
export { FLAG_GEO };
void addSway;
