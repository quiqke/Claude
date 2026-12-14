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
//   bloom    — свечение ярких/emissive источников (вывески, экраны, лампы, фонари), 0.15–0.5
//   temp     — цветовая температура −1 (холодный сине-зелёный) … +1 (тёплый золотой)
//   sat      — насыщенность (1 — как есть)
//   lift     — [r,g,b] «пол» тёмно-синего в глубоких тенях: кадр никогда не уходит в 100% чёрный
// Пресеты под настроение сцены: MOODS + moodAt(t, MOOD_TRACK) → { light, post } (post подмешивай в параметры render).

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform sampler2D tDiffuse, tBloom; uniform vec2 uRes; uniform float uSeed, uGrain, uVig, uCctv, uGlitch, uCA, uSepia, uBW, uWhip, uNoSig, uExposure, uBloom, uTemp, uSat; uniform vec3 uLift;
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
  if (uBloom > 0.0) col += texture2D(tBloom, uv).rgb * uBloom;              // свечение источников
  col *= vec3(1.0 + 0.10 * uTemp, 1.0 + 0.015 * uTemp, 1.0 - 0.16 * uTemp);  // температура
  col = aces(col);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = max(mix(vec3(lum), col, uSat), 0.0);
  col += uLift * pow(1.0 - clamp(lum * 5.0, 0.0, 1.0), 2.0);                // тёмно-синий «пол» теней
  lum = dot(col, vec3(0.299, 0.587, 0.114));
  // ── цвет: сепия / ч-б / камера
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

// Свечение: порог + размытие 7×7 в четверти разрешения (дёшево даже на swiftshader)
const BLOOM_FRAG = `
precision highp float;
uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uThr;
varying vec2 vUv;
void main() {
  vec3 acc = vec3(0.0); float wsum = 0.0;
  for (int i = -3; i <= 3; i++) for (int j = -3; j <= 3; j++) {
    float w = exp(-float(i * i + j * j) / 6.0);
    vec3 s = texture2D(tDiffuse, vUv + vec2(float(i), float(j)) * uTexel * 1.6).rgb;
    float l = max(max(s.r, s.g), s.b);
    acc += s * smoothstep(uThr, uThr * 1.6, l) * w; wsum += w;
  }
  gl_FragColor = vec4(acc / wsum * 2.2, 1.0);
}`;

export function createPost(THREE, renderer, W, H, { samples = 4, bloomThreshold = 1.4 } = {}) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples });
  const bw = Math.max(1, Math.round(W / 4)), bh = Math.max(1, Math.round(H / 4));
  const rtB = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: Object.fromEntries(Object.entries({ tDiffuse: rt.texture, tBloom: rtB.texture, uRes: new THREE.Vector2(W, H), uSeed: 0, uGrain: 0.035, uVig: 0.35,
      uCctv: 0, uGlitch: 0, uCA: 0, uSepia: 0, uBW: 0, uWhip: 0, uNoSig: 0, uExposure: 1, uBloom: 0, uTemp: 0, uSat: 1,
      uLift: new THREE.Vector3(0.0025, 0.0035, 0.007) }).map(([k, v]) => [k, { value: v }])),
  });
  const bmat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLOOM_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tDiffuse: { value: rt.texture }, uTexel: { value: new THREE.Vector2(1 / bw, 1 / bh) }, uThr: { value: bloomThreshold } } });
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
    U.uBloom.value = p.bloom ?? 0.2; U.uTemp.value = p.temp || 0; U.uSat.value = p.sat ?? 1;
    if (p.lift) U.uLift.value.set(p.lift[0], p.lift[1], p.lift[2]); else U.uLift.value.set(0.0025, 0.0035, 0.007);
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    if (U.uBloom.value > 0) { quad.material = bmat; renderer.setRenderTarget(rtB); renderer.render(qs, qc); quad.material = mat; }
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

// ═════════════════════ Стандарт визуала: настроение, свет, камера, HUD ═════════════════════

/**
 * Пресеты настроения. light — для createMoodRig, post — подмешивается в параметры post.render.
 *   calm    — спокойное начало/экспозиция: сбалансированный свет, читаемые цвета
 *   tension — напряжение/ночь/мистика: холодный сине-зелёный, приглушённо, виньетка
 *   climax  — кульминация/скример/угроза: общий свет резко вниз, мерцание, сильный контровой за антагонистом
 *   dark    — отключение света: еле видимый тёмно-синий контур и блики (никогда не 100% чёрный)
 *   dawn    — развязка/утро/финал: контрастный тёплый золотой (без ч/б-фильтров)
 */
