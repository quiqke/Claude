// fx.js — визуальные эффекты для длинных роликов: один проход постобработки + атмосфера (пыль, конусы света, дождь).
// Всё детерминировано: зависит только от t (и номера кадра), поэтому параллельный рендер даёт бесшовную склейку.
//
//   const post = createPost(THREE, renderer, W, H);
//   post.render(scene, camera, { t, grain, vignette, cctv, glitch, ca, sepia, bw, whip, noSignal, exposure });
//
// Параметры (все 0…1, кроме whip: −1…1 — направление и сила смаза при «быстром повороте»):
//   grain    — плёночное зерно (по умолчанию 0.035)        vignette — затемнение краёв (0.35)
//   cctv     — камера наблюдения: ч/б-зелёный, строки, бочка, шум
//   glitch   — цифровой сбой: сдвиг полос, RGB-разнос, дёрганье строк
//   ca       — хроматическая аберрация по краям (тревога)   sepia / bw — воспоминание / флешбэк
//   noSignal — «НЕТ СИГНАЛА»: телевизионный снег поверх кадра
//   exposure — множитель яркости до тонмаппинга (молния: >1)

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uSeed, uGrain, uVig, uCctv, uGlitch, uCA, uSepia, uBW, uWhip, uNoSig, uExposure;
varying vec2 vUv;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c) {
  const mat3 I = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 O = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= uExposure / 0.6; c = I * c; c = RRTAndODTFit(c); c = O * c; return clamp(c, 0.0, 1.0);
}
vec3 srgb(vec3 c) { return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
vec3 tap(vec2 uv) { return texture2D(tDiffuse, clamp(uv, vec2(0.001), vec2(0.999))).rgb; }
void main() {
  vec2 uv = vUv;
  // ── сбой: горизонтальные полосы со сдвигом + дрожь строк
  if (uGlitch > 0.0) {
    float bands = 6.0 + floor(h1(uSeed) * 26.0);
    float row = floor(uv.y * bands);
    float r = h1(row * 3.1 + uSeed * 7.7);
    if (r < 0.45 * uGlitch) uv.x += (h1(row * 9.3 + uSeed) - 0.5) * 0.22 * uGlitch;
    uv.x += (h1(floor(uv.y * uRes.y / 3.0) + uSeed * 1.3) - 0.5) * 0.008 * uGlitch;
    if (h1(uSeed * 4.1) < 0.25 * uGlitch) uv.y = fract(uv.y + (h1(uSeed * 2.3) - 0.5) * 0.08);   // срыв кадровой
  }
  // ── камера наблюдения: бочка
  vec2 cc = uv - 0.5;
  if (uCctv > 0.0) { float r2 = dot(cc, cc); uv = 0.5 + cc * (1.0 - 0.10 * uCctv + 0.22 * uCctv * r2); cc = uv - 0.5; }
  vec3 col;
  if (abs(uWhip) > 0.002) {
    // смаз «быстрого поворота»: 14 выборок по горизонтали
    col = vec3(0.0); float L = uWhip * 0.12;
    for (int i = 0; i < 14; i++) { float k = float(i) / 13.0 - 0.5; col += tap(uv + vec2(L * k, 0.0)); }
    col /= 14.0;
  } else {
    float ca = uCA * 0.006 * length(cc) * 2.0 + uGlitch * 0.012;
    if (ca > 0.0005) {
      vec2 d = uGlitch > 0.0 ? vec2(ca, 0.0) : normalize(cc + 1e-5) * ca;
      col = vec3(tap(uv + d).r, tap(uv).g, tap(uv - d).b);
    } else col = tap(uv);
  }
  col = aces(col);
  // ── цвет: сепия / ч-б / камера
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  if (uSepia > 0.0) col = mix(col, vec3(lum * 1.07, lum * 0.86, lum * 0.62) * 1.05 + vec3(0.03, 0.02, 0.0), uSepia);
  if (uBW > 0.0) col = mix(col, vec3(pow(lum, 1.15)) * 1.08, uBW);
  if (uCctv > 0.0) {
    vec3 cam = vec3(lum * 0.82, lum * 1.0, lum * 0.86) * 1.15 + vec3(0.02, 0.035, 0.03);
    col = mix(col, cam, 0.85 * uCctv);
    float scan = 0.82 + 0.18 * sin(uv.y * uRes.y * 1.6);
    col *= mix(1.0, scan, uCctv);
    float roll = smoothstep(0.0, 0.04, abs(fract(uv.y * 0.6 - uSeed * 0.013) - 0.5));
    col *= mix(1.0, 0.93 + 0.07 * roll, uCctv);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) col = vec3(0.0);
  }
  col = srgb(clamp(col, 0.0, 1.0));   // дальше — в экранном пространстве
  // ── зерно (на кадр новое) и виньетка
  float n = h2(floor(gl_FragCoord.xy) + vec2(uSeed * 17.0, uSeed * 31.0)) - 0.5;
  col += n * (uGrain + 0.08 * uCctv + 0.05 * uGlitch);
  float vig = smoothstep(0.85, 0.25, length(cc * vec2(1.0, 0.85)));
  col *= mix(1.0, vig, uVig + 0.35 * uCctv);
  // ── «нет сигнала»: снег
  if (uNoSig > 0.0) {
    float s = h2(floor(gl_FragCoord.xy / 2.0) + uSeed * 13.0);
    float bar = 0.75 + 0.25 * sin(uv.y * 9.0 + uSeed * 0.9);
    col = mix(col, vec3(s * bar * 0.85), uNoSig);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export function createPost(THREE, renderer, W, H, { samples = 4 } = {}) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: Object.fromEntries(Object.entries({ tDiffuse: rt.texture, uRes: new THREE.Vector2(W, H), uSeed: 0, uGrain: 0.035, uVig: 0.35,
      uCctv: 0, uGlitch: 0, uCA: 0, uSepia: 0, uBW: 0, uWhip: 0, uNoSig: 0, uExposure: 1 }).map(([k, v]) => [k, { value: v }])),
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const U = mat.uniforms;
  function render(scene, camera, p = {}) {
    const fps = p.fps || 24;
    U.uSeed.value = Math.floor((p.t || 0) * fps) % 9973 + 1;
    U.uGrain.value = p.grain ?? 0.035; U.uVig.value = p.vignette ?? 0.35;
    U.uCctv.value = p.cctv || 0; U.uGlitch.value = p.glitch || 0; U.uCA.value = p.ca || 0;
    U.uSepia.value = p.sepia || 0; U.uBW.value = p.bw || 0; U.uWhip.value = p.whip || 0;
    U.uNoSig.value = p.noSignal || 0; U.uExposure.value = p.exposure ?? 1;
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(qs, qc);
  }
  return { render, uniforms: U, target: rt };
}

// ── детерминированный хеш
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Пыль в воздухе: точки, медленно дрейфующие внутри коробки box = [x0,x1,y0,y1,z0,z1]. update(t, opacity). */
export function createDust(THREE, box, count = 700, { size = 0.06, color = '#fff6e0' } = {}) {
  const [x0, x1, y0, y1, z0, z1] = box;
  const pos = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g2 = cv.getContext('2d');
  const gr = g2.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 32, 32);
  const mat = new THREE.PointsMaterial({ color, size, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  const wrap = (v, a, b) => a + ((((v - a) % (b - a)) + (b - a)) % (b - a));
  pts.update = (t, opacity = 0.5) => {
    pts.visible = opacity > 0.001; mat.opacity = opacity; if (!pts.visible) return;
    for (let i = 0; i < count; i++) {
      const a = hash(i), b = hash(i + 0.31), c = hash(i + 0.77), s = 0.15 + hash(i + 0.5) * 0.25;
      pos[i * 3] = wrap(x0 + a * (x1 - x0) + Math.sin(t * 0.21 * s + i) * 0.6 + t * 0.05 * s, x0, x1);
      pos[i * 3 + 1] = wrap(y0 + b * (y1 - y0) - t * 0.08 * s + Math.sin(t * 0.37 + i * 1.7) * 0.25, y0, y1);
      pos[i * 3 + 2] = wrap(z0 + c * (z1 - z0) + Math.cos(t * 0.17 * s + i * 2.3) * 0.6, z0, z1);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return pts;
}

/** Конусы света под лампами: positions = [[x,y,z],…]. update(intensity 0…1). */
export function createLightCones(THREE, positions, { height = 8.6, radius = 3.4, color = '#fff3d8', opacity = 0.05 } = {}) {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(radius, height, 28, 1, true); geo.translate(0, -height / 2, 0);
  // прозрачность падает к полу: вершинный цвет
  const colors = []; const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - (-p.getY(i)) / height; colors.push(k, k, k); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  for (const [x, y, z] of positions) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(1, 1, 0.45); g.add(m); }
  g.update = (k) => { g.visible = k > 0.01; mat.opacity = opacity * k; };
  return g;
}

/** Дождь: штрихи, падающие в коробке box. update(t, on 0…1). */
export function createRain(THREE, box, count = 1800, { len = 0.9, color = '#a9c4e8', speed = 26, wind = 3 } = {}) {
  const [x0, x1, y0, y1, z0, z1] = box;
  const pos = new Float32Array(count * 6);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false;
  const H = y1 - y0, dx = wind / speed * len;
  lines.update = (t, on = 1) => {
    lines.visible = on > 0.01; mat.opacity = 0.45 * on; if (!lines.visible) return;
    for (let i = 0; i < count; i++) {
      const x = x0 + hash(i) * (x1 - x0), z = z0 + hash(i + 0.4) * (z1 - z0);
      const sp = speed * (0.8 + hash(i + 0.9) * 0.4);
      const y = y1 - ((hash(i + 0.2) * H + t * sp) % H);
      const ox = (y1 - y) / speed * wind;
      pos.set([x + ox, y, z, x + ox - dx, y + len, z], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
  return lines;
}

/** Огибающая события: 0 до t0, быстрый подъём, удержание, спад. */
export function pulse(t, t0, dur, { attack = 0.04, release = 0.5 } = {}) {
  if (t < t0 || t > t0 + dur) return 0;
  const a = Math.min(1, (t - t0) / attack), r = Math.min(1, (t0 + dur - t) / (dur * release));
  return Math.max(0, Math.min(a, r));
}
