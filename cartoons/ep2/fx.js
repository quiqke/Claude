// fx.js — киношная графика для роликов: постобработка, свет, воздух, частицы, отражения, камера, HUD.
// Аналог стека R3F (EffectComposer + N8AO + Bloom + ToneMapping + Vignette + DOF, SoftShadows, Environment,
// MeshReflectorMaterial, Sparkles) на чистом Three.js: тот же протокол рендера (window.__setTime → Playwright),
// всё детерминировано от t, поэтому параллельный рендер (--jobs) склеивается бесшовно.
//
//   const post = createPost(THREE, renderer, W, H);            // или createCinematic(...) — всё сразу
//   post.render(scene, camera, { t, ao, bloom, vignette, dof, focus, cctv, glitch, ca, sepia, bw, whip, noSignal, exposure, temp, sat, lift });
//
// Параметры кадра:
//   ao       — мягкое затенение в стыках/углах/между блоками (GTAO, аналог N8AO; 1.5 по умолчанию, 0 — выкл.)
//   bloom    — свечение (mip-blur, порог яркости 1; 0.8 по умолчанию): неон, экраны, лампы, глаза — emissiveIntensity > 1, toneMapped:false
//   vignette — сила виньетки (darkness, offset 0.2; 0.6 по умолчанию; в напряжённых сценах больше — задают пресеты MOODS)
//   dof      — глубина резкости 0…1 (крупные планы), focus — дистанция фокуса в studs (по умолчанию — до точки lookAt не знаем, задай)
//   grain    — плёночное зерно (0.035)   exposure — яркость до ACES (молния: >1)
//   cctv / glitch / ca / sepia / bw / whip / noSignal — камера наблюдения, сбой, аберрация, воспоминания, смаз, «нет сигнала»
//   temp −1…1 (холодно…тепло), sat — насыщенность, lift [r,g,b] — тёмно-синий «пол» теней (кадр никогда не 100% чёрный)
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform sampler2D tDiffuse, tBloom, tAO, tDepth;
uniform vec2 uRes; uniform float uSeed, uGrain, uVig, uVigOff, uCctv, uGlitch, uCA, uSepia, uBW, uWhip, uNoSig, uExposure, uBloom, uTemp, uSat, uAO;
uniform float uDof, uFocus, uNear, uFar, uDebugAO, uBright, uContrast; uniform vec3 uLift;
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
vec2 cl(vec2 uv) { return clamp(uv, vec2(0.001), vec2(0.999)); }
// цвет сцены с AO (затенение умножается на освещённую картинку; свечение добавим позже — его AO не гасит)
vec3 tap(vec2 uv) {
  vec3 c = texture2D(tDiffuse, cl(uv)).rgb;
  if (uAO > 0.0) c *= pow(clamp(texture2D(tAO, cl(uv)).r, 0.0, 1.0), uAO);
  return c;
}
float linZ(vec2 uv) { float d = texture2D(tDepth, cl(uv)).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
float coc(vec2 uv) { float z = linZ(uv); return clamp((abs(z - uFocus) - uFocus * 0.15) / max(uFocus * 0.5, 0.5), 0.0, 1.0); }   // ±15% от дистанции — резко
void main() {
  vec2 uv = vUv;
  // ── сбой: горизонтальные полосы со сдвигом + дрожь строк
  if (uGlitch > 0.0) {
    float bands = 6.0 + floor(h1(uSeed) * 26.0);
    float row = floor(uv.y * bands);
    float r = h1(row * 3.1 + uSeed * 7.7);
    if (r < 0.45 * uGlitch) uv.x += (h1(row * 9.3 + uSeed) - 0.5) * 0.22 * uGlitch;
    uv.x += (h1(floor(uv.y * uRes.y / 3.0) + uSeed * 1.3) - 0.5) * 0.008 * uGlitch;
    if (h1(uSeed * 4.1) < 0.25 * uGlitch) uv.y = fract(uv.y + (h1(uSeed * 2.3) - 0.5) * 0.08);
  }
  // ── камера наблюдения: бочка
  vec2 cc = uv - 0.5;
  if (uCctv > 0.0) { float r2 = dot(cc, cc); uv = 0.5 + cc * (1.0 - 0.10 * uCctv + 0.22 * uCctv * r2); cc = uv - 0.5; }
  vec3 col;
  if (abs(uWhip) > 0.002) {
    col = vec3(0.0); float L = uWhip * 0.12;
    for (int i = 0; i < 14; i++) { float k = float(i) / 13.0 - 0.5; col += tap(uv + vec2(L * k, 0.0)); }
    col /= 14.0;
  } else if (uDof > 0.0) {
    // ── глубина резкости: сбор по диску (золотой угол), вес — размытие самой выборки (резкое не «растекается» на фон)
    float R = uDof * uRes.y * 0.012, c0 = coc(uv);
    vec3 acc = tap(uv); float ws = 1.0;
    for (int i = 0; i < 32; i++) {
      float fi = float(i) + 0.5, r = sqrt(fi / 32.0), a = fi * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * r * R / uRes;
      float cs = coc(uv + o);
      float w = clamp((max(cs, min(c0, cs + 0.3)) - r) * 4.0 + 0.5, 0.0, 1.0);
      acc += tap(uv + o) * w; ws += w;
    }
    col = acc / ws;
  } else {
    float ca = uCA * 0.006 * length(cc) * 2.0 + uGlitch * 0.012;
    if (ca > 0.0005) {
      vec2 d = uGlitch > 0.0 ? vec2(ca, 0.0) : normalize(cc + 1e-5) * ca;
      col = vec3(tap(uv + d).r, tap(uv).g, tap(uv - d).b);
    } else col = tap(uv);
  }
  if (uBloom > 0.0) col += texture2D(tBloom, cl(uv)).rgb * uBloom;          // свечение источников
  col *= vec3(1.0 + 0.10 * uTemp, 1.0 + 0.015 * uTemp, 1.0 - 0.16 * uTemp);  // температура
  col = aces(col);                                                           // ToneMapping ACES_FILMIC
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
  col = clamp((col - 0.5) * (1.0 + uContrast) + 0.5 + uBright, 0.0, 1.0);   // BrightnessContrast
  // ── зерно (на кадр новое)
  float n = h2(floor(gl_FragCoord.xy) + vec2(uSeed * 17.0, uSeed * 31.0)) - 0.5;
  col += n * (uGrain + 0.08 * uCctv + 0.05 * uGlitch);
  // ── виньетка (как Vignette eskil=false: offset, darkness)
  float vd = distance(vUv, vec2(0.5));
  float dk = uVig + 0.3 * uCctv;
  col *= smoothstep(0.8, uVigOff * 0.799, vd * (dk + uVigOff));
  // ── «нет сигнала»: снег
  if (uNoSig > 0.0) {
    float s = h2(floor(gl_FragCoord.xy / 2.0) + uSeed * 13.0);
    float bar = 0.75 + 0.25 * sin(uv.y * 9.0 + uSeed * 0.9);
    col = mix(col, vec3(s * bar * 0.85), uNoSig);
  }
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  if (uDebugAO > 0.0) gl_FragColor = vec4(vec3(texture2D(tAO, vUv).r), 1.0);   // aoDebug: показать карту AO
}`;

// Bloom с mip-размытием (как mipmapBlur): порог → цепочка уменьшений (13 выборок) → сложение при увеличении (tent 3×3)
const DOWN_FRAG = `
precision highp float;
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThr, uFirst;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 c = s(0.,0.) * 0.125 + (s(-2.,2.) + s(2.,2.) + s(-2.,-2.) + s(2.,-2.)) * 0.03125
         + (s(0.,2.) + s(-2.,0.) + s(2.,0.) + s(0.,-2.)) * 0.0625 + (s(-1.,1.) + s(1.,1.) + s(-1.,-1.) + s(1.,-1.)) * 0.125;
  if (uFirst > 0.5) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(uThr, uThr + 0.25, b); c = min(c, vec3(40.0)); }
  gl_FragColor = vec4(c, 1.0);
}`;
const UP_FRAG = `
precision highp float;
uniform sampler2D tSrc; uniform vec2 uTexel;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTexel).rgb; }
void main() {
  vec3 c = s(0.,0.) * 4.0 + (s(-1.,0.) + s(1.,0.) + s(0.,-1.) + s(0.,1.)) * 2.0 + s(-1.,-1.) + s(1.,-1.) + s(-1.,1.) + s(1.,1.);
  gl_FragColor = vec4(c / 16.0, 1.0);
}`;

export function createPost(THREE, renderer, W, H, { samples = 4, ao = true, aoScale = 0.5, aoRadius = 1.6, bloomThreshold = 1, bloomLevels = 5 } = {}) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples });
  rt.depthTexture = new THREE.DepthTexture(W, H); rt.depthTexture.type = THREE.UnsignedIntType;
  // цепочка bloom: W/2, W/4, … (HalfFloat, линейная фильтрация)
  const mips = [];
  for (let i = 0; i < bloomLevels; i++) {
    const w = Math.max(2, Math.round(W / 2 ** (i + 1))), h = Math.max(2, Math.round(H / 2 ** (i + 1)));
    mips.push(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
  }
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: Object.fromEntries(Object.entries({ tDiffuse: rt.texture, tBloom: mips[0].texture, tAO: blank, tDepth: rt.depthTexture,
      uRes: new THREE.Vector2(W, H), uSeed: 0, uGrain: 0.035, uVig: 0.6, uVigOff: 0.2,
      uCctv: 0, uGlitch: 0, uCA: 0, uSepia: 0, uBW: 0, uWhip: 0, uNoSig: 0, uExposure: 1, uBloom: 0, uTemp: 0, uSat: 1, uAO: 0,
      uDof: 0, uFocus: 10, uNear: 0.1, uFar: 500, uDebugAO: 0, uBright: 0, uContrast: 0, uLift: new THREE.Vector3(0.0025, 0.0035, 0.007) }).map(([k, v]) => [k, { value: v }])),
  });
  const down = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: DOWN_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: bloomThreshold }, uFirst: { value: 0 } } });
  const up = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: UP_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending, transparent: true, uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } } });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const U = mat.uniforms;
  let gtao = null, gtaoCam = null;
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(qs, qc); };

  function render(scene, camera, p = {}) {
    const fps = p.fps || 24;
    U.uSeed.value = Math.floor((p.t || 0) * fps) % 9973 + 1;
    U.uGrain.value = p.grain ?? 0.035; U.uVig.value = p.vignette ?? 0.6; U.uVigOff.value = p.vignetteOffset ?? 0.2;
    U.uCctv.value = p.cctv || 0; U.uGlitch.value = p.glitch || 0; U.uCA.value = p.ca || 0;
    U.uSepia.value = p.sepia || 0; U.uBW.value = p.bw || 0; U.uWhip.value = p.whip || 0;
    U.uNoSig.value = p.noSignal || 0; U.uExposure.value = p.exposure ?? 1;
    U.uBright.value = p.brightness || 0; U.uContrast.value = p.contrast || 0; U.uBloom.value = p.bloom ?? 0.8; U.uTemp.value = p.temp || 0; U.uSat.value = p.sat ?? 1;
    U.uDebugAO.value = p.aoDebug ? 1 : 0; U.uDof.value = p.dof || 0; U.uFocus.value = p.focus ?? 10; U.uNear.value = camera.near; U.uFar.value = camera.far;
    if (p.lift) U.uLift.value.set(p.lift[0], p.lift[1], p.lift[2]); else U.uLift.value.set(0.0025, 0.0035, 0.007);
    const aoK = ao ? (p.ao ?? 1.5) : 0;
    // 1) сцена → HDR-таргет с MSAA и глубиной
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    // 2) AO по глубине (нормали восстанавливаются из глубины — сцена второй раз не рисуется)
    if (aoK > 0) {
      if (!gtao || gtaoCam !== camera) {
        // в three r170 конструктор с готовой глубиной падает (обращается к ещё не созданному normalRenderTarget) —
        // создаём обычным способом и переключаем на нашу глубину (нормали восстанавливаются из неё)
        gtao = new GTAOPass(scene, camera, Math.round(W * aoScale), Math.round(H * aoScale));
        gtao.setGBuffer(rt.depthTexture);
        gtao.output = GTAOPass.OUTPUT.Off; gtaoCam = camera;
        gtao.updateGtaoMaterial({ radius: aoRadius, distanceExponent: 1, thickness: 1, scale: 1, samples: 8 });
        gtao.updatePdMaterial({ samples: 8, radius: 6 });
      }
      gtao.render(renderer, null, rt);
      U.tAO.value = gtao.pdRenderTarget.texture;
    }
    U.uAO.value = aoK;
    // 3) bloom: вниз по цепочке с порогом на первом шаге, затем вверх со сложением
    if (U.uBloom.value > 0) {
      const ac = renderer.autoClear;
      down.uniforms.uFirst.value = 1; down.uniforms.tSrc.value = rt.texture; down.uniforms.uTexel.value.set(1 / W, 1 / H);
      pass(down, mips[0]); down.uniforms.uFirst.value = 0;
      for (let i = 1; i < mips.length; i++) {
        down.uniforms.tSrc.value = mips[i - 1].texture; down.uniforms.uTexel.value.set(1 / mips[i - 1].width, 1 / mips[i - 1].height);
        pass(down, mips[i]);
      }
      renderer.autoClear = false;
      for (let i = mips.length - 1; i > 0; i--) {
        up.uniforms.tSrc.value = mips[i].texture; up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height);
        pass(up, mips[i - 1]);
      }
      renderer.autoClear = ac;
      U.uBloom.value /= mips.length * 0.5;   // нормировка суммы уровней
    }
    // 4) финальный проход на экран
    pass(mat, null);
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

/**
 * Объёмный луч (фонарь, лампа, фонарик, прожектор): полупрозрачный конус с мягкими краями, AdditiveBlending.
 * Вершина в начале координат, луч смотрит вниз (−Y). beam.pointAt(x, y, z) — направить (фонарик в руке), beam.update(k 0…1).
 */
export function createBeam(THREE, { length = 8, radius = 3, color = '#fff3d8', opacity = 0.08, softness = 1.6 } = {}) {
  const geo = new THREE.ConeGeometry(radius, length, 40, 8, true); geo.translate(0, -length / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uLen: { value: length }, uSoft: { value: softness } },
    vertexShader: `varying float vAlong; varying vec3 vN; varying vec3 vV;
      uniform float uLen;
      void main() { vAlong = clamp(-position.y / uLen, 0.0, 1.0); vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity, uSoft; varying float vAlong; varying vec3 vN; varying vec3 vV;
      void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), uSoft);   // края конуса тают
        float fall = pow(1.0 - vAlong, 1.4) * smoothstep(0.0, 0.08, vAlong);          // гаснет к полу, без резкой вершины
        gl_FragColor = vec4(uColor * uOpacity * edge * fall, 1.0); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 5;
  const dir = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  m.pointAt = (x, y, z) => { dir.set(x - m.position.x, y - m.position.y, z - m.position.z).normalize(); m.quaternion.setFromUnitVectors(down, dir); };
  m.update = (k = 1) => { m.visible = k > 0.01; mat.uniforms.uOpacity.value = opacity * k; };
  return m;
}

