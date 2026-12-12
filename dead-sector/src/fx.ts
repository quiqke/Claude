import * as THREE from 'three';

const PV = `attribute float aSize; attribute float aAlpha; attribute vec3 aCol; varying float vA; varying vec3 vC; uniform float uScale;
void main(){ vA=aAlpha; vC=aCol; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*uScale/max(0.1,-mv.z); }`;
const PF = `varying float vA; varying vec3 vC;
void main(){ vec2 p=gl_PointCoord-0.5; float d=dot(p,p)*4.0; if(d>1.0) discard; float a=pow(1.0-d,1.6)*vA; gl_FragColor=vec4(vC*(1.0), a); }`;

class Pts {
  n = 0; mesh: THREE.Points;
  px: Float32Array; py: Float32Array; pz: Float32Array; vx: Float32Array; vy: Float32Array; vz: Float32Array;
  life: Float32Array; max: Float32Array; s0: Float32Array; s1: Float32Array; a0: Float32Array; col: Float32Array; grav: Float32Array; drag: Float32Array;
  pos: THREE.BufferAttribute; size: THREE.BufferAttribute; alpha: THREE.BufferAttribute; cattr: THREE.BufferAttribute;
  mat: THREE.ShaderMaterial;
  constructor(scene: THREE.Scene, public cap: number, additive: boolean) {
    const F = (k = 1) => new Float32Array(cap * k);
    this.px = F(); this.py = F(); this.pz = F(); this.vx = F(); this.vy = F(); this.vz = F(); this.life = F(); this.max = F(); this.s0 = F(); this.s1 = F(); this.a0 = F(); this.col = F(3); this.grav = F(); this.drag = F();
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(F(3), 3); this.size = new THREE.BufferAttribute(F(), 1); this.alpha = new THREE.BufferAttribute(F(), 1); this.cattr = new THREE.BufferAttribute(F(3), 3);
    for (const a of [this.pos, this.size, this.alpha, this.cattr]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aSize', this.size); g.setAttribute('aAlpha', this.alpha); g.setAttribute('aCol', this.cattr);
    this.mat = new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: 600 } } });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; scene.add(this.mesh);
  }
  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, a: number, r: number, g: number, b: number, grav = 0, drag = 1) {
    if (this.n >= this.cap) return; const i = this.n++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.life[i] = 0; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt: number) {
    let i = 0;
    const P = this.pos.array as Float32Array, S = this.size.array as Float32Array, A = this.alpha.array as Float32Array, C = this.cattr.array as Float32Array;
    while (i < this.n) {
      this.life[i] += dt; const t = this.life[i] / this.max[i];
      if (t >= 1) { const j = --this.n; if (i !== j) { for (const a of [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.life, this.max, this.s0, this.s1, this.a0, this.grav, this.drag]) a[i] = a[j]; for (let k = 0; k < 3; k++) this.col[i * 3 + k] = this.col[j * 3 + k]; } continue; }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vx[i] *= d; this.vz[i] *= d; this.vy[i] = this.vy[i] * d - this.grav[i] * dt;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (this.py[i] < 0.03 && this.grav[i] > 0) { this.py[i] = 0.03; this.vy[i] *= -0.3; this.vx[i] *= 0.6; this.vz[i] *= 0.6; }
      P[i * 3] = this.px[i]; P[i * 3 + 1] = this.py[i]; P[i * 3 + 2] = this.pz[i];
      S[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; A[i] = this.a0[i] * Math.min(1, t * 10) * (1 - t) * (1 - t * 0.2);
      C[i * 3] = this.col[i * 3]; C[i * 3 + 1] = this.col[i * 3 + 1]; C[i * 3 + 2] = this.col[i * 3 + 2];
      i++;
    }
    this.mesh.geometry.setDrawRange(0, this.n);
    for (const a of [this.pos, this.size, this.alpha, this.cattr]) a.needsUpdate = true;
  }
}

interface Tracer { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number; T: number; cb?: () => void; len: number }
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; wx: number; wy: number; s: number; life: number; c: THREE.Color }
interface Ring { m: THREE.Mesh; t: number; T: number; R: number; on: boolean }
interface FLight { l: THREE.PointLight; t: number; T: number; i0: number }

