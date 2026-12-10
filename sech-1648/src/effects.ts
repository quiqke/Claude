import * as THREE from 'three';
import { groundY, terrainY } from './map';

function puffTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const cx = 64 + (r() - 0.5) * 40, cy = 64 + (r() - 0.5) * 40, rad = 22 + r() * 22;
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  }
  // мягкий край
  const id = x.getImageData(0, 0, 128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const d = Math.hypot(i - 64, j - 64) / 64;
    const k = (j * 128 + i) * 4 + 3;
    id.data[k] = Math.min(255, id.data[k] * 1.25) * Math.max(0, 1 - d * d);
  }
  x.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  return t;
}
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,240,200,0.8)');
  g.addColorStop(1, 'rgba(255,200,120,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const VERT = `
attribute vec3 iPos; attribute float iSize; attribute float iRot; attribute vec4 iCol;
varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_vertex>
void main(){
  vUv = uv; vCol = iCol;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float c = cos(iRot), s = sin(iRot);
  vec2 p = vec2(c*position.x - s*position.y, s*position.x + c*position.y) * iSize;
  vec3 wp = iPos + right * p.x + up * p.y;
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG_SMOKE = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
#include <fog_pars_fragment>
void main(){
  vec4 t = texture2D(map, vUv);
  float lit = mix(0.72, 1.12, smoothstep(0.1, 0.9, vUv.y + (vUv.x - 0.5) * 0.35));
  vec3 col = vCol.rgb * lit * vec3(1.0, 0.96, 0.9);
  gl_FragColor = vec4(col, t.a * vCol.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const FRAG_GLOW = `
uniform sampler2D map; varying vec2 vUv; varying vec4 vCol;
void main(){
  vec4 t = texture2D(map, vUv);
  gl_FragColor = vec4(vCol.rgb * t.a * vCol.a, 1.0);
  #include <colorspace_fragment>
}`;

const enum PK { Smoke = 0, Dirt = 1, Glow = 2, Spark = 3 }

class Particles {
  n = 0;
  max: number;
  px: Float32Array; py: Float32Array; pz: Float32Array;
  vx: Float32Array; vy: Float32Array; vz: Float32Array;
  life: Float32Array; maxLife: Float32Array; s0: Float32Array; s1: Float32Array; a0: Float32Array;
  rot: Float32Array; vrot: Float32Array; cr: Float32Array; cg: Float32Array; cb: Float32Array;
  drag: Float32Array; buoy: Float32Array; windK: Float32Array; kind: Uint8Array;
  aPos: THREE.InstancedBufferAttribute; aSize: THREE.InstancedBufferAttribute; aRot: THREE.InstancedBufferAttribute; aCol: THREE.InstancedBufferAttribute;
  geo: THREE.InstancedBufferGeometry;
  mesh: THREE.Mesh;

  constructor(scene: THREE.Scene, max: number, additive: boolean) {
    this.max = max;
    const F = () => new Float32Array(max);
    this.px = F(); this.py = F(); this.pz = F(); this.vx = F(); this.vy = F(); this.vz = F();
    this.life = F(); this.maxLife = F(); this.s0 = F(); this.s1 = F(); this.a0 = F();
    this.rot = F(); this.vrot = F(); this.cr = F(); this.cg = F(); this.cb = F();
    this.drag = F(); this.buoy = F(); this.windK = F(); this.kind = new Uint8Array(max);
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('uv', base.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.aRot = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    for (const a of [this.aPos, this.aSize, this.aRot, this.aCol]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.aPos);
    geo.setAttribute('iSize', this.aSize);
    geo.setAttribute('iRot', this.aRot);
    geo.setAttribute('iCol', this.aCol);
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: VERT,
      fragmentShader: additive ? FRAG_GLOW : FRAG_SMOKE,
      transparent: true, depthWrite: false, fog: !additive,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    mat.uniforms.map.value = additive ? glowTexture() : puffTexture();
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 6 : 5;
    scene.add(this.mesh);
  }

  spawn(kind: PK, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, a0: number, r: number, g: number, b: number, drag = 1.5, buoy = 0, windK = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.kind[i] = kind;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = 0; this.maxLife[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0;
    this.rot[i] = Math.random() * 6.28; this.vrot[i] = (Math.random() - 0.5) * 0.6;
    this.cr[i] = r; this.cg[i] = g; this.cb[i] = b; this.drag[i] = drag; this.buoy[i] = buoy; this.windK[i] = windK;
  }

  update(dt: number, wx: number, wz: number) {
    let i = 0;
    const P = this.aPos.array as Float32Array, S = this.aSize.array as Float32Array, R = this.aRot.array as Float32Array, C = this.aCol.array as Float32Array;
    while (i < this.n) {
      this.life[i] += dt;
      const t = this.life[i] / this.maxLife[i];
      if (t >= 1) { this.kill(i); continue; }
      const k = this.kind[i];
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] = this.vx[i] * dr + wx * this.windK[i] * dt;
      this.vz[i] = this.vz[i] * dr + wz * this.windK[i] * dt;
      this.vy[i] = this.vy[i] * dr + this.buoy[i] * dt;
      if (k === PK.Dirt || k === PK.Spark) this.vy[i] -= 18 * dt;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (k === PK.Dirt && this.vy[i] < 0 && this.py[i] < terrainY(this.px[i], this.pz[i])) { this.vx[i] *= 0.3; this.vz[i] *= 0.3; this.vy[i] = 0; this.py[i] = terrainY(this.px[i], this.pz[i]) + 0.05; }
      this.rot[i] += this.vrot[i] * dt;
      const e = 1 - (1 - t) * (1 - t) * (1 - t);
      const size = this.s0[i] + (this.s1[i] - this.s0[i]) * e;
      const fade = Math.min(1, t * 12) * (1 - t) * (1 - t * 0.3);
      P[i * 3] = this.px[i]; P[i * 3 + 1] = this.py[i]; P[i * 3 + 2] = this.pz[i];
      S[i] = size; R[i] = this.rot[i];
      C[i * 4] = this.cr[i]; C[i * 4 + 1] = this.cg[i]; C[i * 4 + 2] = this.cb[i]; C[i * 4 + 3] = this.a0[i] * fade;
      i++;
    }
    this.geo.instanceCount = this.n;
    this.aPos.needsUpdate = true; this.aSize.needsUpdate = true; this.aRot.needsUpdate = true; this.aCol.needsUpdate = true;
    this.aPos.clearUpdateRanges(); this.aPos.addUpdateRange(0, this.n * 3);
    this.aSize.clearUpdateRanges(); this.aSize.addUpdateRange(0, this.n);
    this.aRot.clearUpdateRanges(); this.aRot.addUpdateRange(0, this.n);
    this.aCol.clearUpdateRanges(); this.aCol.addUpdateRange(0, this.n * 4);
  }

  private kill(i: number) {
    const j = --this.n;
    if (i === j) return;
    this.kind[i] = this.kind[j];
    for (const a of [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.life, this.maxLife, this.s0, this.s1, this.a0, this.rot, this.vrot, this.cr, this.cg, this.cb, this.drag, this.buoy, this.windK]) a[i] = a[j];
  }
}

interface Ball { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; T: number; h: number; onHit: () => void }
interface Debris { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; vr: number; life: number; s: number; c: THREE.Color }
interface Crater { x: number; z: number; t: number; s: number }
interface Flash { light: THREE.PointLight; t: number; i0: number }

export class Effects {
  smoke: Particles;
  glow: Particles;
  balls: Ball[] = [];
  ballMesh: THREE.InstancedMesh;
  debris: Debris[] = [];
  debrisMesh: THREE.InstancedMesh;
  craters: Crater[] = [];
  craterMesh: THREE.InstancedMesh;
  flashes: Flash[] = [];
  wind = new THREE.Vector2(0.9, -0.35);
  time = 0;
  /** недавние вспышки боя — для мини-карты */
  battlePings: { x: number; z: number; t: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.smoke = new Particles(scene, 7000, false);
    this.glow = new Particles(scene, 2500, true);
    this.ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.4, metalness: 0.7 }), 64);
    this.ballMesh.count = 0;
    this.ballMesh.castShadow = true;
    this.ballMesh.frustumCulled = false;
    scene.add(this.ballMesh);
    this.debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 600);
    this.debrisMesh.count = 0;
    this.debrisMesh.castShadow = true;
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.setColorAt(0, new THREE.Color());
    scene.add(this.debrisMesh);
    const ct = document.createElement('canvas');
    ct.width = ct.height = 64;
    const cx = ct.getContext('2d')!;
    const g = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(30,22,14,0.85)'); g.addColorStop(0.5, 'rgba(50,38,24,0.55)'); g.addColorStop(1, 'rgba(60,45,30,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, 64, 64);
    this.craterMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ct), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), 80);
    this.craterMesh.count = 0;
    this.craterMesh.frustumCulled = false;
    this.craterMesh.renderOrder = 1;
    scene.add(this.craterMesh);
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 26, 1.6);
      scene.add(l);
      this.flashes.push({ light: l, t: 1, i0: 0 });
    }
  }

  private flash(x: number, y: number, z: number, intensity: number) {
    let f = this.flashes[0];
    for (const ff of this.flashes) if (ff.t > f.t) f = ff;
    f.light.position.set(x, y, z);
    f.t = 0; f.i0 = intensity;
    f.light.intensity = intensity;
  }

  /** Выстрел мушкета: вспышка + густой белый пороховой дым. */
  musket(x: number, y: number, z: number, dx: number, dz: number, light = false) {
    this.glow.spawn(PK.Glow, x + dx * 0.3, y, z + dz * 0.3, dx * 2, 0.2, dz * 2, 0.09, 0.9, 1.8, 1.0, 1.0, 0.85, 0.45, 0, 0, 0);
    this.glow.spawn(PK.Glow, x + dx * 0.7, y, z + dz * 0.7, dx * 4, 0, dz * 4, 0.06, 0.5, 1.1, 1.0, 1.0, 0.95, 0.7, 0, 0, 0);
    for (let i = 0; i < 8; i++) {
      const sp = 1.2 + Math.random() * 5;
      const g = 0.88 + Math.random() * 0.1;
      this.smoke.spawn(PK.Smoke, x + dx * 0.5, y + (Math.random() - 0.3) * 0.4, z + dz * 0.5,
        dx * sp + (Math.random() - 0.5) * 1.4, 0.2 + Math.random() * 0.7, dz * sp + (Math.random() - 0.5) * 1.4,
        7 + Math.random() * 5, 0.9 + Math.random() * 0.5, 4.0 + Math.random() * 3.2, 0.66, g, g, g * 0.98, 1.1, 0.1, 0.7);
    }
    if (light) this.flash(x, y + 0.5, z, 30);
    this.ping(x, z);
  }

  /** Попадание пули/промах — пыльный фонтанчик. */
  puff(x: number, y: number, z: number) {
    for (let i = 0; i < 3; i++) this.smoke.spawn(PK.Smoke, x, y + 0.2, z, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0.9 + Math.random() * 0.5, 0.3, 1.1, 0.5, 0.72, 0.62, 0.48, 2.0, 0, 0.3);
  }

  cannonFire(x: number, y: number, z: number, dx: number, dz: number) {
    this.flash(x, y + 1, z, 140);
    for (let i = 0; i < 4; i++) this.glow.spawn(PK.Glow, x + dx * (1 + i * 0.6), y, z + dz * (1 + i * 0.6), dx * 6, 0.5, dz * 6, 0.14, 1.6, 3.2, 1.0, 1.0, 0.75, 0.35, 2, 0, 0);
    for (let i = 0; i < 22; i++) {
      const sp = 2 + Math.random() * 9;
      const g = 0.84 + Math.random() * 0.12;
      this.smoke.spawn(PK.Smoke, x + dx * 1.5, y + Math.random() * 0.6, z + dz * 1.5,
        dx * sp + (Math.random() - 0.5) * 4, 0.5 + Math.random() * 1.8, dz * sp + (Math.random() - 0.5) * 4,
        8 + Math.random() * 6, 1.4 + Math.random(), 6 + Math.random() * 4, 0.7, g, g, g * 0.97, 1.0, 0.18, 0.8);
    }
    this.ping(x, z);
  }

  /** Фонтан земли от ядра. */
  impact(x: number, z: number, onWater: boolean) {
    const y = terrainY(x, z);
    this.flash(x, y + 1, z, 50);
    this.glow.spawn(PK.Glow, x, y + 0.6, z, 0, 2, 0, 0.18, 1.5, 4, 1.0, 1.0, 0.7, 0.3, 0, 0, 0);
    const cr = onWater ? 0.85 : 0.46, cg = onWater ? 0.9 : 0.38, cb = onWater ? 0.92 : 0.28;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28, sp = 2 + Math.random() * 6;
      this.smoke.spawn(PK.Dirt, x, y + 0.3, z, Math.cos(a) * sp * 0.5, 7 + Math.random() * 9, Math.sin(a) * sp * 0.5, 1.3 + Math.random() * 0.8, 0.5, 1.6, 0.95, cr, cg, cb, 0.4, 0, 0.2);
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28, sp = 1 + Math.random() * 4;
      this.smoke.spawn(PK.Smoke, x, y + 0.5, z, Math.cos(a) * sp, 1 + Math.random() * 2.5, Math.sin(a) * sp, 4 + Math.random() * 4, 1.2, 4.5, 0.55, cr * 1.4, cg * 1.4, cb * 1.4, 1.2, 0.1, 0.6);
    }
    if (!onWater) {
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * 6.28, sp = 3 + Math.random() * 6;
        this.addDebris(x, y + 0.3, z, Math.cos(a) * sp, 6 + Math.random() * 8, Math.sin(a) * sp, 0.3 + Math.random() * 0.5, 0x5a4630);
      }
      if (this.craters.length > 70) this.craters.shift();
      this.craters.push({ x, z, t: 0, s: 3 + Math.random() * 1.5 });
    }
    this.ping(x, z);
  }

  addDebris(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, color: number) {
    if (this.debris.length >= 600) return;
    this.debris.push({ x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, vr: (Math.random() - 0.5) * 14, life: 4 + Math.random() * 2, s, c: new THREE.Color(color) });
  }

  /** Разрушение здания. */
  collapse(x: number, z: number, r: number, h: number) {
    const y = terrainY(x, z);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.28, d = Math.random() * r;
      this.smoke.spawn(PK.Smoke, x + Math.cos(a) * d, y + Math.random() * h * 0.6, z + Math.sin(a) * d, Math.cos(a) * 2, 1 + Math.random() * 2, Math.sin(a) * 2, 6 + Math.random() * 5, 2, 7, 0.7, 0.55, 0.5, 0.45, 0.8, 0.25, 0.7);
    }
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * 6.28;
      this.addDebris(x + Math.cos(a) * r * 0.5, y + h * 0.5, z + Math.sin(a) * r * 0.5, Math.cos(a) * (3 + Math.random() * 5), 4 + Math.random() * 7, Math.sin(a) * (3 + Math.random() * 5), 0.4 + Math.random() * 0.7, Math.random() < 0.5 ? 0x6e4e30 : 0xcfc6b4);
    }
    this.flash(x, y + 3, z, 80);
  }

  fire(x: number, y: number, z: number, r: number, intensity: number) {
    const a = Math.random() * 6.28, d = Math.random() * r;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (Math.random() < intensity) this.glow.spawn(PK.Glow, px, y, pz, 0, 2 + Math.random() * 2, 0, 0.5 + Math.random() * 0.4, 1.3, 0.4, 0.9, 1.0, 0.45 + Math.random() * 0.2, 0.12, 0.5, 1.5, 0.3);
    if (Math.random() < 0.5) this.smoke.spawn(PK.Smoke, px, y + 1, pz, 0, 2.5, 0, 5 + Math.random() * 3, 1, 5, 0.5, 0.24, 0.22, 0.2, 0.6, 0.4, 1.2);
  }

  chimney(x: number, y: number, z: number) {
    this.smoke.spawn(PK.Smoke, x, y, z, 0, 1.4, 0, 6, 0.6, 3.2, 0.35, 0.7, 0.68, 0.66, 0.3, 0.15, 1.0);
  }

  dust(x: number, z: number) {
    const y = terrainY(x, z);
    this.smoke.spawn(PK.Smoke, x, y + 0.3, z, (Math.random() - 0.5), 0.6, (Math.random() - 0.5), 1.8, 0.6, 2.4, 0.32, 0.78, 0.68, 0.52, 1.5, 0.05, 0.6);
  }

  spark(x: number, y: number, z: number) {
    for (let i = 0; i < 4; i++) this.glow.spawn(PK.Spark, x, y, z, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.25, 0.18, 0.08, 1, 1, 0.85, 0.5, 0.5, 0, 0);
  }

  splash(x: number, z: number) {
    for (let i = 0; i < 8; i++) this.smoke.spawn(PK.Dirt, x, 0.1, z, (Math.random() - 0.5) * 3, 3 + Math.random() * 3, (Math.random() - 0.5) * 3, 0.8, 0.3, 0.9, 0.8, 0.85, 0.92, 0.95, 0.4, 0, 0.1);
  }

  ballistic(x0: number, y0: number, z0: number, x1: number, z1: number, onHit: () => void) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const T = 0.5 + d / 34;
    this.balls.push({ x0, y0, z0, x1, y1: groundY(x1, z1), z1, t: 0, T, h: 2 + d * 0.16, onHit });
  }

  ping(x: number, z: number) {
    if (this.battlePings.length < 80) this.battlePings.push({ x, z, t: this.time });
  }

  update(dt: number) {
    this.time += dt;
    // ветер с медленными порывами
    const w = 0.8 + Math.sin(this.time * 0.13) * 0.35;
    this.wind.set(w, -0.35 + Math.sin(this.time * 0.07) * 0.2);
    this.smoke.update(dt, this.wind.x, this.wind.y);
    this.glow.update(dt, this.wind.x, this.wind.y);
    for (const f of this.flashes) {
      f.t += dt;
      f.light.intensity = f.t < 0.25 ? f.i0 * Math.max(0, 1 - f.t / 0.25) : 0;
    }
    // ядра
    let k = 0;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      b.t += dt;
      const t = Math.min(1, b.t / b.T);
      const x = b.x0 + (b.x1 - b.x0) * t, z = b.z0 + (b.z1 - b.z0) * t;
      const y = b.y0 + (b.y1 - b.y0) * t + b.h * 4 * t * (1 - t);
      if (Math.random() < 0.5) this.smoke.spawn(PK.Smoke, x, y, z, 0, 0.2, 0, 0.9, 0.25, 0.7, 0.3, 0.8, 0.8, 0.8, 1, 0, 0.3);
      if (t >= 1) { this.balls.splice(i, 1); b.onHit(); continue; }
      this.m.makeTranslation(x, y, z);
      this.ballMesh.setMatrixAt(k++, this.m);
    }
    this.ballMesh.count = k;
    this.ballMesh.instanceMatrix.needsUpdate = true;
    // обломки
    k = 0;
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (d.life <= 0) { this.debris.splice(i, 1); continue; }
      d.vy -= 22 * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.rx += d.vr * dt; d.ry += d.vr * 0.7 * dt;
      const gy = terrainY(d.x, d.z);
      if (d.y < gy + d.s * 0.3) { d.y = gy + d.s * 0.3; d.vy *= -0.25; d.vx *= 0.5; d.vz *= 0.5; d.vr *= 0.5; }
      const s = d.s * Math.min(1, d.life);
      this.q.setFromEuler(new THREE.Euler(d.rx, d.ry, 0));
      this.m.compose(this.v.set(d.x, d.y, d.z), this.q, this.s.set(s, s, s));
      this.debrisMesh.setMatrixAt(k, this.m);
      this.debrisMesh.setColorAt(k, d.c);
      k++;
    }
    this.debrisMesh.count = k;
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
    // воронки
    k = 0;
    for (let i = this.craters.length - 1; i >= 0; i--) {
      const c = this.craters[i];
      c.t += dt;
      if (c.t > 40) { this.craters.splice(i, 1); continue; }
      const s = c.s * (c.t > 30 ? 1 - (c.t - 30) / 10 : 1);
      this.m.compose(this.v.set(c.x, terrainY(c.x, c.z) + 0.08, c.z), this.q.identity(), this.s.set(s, 1, s));
      this.craterMesh.setMatrixAt(k++, this.m);
    }
    this.craterMesh.count = k;
    this.craterMesh.instanceMatrix.needsUpdate = true;
    while (this.battlePings.length && this.time - this.battlePings[0].t > 1.2) this.battlePings.shift();
  }
}