/** Конусы света под лампами: positions = [[x,y,z],…]. update(intensity 0…1). */
export function createLightCones(THREE, positions, { height = 8.6, radius = 3.4, color = '#fff3d8', opacity = 0.05 } = {}) {
  const g = new THREE.Group(); const beams = [];
  for (const [x, y, z] of positions) { const b = createBeam(THREE, { length: height, radius, color, opacity: opacity * 2.2 }); b.position.set(x, y, z); b.scale.set(1, 1, 0.45); g.add(b); beams.push(b); }
  g.update = (k) => { g.visible = k > 0.01; for (const b of beams) b.update(k); };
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
  calm:    { light: { hemi: 0.55, sky: '#e4ecff', ground: '#4d4438', key: 2.2, keyColor: '#fff1dc', fill: 0.4, fillColor: '#cfe0ff', rim: 0.7, rimColor: '#ffffff', flicker: 0, fog: '#c9d5e6', fogDensity: 0.006 },
             post:  { temp: 0.06, sat: 1.05, vignette: 0.45, bloom: 0.6, ca: 0, lift: [0.0025, 0.0035, 0.006] } },
  tension: { light: { hemi: 0.26, sky: '#7c9cc8', ground: '#1c2a28', key: 0.95, keyColor: '#bfe3e4', fill: 0.18, fillColor: '#4f7fa0', rim: 1.1, rimColor: '#7fb0ff', flicker: 0.08, fog: '#1a2a33', fogDensity: 0.018 },
             post:  { temp: -0.45, sat: 0.82, vignette: 0.6, bloom: 0.8, ca: 0.12, lift: [0.004, 0.007, 0.014] } },
  climax:  { light: { hemi: 0.1, sky: '#5d7aa8', ground: '#120f14', key: 0.35, keyColor: '#a8bdd6', fill: 0.06, fillColor: '#3a4f80', rim: 1.6, rimColor: '#d4e6ff', flicker: 0.55, fog: '#0f1622', fogDensity: 0.024 },
             post:  { temp: -0.3, sat: 0.75, vignette: 0.75, bloom: 1.0, ca: 0.3, lift: [0.004, 0.006, 0.013] } },
  dark:    { light: { hemi: 0.07, sky: '#2a3d70', ground: '#05060a', key: 0, keyColor: '#3050a0', fill: 0.1, fillColor: '#3050a0', rim: 1.6, rimColor: '#5a7ae0', flicker: 0, fog: '#070b16', fogDensity: 0.028 },
             post:  { temp: -0.5, sat: 0.7, vignette: 0.7, bloom: 1.0, ca: 0.1, lift: [0.006, 0.01, 0.022] } },
  dawn:    { light: { hemi: 0.5, sky: '#ffd9a8', ground: '#5a4030', key: 2.3, keyColor: '#ffbd6a', fill: 0.3, fillColor: '#9fb6ff', rim: 1.5, rimColor: '#ffd08a', flicker: 0, fog: '#e6c49c', fogDensity: 0.009 },
             post:  { temp: 0.5, sat: 1.12, vignette: 0.5, bloom: 0.8, ca: 0, lift: [0.003, 0.003, 0.004] } },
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
export function createMoodRig(THREE, scene, { shadowBox = 30, keyPos = [18, 30, 14], mapSize = 2048, fog = true } = {}) {
  // туман для глубины кадра (<fogExp2>): цвет и плотность берутся из пресета настроения
  if (fog && !(scene.fog && scene.fog.isFogExp2)) scene.fog = new THREE.FogExp2('#1a2a33', 0.015);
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
    if (scene.fog && scene.fog.isFogExp2 && L.fog) { scene.fog.color.set(L.fog); scene.fog.density = L.fogDensity; }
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

/** Дистанция фокуса для dof: от камеры до точки (лицо героя на крупном плане). focus: FX.focusDistance(camera, [x, y, z]). */
export function focusDistance(camera, p) {
  return Math.hypot(camera.position.x - p[0], camera.position.y - p[1], camera.position.z - p[2]);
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


// ═════════════════════ Свет, воздух, частицы, отражения ═════════════════════

/**
 * Мягкие реалистичные тени (аналог <SoftShadows size={25} samples={16} />): PCSS — у контакта резкие, дальше размываются.
 * Вызвать ОДИН раз до первого рендера (до компиляции материалов). renderer.shadowMap.type = PCFShadowMap или PCFSoftShadowMap (не VSM).
 */
export function enableSoftShadows(THREE, { size = 25, samples = 16, focus = 0 } = {}) {
  const C = THREE.ShaderChunk;
  if (C.shadowmap_pars_fragment.includes('pcssShadow')) return;
  const fn = `
#define PCSS_SAMPLES ${samples | 0}
#define PCSS_SIZE ${Number(size).toFixed(2)}
#define PCSS_FOCUS ${Number(focus).toFixed(2)}
float pcssRand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 pcssVogel(int i, float phi) { float r = sqrt((float(i) + 0.5) / float(PCSS_SAMPLES)); float a = float(i) * 2.39996323 + phi; return vec2(cos(a), sin(a)) * r; }
float pcssShadow(sampler2D shadowMap, vec2 shadowMapSize, vec4 c) {
  float phi = pcssRand(gl_FragCoord.xy) * 6.2831853;
  vec2 texel = 1.0 / shadowMapSize;
  float blocker = 0.0, nb = 0.0;
  for (int i = 0; i < PCSS_SAMPLES; i++) {
    float d = unpackRGBAToDepth(texture2D(shadowMap, c.xy + pcssVogel(i, phi) * PCSS_SIZE * texel));
    if (d < c.z) { blocker += d; nb += 1.0; }
  }
  if (nb < 0.5) return 1.0;
  blocker /= nb;
  float r = clamp(1.0 + (c.z - blocker) * PCSS_SIZE * 60.0 + PCSS_FOCUS, 1.0, PCSS_SIZE);
  float sum = 0.0;
  for (int i = 0; i < PCSS_SAMPLES; i++) sum += step(c.z, unpackRGBAToDepth(texture2D(shadowMap, c.xy + pcssVogel(i, phi + 1.7) * r * texel)));
  return sum / float(PCSS_SAMPLES);
}
`;
  let src = C.shadowmap_pars_fragment;
  const sig = 'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity';
  if (!src.includes(sig)) { console.warn('enableSoftShadows: неизвестная версия shadowmap_pars_fragment — мягкие тени не включены'); return; }
  src = src.replace(sig, fn + sig);
  const i = src.indexOf(sig), j = src.indexOf('#if defined( SHADOWMAP_TYPE_PCF )', i);
  src = src.slice(0, j) + 'return mix( 1.0, pcssShadow( shadowMap, shadowMapSize, shadowCoord ), shadowIntensity );\n\t\t' + src.slice(j);
  C.shadowmap_pars_fragment = src;
}

/**
 * Окружение для отражений металла/стекла/пластика (аналог <Environment preset="night" environmentIntensity={0.2} />).
 * Генерируется процедурно (без скачивания HDRI): preset 'night' | 'dawn' | 'sunset' | 'day' | 'city' | 'studio' | 'warehouse'.
 * Ставит scene.environment и scene.environmentIntensity; фон сцены не трогает.
 */
export function createEnvironment(THREE, renderer, scene, { preset = 'night', intensity = 0.2 } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  let env;
  if (preset === 'studio' || preset === 'warehouse') env = new RoomEnvironment();
  else {
    const P = {
      night:  { top: '#0b1022', hor: '#1d2742', gnd: '#05060a', panels: [['#ffcf8a', 5, [8, 6, -12], [4, 1.5]], ['#8fb0ff', 3, [-14, 9, 4], [3, 2]], ['#ffd9a0', 4, [3, 12, 14], [2, 2]]] },
      dawn:   { top: '#3d5d9c', hor: '#ffb878', gnd: '#3a2a20', panels: [['#fff0d0', 14, [-30, 6, -10], [12, 6]], ['#ffcf9a', 3, [10, 14, 20], [8, 4]]] },
      sunset: { top: '#2c3e78', hor: '#ff9a5c', gnd: '#2a1c18', panels: [['#ffd0a0', 16, [30, 4, -6], [12, 5]]] },
      day:    { top: '#4f8fe0', hor: '#d4e9ff', gnd: '#4a5a3a', panels: [['#fffaf0', 20, [20, 40, 10], [10, 10]], ['#e0f0ff', 3, [-20, 12, -20], [20, 8]]] },
      city:   { top: '#151b2c', hor: '#4a4660', gnd: '#0c0c10', panels: [['#ff6ad5', 5, [12, 5, -14], [3, 1]], ['#6ae0ff', 5, [-12, 6, -10], [4, 1]], ['#ffd27a', 6, [0, 10, 16], [6, 2]], ['#ffffff', 3, [16, 8, 10], [2, 4]]] },
    }[preset] || null;
    if (!P) throw new Error('createEnvironment: неизвестный preset ' + preset);
    env = new THREE.Scene();
    const geo = new THREE.SphereGeometry(50, 32, 16);
    const top = new THREE.Color(P.top), hor = new THREE.Color(P.hor), gnd = new THREE.Color(P.gnd), c = new THREE.Color();
    const cols = []; const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50; if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.6)); else c.copy(hor).lerp(gnd, Math.min(1, -y * 4)); cols.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    env.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [col, k, [x, y, z], [w, h]] of P.panels) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    }
  }
  const tex = pmrem.fromScene(env, 0.04).texture;
  pmrem.dispose();
  scene.environment = tex; scene.environmentIntensity = intensity;
  return tex;
}