export const MOODS = {
  calm:    { light: { hemi: 0.55, sky: '#e4ecff', ground: '#4d4438', key: 2.2, keyColor: '#fff1dc', fill: 0.4, fillColor: '#cfe0ff', rim: 0.7, rimColor: '#ffffff', flicker: 0 },
             post:  { temp: 0.06, sat: 1.05, vignette: 0.25, bloom: 0.15, ca: 0, lift: [0.0025, 0.0035, 0.006] } },
  tension: { light: { hemi: 0.26, sky: '#7c9cc8', ground: '#1c2a28', key: 0.95, keyColor: '#bfe3e4', fill: 0.18, fillColor: '#4f7fa0', rim: 1.1, rimColor: '#7fb0ff', flicker: 0.08 },
             post:  { temp: -0.45, sat: 0.82, vignette: 0.5, bloom: 0.28, ca: 0.12, lift: [0.004, 0.007, 0.014] } },
  climax:  { light: { hemi: 0.1, sky: '#5d7aa8', ground: '#120f14', key: 0.35, keyColor: '#a8bdd6', fill: 0.06, fillColor: '#3a4f80', rim: 1.6, rimColor: '#d4e6ff', flicker: 0.55 },
             post:  { temp: -0.3, sat: 0.75, vignette: 0.62, bloom: 0.45, ca: 0.3, lift: [0.004, 0.006, 0.013] } },
  dark:    { light: { hemi: 0.07, sky: '#2a3d70', ground: '#05060a', key: 0, keyColor: '#3050a0', fill: 0.1, fillColor: '#3050a0', rim: 1.6, rimColor: '#5a7ae0', flicker: 0 },
             post:  { temp: -0.5, sat: 0.7, vignette: 0.55, bloom: 0.4, ca: 0.1, lift: [0.006, 0.01, 0.022] } },
  dawn:    { light: { hemi: 0.5, sky: '#ffd9a8', ground: '#5a4030', key: 2.3, keyColor: '#ffbd6a', fill: 0.3, fillColor: '#9fb6ff', rim: 1.5, rimColor: '#ffd08a', flicker: 0 },
             post:  { temp: 0.5, sat: 1.12, vignette: 0.3, bloom: 0.35, ca: 0, lift: [0.003, 0.003, 0.004] } },
};

const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbToHex = (c) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Плавное смешивание двух пресетов (числа, '#hex', массивы). */
export function lerpMood(a, b, k) {
  if (typeof a === 'number') return a + (b - a) * k;
  if (typeof a === 'string' && a[0] === '#') { const x = hexToRgb(a), y = hexToRgb(b); return rgbToHex(x.map((v, i) => v + (y[i] - v) * k)); }
  if (Array.isArray(a)) return a.map((v, i) => lerpMood(v, b[i], k));
  if (a && typeof a === 'object') return Object.fromEntries(Object.keys(a).map(key => [key, lerpMood(a[key], b[key] ?? a[key], k)]));
  return k < 0.5 ? a : b;
}
/**
 * Настроение в момент t. track = [[t0, 'calm'], [95, 'tension'], [300, 'climax'], [520, 'dawn'], …] (по возрастанию t0);
 * fade — длительность перехода в секундах (0 — жёстко, для скримеров). Значения — имя пресета или свой объект.
 */
export function moodAt(t, track, { fade = 2 } = {}) {
  const get = (m) => typeof m === 'string' ? MOODS[m] : m;
  let i = 0; while (i + 1 < track.length && t >= track[i + 1][0]) i++;
  const cur = get(track[i][1]);
  if (i === 0 || fade <= 0) return cur;
  const k = (t - track[i][0]) / fade;
  return k >= 1 ? cur : lerpMood(get(track[i - 1][1]), cur, k * k * (3 - 2 * k));
}

/** Мерцание лампы: 1 — ровный свет; amount 0…1 — глубина провалов. Детерминированно от t. */
export function flicker(t, amount = 0.5, seed = 1) {
  if (amount <= 0) return 1;
  const f = Math.floor(t * 16 + seed * 7.3);
  const dip = hash(f) < 0.22 * amount + 0.05 ? 0.15 + hash(f + 0.5) * 0.5 : 1;
  return 1 - amount * (1 - dip) - amount * 0.06 * Math.sin(t * 51 + seed);
}