export class FX {
  smoke: Pts; spark: Pts;
  tracers: Tracer[] = []; tracerMesh: THREE.InstancedMesh;
  chunks: Chunk[] = []; chunkMesh: THREE.InstancedMesh;
  rings: Ring[] = []; lights: FLight[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler();
  constructor(scene: THREE.Scene) {
    this.smoke = new Pts(scene, 1400, false); this.spark = new Pts(scene, 900, true);
    this.tracerMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 5, 2.2) }), 64);
    this.tracerMesh.count = 0; this.tracerMesh.frustumCulled = false; scene.add(this.tracerMesh);
    this.chunkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 }), 400);
    this.chunkMesh.count = 0; this.chunkMesh.castShadow = true; this.chunkMesh.frustumCulled = false; this.chunkMesh.setColorAt(0, new THREE.Color()); scene.add(this.chunkMesh);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 7; scene.add(m); this.rings.push({ m, t: 1, T: 1, R: 1, on: false });
    }
    for (let i = 0; i < 2; i++) { const l = new THREE.PointLight(0xffb060, 0, 18, 1.8); scene.add(l); this.lights.push({ l, t: 1, T: 1, i0: 0 }); }
  }
  setScale(px: number) { this.smoke.mat.uniforms.uScale.value = px; this.spark.mat.uniforms.uScale.value = px; }
  light(x: number, y: number, z: number, intensity: number, dur: number, color = 0xffb060) {
    let f = this.lights[0]; for (const o of this.lights) if (o.t / o.T > f.t / f.T) f = o;
    f.l.position.set(x, y, z); f.l.color.setHex(color); f.t = 0; f.T = dur; f.i0 = intensity; f.l.intensity = intensity;
  }
  ring(x: number, z: number, R: number, dur: number, c = 3) {
    const r = this.rings.find((o) => !o.on) ?? this.rings[0];
    r.on = true; r.t = 0; r.T = dur; r.R = R; r.m.visible = true; r.m.position.set(x, 0.08, z); (r.m.material as THREE.MeshBasicMaterial).color.setRGB(c, c * 0.9, c * 0.7);
  }
  sparks(x: number, y: number, z: number, n: number, speed = 5, r = 1, g = 0.75, b = 0.3) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = Math.random() * 2 - 0.3, sp = speed * (0.3 + Math.random()); this.spark.spawn(x, y, z, Math.cos(a) * sp, u * speed * 0.6 + 1, Math.sin(a) * sp, 0.22 + Math.random() * 0.35, 0.045, 0.012, 1, r * 3, g * 3, b * 3, 12, 0.5); }
  }
  puff(x: number, y: number, z: number, n: number, size = 1.2, a = 0.35, shade = 0.55, spread = 1.2, life = 1.6) {
    for (let i = 0; i < n; i++) { const ang = Math.random() * 6.28, sp = Math.random() * spread; this.smoke.spawn(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, Math.cos(ang) * sp, 0.3 + Math.random() * 0.8, Math.sin(ang) * sp, life * (0.7 + Math.random() * 0.6), size * 0.4, size * (1 + Math.random()), a, shade, shade, shade * 1.03, 0, 1.2); }
  }
  fire(x: number, y: number, z: number, n: number, size = 1.4) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = Math.random() * 3; this.spark.spawn(x, y, z, Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp, 0.35 + Math.random() * 0.4, size * 0.5, size * 1.4, 0.9, 3, 1.2 + Math.random(), 0.25, -2, 1.5); }
  }
  chunk(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, color: number) {
    if (this.chunks.length >= 380) this.chunks.shift();
    this.chunks.push({ x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 18, wy: (Math.random() - 0.5) * 18, s, life: 3.5 + Math.random() * 2, c: new THREE.Color(color) });
  }
  tracer(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, cb?: () => void) {
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    if (this.tracers.length >= 60) { this.tracers.shift()?.cb?.(); }
    this.tracers.push({ x0, y0, z0, x1, y1, z1, t: 0, T: Math.max(0.02, d / 110), cb, len: Math.min(2.4, d * 0.6) });
  }
  update(dt: number) {
    this.smoke.update(dt); this.spark.update(dt);
    for (const f of this.lights) { f.t += dt; f.l.intensity = f.t < f.T ? f.i0 * (1 - f.t / f.T) : 0; }
    for (const r of this.rings) if (r.on) {
      r.t += dt; const t = r.t / r.T;
      if (t >= 1) { r.on = false; r.m.visible = false; continue; }
      const e = 1 - Math.pow(1 - t, 3); r.m.scale.set(r.R * e + 0.1, 1, r.R * e + 0.1); (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }
    let k = 0;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.t += dt;
      if (t.t >= t.T) { this.tracers.splice(i, 1); t.cb?.(); }
    }
    // rebuild tracer instances (look along direction of travel)
    for (const t of this.tracers) {
      const p = Math.min(1, t.t / t.T);
      const dx = t.x1 - t.x0, dy = t.y1 - t.y0, dz = t.z1 - t.z0, l = Math.hypot(dx, dy, dz) || 1;
      const hx = t.x0 + dx * p, hy = t.y0 + dy * p, hz = t.z0 + dz * p;
      this.v.set(hx, hy, hz); const tgt = new THREE.Vector3(hx - dx / l, hy - dy / l, hz - dz / l);
      this.m.lookAt(this.v, tgt, new THREE.Vector3(0, 1, 0)); this.m.setPosition(this.v);
      this.m.scale(this.s.set(1, 1, Math.min(t.len, p * l + 0.2)));
      this.tracerMesh.setMatrixAt(k++, this.m);
    }
    this.tracerMesh.count = k; this.tracerMesh.instanceMatrix.needsUpdate = true;
    k = 0;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i]; c.life -= dt;
      if (c.life <= 0) { this.chunks.splice(i, 1); continue; }
      c.vy -= 16 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.wx * dt; c.ry += c.wy * dt;
      if (c.y < c.s * 0.5) { c.y = c.s * 0.5; c.vy *= -0.3; c.vx *= 0.6; c.vz *= 0.6; c.wx *= 0.5; c.wy *= 0.5; }
    }
    for (const c of this.chunks) {
      const s = c.s * Math.min(1, c.life * 1.5);
      this.q.setFromEuler(this.e.set(c.rx, c.ry, 0)); this.m.compose(this.v.set(c.x, c.y, c.z), this.q, this.s.set(s, s * 0.6, s * 1.4));
      this.chunkMesh.setMatrixAt(k, this.m); this.chunkMesh.setColorAt(k, c.c); k++;
    }
    this.chunkMesh.count = k; this.chunkMesh.instanceMatrix.needsUpdate = true; if (this.chunkMesh.instanceColor) this.chunkMesh.instanceColor.needsUpdate = true;
  }
}