/**
 * Фоновые искорки/пыль в луче (аналог <Sparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.3} />).
 * Points в кубе scale×scale×scale вокруг своей позиции, мерцают и плавают; sparkles.update(t). Детерминировано.
 */
export function createSparkles(THREE, { count = 40, scale = 10, size = 1.5, speed = 0.2, opacity = 0.3, color = '#fff6e0', height = 1080, seed = 1 } = {}) {
  const sc = Array.isArray(scale) ? scale : [scale, scale, scale];
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) seeds[i] = hash(i * 1.37 + seed * 91.1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uSize: { value: size }, uSpeed: { value: speed }, uOpacity: { value: opacity }, uScale: { value: new THREE.Vector3(...sc) },
      uColor: { value: new THREE.Color(color) }, uH: { value: height } },
    vertexShader: `attribute vec4 seed; uniform float uTime, uSize, uSpeed, uH; uniform vec3 uScale; varying float vTw;
      void main() {
        vec3 p = (seed.xyz - 0.5) * uScale;
        float T = uTime * uSpeed;
        p += vec3(sin(T * 1.3 + seed.w * 40.0), sin(T * 0.9 + seed.x * 31.0) + T * 0.15, cos(T * 1.1 + seed.y * 27.0)) * 0.35;
        p.y = mod(p.y + uScale.y * 0.5, uScale.y) - uScale.y * 0.5;
        vTw = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (1.0 + seed.z * 2.5) * (0.6 + uSpeed * 3.0) + seed.w * 60.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * (0.5 + seed.z) * uH * 0.0062 * (6.0 / max(0.5, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vTw;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor * a * uOpacity * vTw, 1.0); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  pts.update = (t, k = 1) => { pts.visible = k > 0.01; mat.uniforms.uTime.value = t; mat.uniforms.uOpacity.value = opacity * k; };
  return pts;
}

/** Снег/хлопья через InstancedMesh: box = [x0,x1,y0,y1,z0,z1]; snow.update(t, on 0…1). Для дождя — createRain (штрихи). */
export function createSnow(THREE, box, count = 1500, { size = 0.07, speed = 1.2, drift = 0.8, color = '#ffffff' } = {}) {
  const [x0, x1, y0, y1, z0, z1] = box, H = y1 - y0;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(size, 0), mat, count);
  mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  mesh.update = (t, on = 1) => {
    mesh.visible = on > 0.01; mat.opacity = 0.85 * on; if (!mesh.visible) return;
    for (let i = 0; i < count; i++) {
      const sp = speed * (0.7 + hash(i + 0.9) * 0.6);
      const y = y1 - ((hash(i + 0.2) * H + t * sp) % H);
      v.set(x0 + hash(i) * (x1 - x0) + Math.sin(t * 0.7 + i) * drift, y, z0 + hash(i + 0.4) * (z1 - z0) + Math.cos(t * 0.5 + i * 1.3) * drift);
      s.setScalar(0.6 + hash(i + 0.6) * 0.8);
      mesh.setMatrixAt(i, m4.compose(v, q, s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}

/** Маска луж (белое — мокро) для createReflectiveFloor: процедурные пятна, детерминированно от seed. */
export function puddleMask(THREE, { size = 512, count = 9, seed = 3 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    const x = hash(i + seed) * size, y = hash(i + seed + 0.3) * size, r = size * (0.06 + hash(i + seed + 0.6) * 0.12);
    for (let k = 0; k < 5; k++) {
      const ox = (hash(i * 7 + k + seed) - 0.5) * r, oy = (hash(i * 7 + k + seed + 0.5) - 0.5) * r * 0.6;
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r * 0.7);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.75, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + ox, y + oy, r * 0.7, r * 0.45, hash(i + k) * 3, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/**
 * Пол с размытыми отражениями (аналог <MeshReflectorMaterial blur mirror …>): кладётся на 0.005 над обычным полом
 * (плитка/асфальт со своей текстурой и тенями) и подмешивает отражение по Френелю. mask — лужи (puddleMask) или null — везде.
 * Цена: сцена рисуется ещё раз в текстуре resolution (по умолчанию 960×540), без повторного расчёта теней.
 */
export function createReflectiveFloor(THREE, { width = 40, depth = 40, resolution = [960, 540], blur = 4, strength = 0.45, color = '#ffffff',
  mask = null, maskRepeat = [1, 1], y = 0.005 } = {}) {
  const shader = {
    name: 'BlurredReflector',
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tMask: { value: mask },
      uHasMask: { value: mask ? 1 : 0 }, uMaskRepeat: { value: new THREE.Vector2(...maskRepeat) }, uStrength: { value: strength },
      uBlur: { value: blur }, uTexel: { value: new THREE.Vector2(1 / resolution[0], 1 / resolution[1]) } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUvR; varying vec2 vUv0; varying vec3 vWorld;
      void main() { vUvR = textureMatrix * vec4(position, 1.0); vUv0 = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse, tMask; uniform float uHasMask, uStrength, uBlur; uniform vec2 uMaskRepeat, uTexel;
      varying vec4 vUvR; varying vec2 vUv0; varying vec3 vWorld;
      void main() {
        vec2 p = vUvR.xy / vUvR.w; vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 16; i++) { float fi = float(i) + 0.5; float r = sqrt(fi / 16.0); float a = fi * 2.39996;
          float w = 1.0 - r * 0.6; acc += texture2D(tDiffuse, p + vec2(cos(a), sin(a)) * r * uBlur * uTexel).rgb * w; ws += w; }
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = 0.2 + 0.8 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
        float m = uHasMask > 0.5 ? texture2D(tMask, vUv0 * uMaskRepeat).r : 1.0;
        gl_FragColor = vec4(acc / ws * color, clamp(uStrength * fres * m, 0.0, 1.0));
      }`,
  };
  const r = new Reflector(new THREE.PlaneGeometry(width, depth), { textureWidth: resolution[0], textureHeight: resolution[1], clipBias: 0.003, color, multisample: 0, shader });
  r.material.transparent = true; r.material.depthWrite = false;
  r.rotation.x = -Math.PI / 2; r.position.y = y; r.renderOrder = 1;
  r.setStrength = (k) => { r.material.uniforms.uStrength.value = k; };
  return r;
}