/**
 * Свет по настроению: слабый hemi + ключевой с мягкими тенями + заполняющий + контровой (rim) за объектом.
 *   const rig = createMoodRig(THREE, scene, { shadowBox: 30 });
 *   rig.apply(moodAt(t, MOOD).light, { t, target: [x, y, z], camera });   // контровой — с противоположной камере стороны
 * Плоского яркого AmbientLight не используем. Мягкие тени: renderer.shadowMap.type = PCFSoftShadowMap, castShadow/receiveShadow у персонажей и мебели.
 */
export function createMoodRig(THREE, scene, { shadowBox = 30, keyPos = [18, 30, 14], mapSize = 2048 } = {}) {
  const hemi = new THREE.HemisphereLight('#ffffff', '#444444', 0.5);
  const key = new THREE.DirectionalLight('#ffffff', 2);
  key.position.set(...keyPos); key.castShadow = true; key.shadow.mapSize.set(mapSize, mapSize);
  const sc = key.shadow.camera; sc.left = sc.bottom = -shadowBox; sc.right = sc.top = shadowBox; sc.near = 0.5; sc.far = 150;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  const fill = new THREE.DirectionalLight('#ffffff', 0.3); fill.position.set(-keyPos[0], keyPos[1] * 0.5, keyPos[2]);
  const rim = new THREE.DirectionalLight('#ffffff', 0.8);
  scene.add(hemi, key, key.target, fill, rim, rim.target);
  const v = new THREE.Vector3();
  function apply(L, { t = 0, target = [0, 2.5, 0], camera = null } = {}) {
    const fl = flicker(t, L.flicker || 0);
    hemi.intensity = L.hemi * (0.6 + 0.4 * fl); hemi.color.set(L.sky); hemi.groundColor.set(L.ground);
    key.intensity = L.key * fl; key.color.set(L.keyColor); key.visible = L.key > 0.001;
    fill.intensity = L.fill; fill.color.set(L.fillColor);
    rim.intensity = L.rim; rim.color.set(L.rimColor);
    key.target.position.set(...target); key.position.set(target[0] + keyPos[0], target[1] + keyPos[1], target[2] + keyPos[2]);
    rim.target.position.set(...target);
    if (camera) {   // контровой ставим за объектом — напротив камеры, чуть выше
      // сзади-сбоку (≈40° от оси камеры) и круто сверху (~55°): обводит голову/плечи/бока, а зеркальный блик
      // от глянцевого пола уходит за нижний край кадра (при низком контровом он висит пятном посреди пола)
      v.set(target[0] - camera.position.x, 0, target[2] - camera.position.z).normalize();
      const c = Math.cos(0.7), s = Math.sin(0.7), x = v.x * c - v.z * s, z = v.x * s + v.z * c;
      rim.position.set(target[0] + x * 12, target[1] + 17, target[2] + z * 12);
    } else rim.position.set(target[0] - 7, target[1] + 17, target[2] - 10);
  }
  return { hemi, key, fill, rim, apply };
}

/**
 * Контровой прожектор за антагонистом (кульминация/скример): яркий ободок по силуэту.
 *   const back = createBacklight(THREE, scene); back.update(villain.group, camera, k);   // k 0…1 — сила
 */
export function createBacklight(THREE, scene, { color = '#cfe4ff', intensity = 140, distance = 9, height = 4.2, angle = 0.42, side = 0.6 } = {}) {
  const s = new THREE.SpotLight(color, 0, distance, angle, 0.5, 1.5);
  scene.add(s, s.target);
  const v = new THREE.Vector3(), p = new THREE.Vector3();
  s.update = (obj, camera, k = 1) => {
    s.visible = k > 0.01; if (!s.visible) return;
    obj.getWorldPosition(p);
    // за спиной, чуть сбоку, на уровне головы; луч короткий (distance), чтобы не было пятна на полу перед камерой
    v.set(p.x - camera.position.x, 0, p.z - camera.position.z).normalize();
    const x = v.x - v.z * side, z = v.z + v.x * side, n = Math.hypot(x, z);
    s.position.set(p.x + x / n * 3, p.y + height + 1.2, p.z + z / n * 3);
    s.target.position.set(p.x, p.y + 3.2, p.z);
    s.intensity = intensity * k;
  };
  return s;
}

/** «Дыхание» камеры с рук: { x, y, z, rx, ry, rz } — прибавь к позиции/повороту ПОСЛЕ lookAt. amp 1 ≈ едва заметно. */
export function handheld(t, amp = 1, seed = 0) {
  const n = (f, ph) => Math.sin(t * f + ph + seed) * 0.6 + Math.sin(t * f * 2.13 + ph * 1.7 + seed) * 0.4;
  return { x: n(0.71, 0.3) * 0.035 * amp, y: n(0.53, 1.9) * 0.03 * amp, z: n(0.37, 4.1) * 0.025 * amp,
           rx: n(0.61, 2.2) * 0.0035 * amp, ry: n(0.47, 5.3) * 0.0035 * amp, rz: n(0.29, 0.7) * 0.0025 * amp };
}