// ═════════════════════ «Живая» анимация: пружины ═════════════════════

/**
 * Пружина как spring() в Remotion: прогресс 0→1 с лёгким перелётом. t, t0 — секунды (или кадры: frame/fps).
 * config: { damping = 10, mass = 1, stiffness = 100, overshootClamping = false }. Чистая функция от t.
 */
export function spring(t, t0 = 0, { damping = 10, mass = 1, stiffness = 100, overshootClamping = false } = {}) {
  const x = t - t0; if (x <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  let v;
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); v = 1 - Math.exp(-z * w0 * x) * (Math.cos(wd * x) + (z * w0 / wd) * Math.sin(wd * x)); }
  else if (z === 1) v = 1 - Math.exp(-w0 * x) * (1 + w0 * x);
  else { const r1 = -w0 * (z - Math.sqrt(z * z - 1)), r2 = -w0 * (z + Math.sqrt(z * z - 1)); v = 1 + (r2 * Math.exp(r1 * x) - r1 * Math.exp(r2 * x)) / (r1 - r2); }
  return overshootClamping ? Math.min(1, v) : v;
}

/**
 * Значение по ключам с пружинным переходом: keys = [[t0, value], [t1, value], …] (value — число или массив).
 * Каждый ключ — новая цель; переход к ней — spring от момента ключа (повороты головы, камера, HUD, эмоции).
 */
export function springKeys(t, keys, config = {}) {
  let i = 0; while (i + 1 < keys.length && t >= keys[i + 1][0]) i++;
  const cur = keys[i][1]; if (i === 0) return cur;
  const prev = springKeys(keys[i][0], keys.slice(0, i), config);   // откуда пришли (с учётом незавершённой пружины)
  const k = spring(t, keys[i][0], config);
  return Array.isArray(cur) ? cur.map((v, j) => prev[j] + (v - prev[j]) * k) : prev + (cur - prev) * k;
}

/** Появление HUD/плашки пружиной: { scale, opacity, y } от t (t0 — появление, t1 — уход, опционально). Для el.style.transform. */
export function springIn(t, t0, t1 = Infinity, config = { damping: 12, stiffness: 180 }) {
  const a = spring(t, t0, config), b = t1 < Infinity ? spring(t, t1, { damping: 20, stiffness: 220 }) : 0;
  const k = Math.max(0, a - b);
  return { scale: 0.6 + 0.4 * k, opacity: Math.min(1, Math.max(0, k * 1.4)), y: (1 - Math.min(1, k)) * 2 };
}

// ═════════════════════ Всё сразу: киношная графика по умолчанию ═════════════════════
/**
 * Аналог <CinematicEffects /> + <SoftShadows /> + <Environment />: включает мягкие PCSS-тени, окружение для отражений
 * и постобработку (AO → Bloom → ACES → Vignette, по триггеру DOF/аберрация/глитч). Вызывать до первого рендера.
 *   const cine = FX.createCinematic(THREE, renderer, scene, W, H, { env: 'night', envIntensity: 0.2 });
 *   cine.render(camera, { t, ...FX.moodAt(t, MOOD).post, glitch, dof, focus });
 */
export function createCinematic(THREE, renderer, scene, W, H, { env = 'night', envIntensity = 0.2, softShadows = { size: 25, samples: 16 },
  ao = true, aoScale = 0.5, aoRadius = 1.6, bloomThreshold = 1, samples = 4, quality = 'final' } = {}) {
  // quality 'draft' — быстрые черновики/контактные листы: без AO и PCSS (≈ в 1.5–2 раза быстрее), остальное как в финале
  if (quality === 'draft') { ao = false; softShadows = null; }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = softShadows ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  if (softShadows) enableSoftShadows(THREE, softShadows);
  const envMap = env ? createEnvironment(THREE, renderer, scene, { preset: env, intensity: envIntensity }) : null;
  const post = createPost(THREE, renderer, W, H, { samples, ao, aoScale, aoRadius, bloomThreshold });
  return { post, envMap, render: (camera, p = {}) => post.render(scene, camera, p) };
}