/** Тряска на ударах/падениях/скримерах: hits = [t, …] или [[t, amp], …]. Затухает за dur. Возвращает { x, y, rz, k }. */
export function shakeAt(t, hits, { dur = 0.45, amp = 0.22, freq = 24 } = {}) {
  let x = 0, y = 0, rz = 0, kmax = 0;
  for (const h of hits) {
    const t0 = Array.isArray(h) ? h[0] : h, a = Array.isArray(h) ? h[1] : 1;
    if (t < t0 || t > t0 + dur) continue;
    const k = Math.pow(1 - (t - t0) / dur, 2) * a; kmax = Math.max(kmax, k);
    const f = Math.floor((t - t0) * freq);
    x += (hash(f + t0 * 13) - 0.5) * 2 * amp * k; y += (hash(f + t0 * 13 + 0.5) - 0.5) * 2 * amp * k; rz += (hash(f + t0 * 7 + 0.3) - 0.5) * 0.03 * k;
  }
  return { x, y, rz, k: kmax };
}

/** Применить дыхание + тряску к камере (после установки позиции и lookAt). */
export function applyCameraFx(camera, t, { sway = 0, hits = [], shake = {} } = {}) {
  const h = handheld(t, sway), s = shakeAt(t, hits, shake);
  camera.position.x += h.x + s.x; camera.position.y += h.y + s.y; camera.position.z += h.z;
  camera.rotation.x += h.rx; camera.rotation.y += h.ry; camera.rotation.z += h.rz + s.rz;
  return s.k;
}

/** Короткий глитч 0.15–0.25 с на поворотах сюжета: glitchAt(t, [t1, t2, …]) → 0…1 для параметра glitch (и ca). */
export function glitchAt(t, times, dur = 0.2) {
  let g = 0; for (const t0 of times) g = Math.max(g, pulse(t, t0, dur, { attack: 0.02, release: 0.6 })); return g;
}

/**
 * Проверка «не держать камеру статично > 3–4 с»: shots = [{ t0, t1, from: { pos, look, fov }, to: { … } }].
 * Возвращает список предупреждений (печатай в превью / перед рендером). CCTV-планы помечай { cctv: true } — им можно.
 */
export function lintShots(shots, { maxStatic = 4, eps = 0.05 } = {}) {
  const d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  return shots.filter(s => !s.cctv && !s.sway && s.t1 - s.t0 > maxStatic && (!s.to ||
    (d(s.from.pos, s.to.pos) < eps && d(s.from.look, s.to.look) < eps && Math.abs((s.from.fov || 0) - (s.to.fov || 0)) < 0.5)))
    .map(s => `статичный план ${s.t0.toFixed(1)}–${s.t1.toFixed(1)} с (${(s.t1 - s.t0).toFixed(1)} с): добавь наезд/дыхание/смену ракурса`);
}

/**
 * Реакция HUD на сюжет (часы, миникарта, правила, счётчики): windows = [[t0, t1], …] — критические моменты.
 * Возвращает { on, blink, k } и применяет стиль к элементу, если передан el: мигание красным, дрожь, подсветка.
 * Никаких CSS-анимаций/transition в рендере — они идут по реальным часам, а не по t.
 */
export function hudAlert(t, windows, el = null, { rate = 3, shake = 0.25, color = '#FF3B30', unit = 'vh' } = {}) {
  const w = windows.find(([a, b]) => t >= a && t < b);
  const on = !!w, k = on ? Math.min(1, (t - w[0]) / 0.15, (w[1] - t) / 0.15) : 0;
  const blink = on && Math.floor((t - w[0]) * rate * 2) % 2 === 0 ? 1 : 0;
  if (el) {
    const f = Math.floor(t * 30);
    const dx = on ? (hash(f) - 0.5) * 2 * shake : 0, dy = on ? (hash(f + 0.5) - 0.5) * 2 * shake : 0;
    el.style.transform = on ? `translate(${dx.toFixed(3)}${unit}, ${dy.toFixed(3)}${unit}) scale(${1 + 0.04 * k})` : '';
    el.style.color = on && blink ? color : '';
    el.style.boxShadow = on ? `0 0 ${(1.6 * k).toFixed(2)}${unit} ${color}` : '';
    el.style.borderColor = on ? color : '';
  }
  return { on, blink, k };
}
