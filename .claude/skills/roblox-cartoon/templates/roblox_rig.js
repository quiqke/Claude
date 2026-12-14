// roblox_rig.js — блочные R6-персонажи, лица, studs-текстура, анимации и таймлайн.
// ES-модуль. Импортируется из scene.html: import * as RIG from './roblox_rig.js'
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ───────────────────────── Палитра (классические «кирпичные» цвета) ─────────────────────────
export const COLORS = {
  skin: '#F5CD30',     // жёлтая кожа
  blue: '#0D69AC',     // футболка
  green: '#A4BD47',    // штаны
  red: '#C4281C',
  white: '#F2F3F3',
  black: '#1B2A35',
  grass: '#4B974B',
  sky: '#87C5F5',
  stone: '#A3A2A5',
  wood: '#A05F35',
  orange: '#DA8541',
  pink: '#FF66CC',
  purple: '#6B32A8',
};

// ───────────────────────── Утилиты времени ─────────────────────────
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  linear: t => t,
  inOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  out: t => 1 - Math.pow(1 - t, 3),
  in: t => t * t * t,
  back: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  bounce: t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};
/** Прогресс 0..1 внутри отрезка [start, end] с easing. */
export const progress = (t, start, end, fn = ease.inOut) => fn(clamp((t - start) / (end - start)));

// ───────────────────────── Текстуры ─────────────────────────
const texCache = new Map();

/** Текстура studs (кружки-шипы) для плиток и baseplate. repeat — сколько studs по осям. */
export function createStudsTexture(color = COLORS.grass, repeatX = 1, repeatY = 1) {
  const key = `studs:${color}`;
  let base = texCache.get(key);
  if (!base) {
    const s = 128, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    // тень и блик stud
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath(); g.arc(s / 2 + 4, s / 2 + 6, s * 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 4;
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.26, Math.PI * 1.05, Math.PI * 1.6); g.stroke();
    // шов между плитками
    g.strokeStyle = 'rgba(0,0,0,0.08)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
    base = new THREE.CanvasTexture(c);
    base.colorSpace = THREE.SRGBColorSpace;
    base.anisotropy = 8;
    texCache.set(key, base);
  }
  const tex = base.clone();
  tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

/**
 * Текстура лица. Прозрачный фон — накладывается на голову отдельной плоскостью.
 * expr: 'smile' | 'happy' | 'sad' | 'angry' | 'surprised' | 'wink' | 'neutral' | 'scared' | 'cool' | 'blink'
 */
export function createFaceTexture(expr = 'smile') {
  const key = `face:${expr}`;
  if (texCache.has(key)) return texCache.get(key);
  const s = 256, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineCap = 'round'; g.lineWidth = 12;

  const eye = (x, y, w = 13, h = 28) => { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill(); };
  const closedEye = (x, y) => { g.beginPath(); g.moveTo(x - 16, y); g.lineTo(x + 16, y); g.stroke(); };
  const mouthArc = (r, a0, a1, cy = 150) => { g.beginPath(); g.arc(128, cy, r, a0, a1); g.stroke(); };
  const L = 92, R = 164, Y = 100;

  switch (expr) {
    case 'happy':
      eye(L, Y); eye(R, Y);
      g.beginPath(); g.moveTo(70, 150); g.quadraticCurveTo(128, 230, 186, 150); g.closePath(); g.fill();
      break;
    case 'sad':
      eye(L, Y + 6, 12, 22); eye(R, Y + 6, 12, 22);
      mouthArc(40, Math.PI * 1.2, Math.PI * 1.8, 205);
      break;
    case 'angry':
      eye(L, Y + 8, 12, 20); eye(R, Y + 8, 12, 20);
      g.beginPath(); g.moveTo(66, 66); g.lineTo(112, 84); g.moveTo(190, 66); g.lineTo(144, 84); g.stroke();
      g.beginPath(); g.moveTo(96, 178); g.lineTo(160, 178); g.stroke();
      break;
    case 'surprised':
    case 'scared':
      eye(L, Y, 16, 30); eye(R, Y, 16, 30);
      g.beginPath(); g.ellipse(128, 175, 20, 26, 0, 0, Math.PI * 2); g.fill();
      if (expr === 'scared') {
        g.fillStyle = '#5DB8FF';
        g.beginPath(); g.moveTo(205, 70); g.quadraticCurveTo(218, 100, 205, 110); g.quadraticCurveTo(192, 100, 205, 70); g.fill();
      }
      break;
    case 'wink':
      eye(L, Y); closedEye(R, Y);
      mouthArc(48, Math.PI * 0.15, Math.PI * 0.85, 130);
      break;
    case 'blink':
      closedEye(L, Y); closedEye(R, Y);
      mouthArc(48, Math.PI * 0.15, Math.PI * 0.85, 130);
      break;
    case 'cool':
      g.fillRect(56, 80, 64, 34); g.fillRect(136, 80, 64, 34); g.fillRect(110, 86, 36, 8);
      mouthArc(40, Math.PI * 0.2, Math.PI * 0.8, 140);
      break;
    case 'neutral':
      eye(L, Y); eye(R, Y);
      g.beginPath(); g.moveTo(100, 170); g.lineTo(156, 170); g.stroke();
      break;
    case 'smirk':   // ухмылка на один бок
      eye(L, Y); eye(R, Y);
      g.beginPath(); g.moveTo(96, 168); g.quadraticCurveTo(140, 172, 168, 148); g.stroke();
      break;
    case 'tired':   // полузакрытые глаза + мешки (невыспавшийся)
      g.fillRect(L - 16, Y - 2, 32, 14); g.fillRect(R - 16, Y - 2, 32, 14);
      g.lineWidth = 6; g.strokeStyle = 'rgba(80,60,90,.75)';
      g.beginPath(); g.arc(L, Y + 18, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.beginPath(); g.arc(R, Y + 18, 16, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      g.lineWidth = 12; g.strokeStyle = '#111';
      g.beginPath(); g.moveTo(104, 182); g.lineTo(152, 178); g.stroke();
      break;
    case 'closed':  // зажмурился
      g.beginPath(); g.moveTo(L - 18, Y - 8); g.lineTo(L + 14, Y); g.lineTo(L - 18, Y + 8); g.stroke();
      g.beginPath(); g.moveTo(R + 18, Y - 8); g.lineTo(R - 14, Y); g.lineTo(R + 18, Y + 8); g.stroke();
      g.beginPath(); g.moveTo(98, 176); g.lineTo(110, 168); g.lineTo(122, 176); g.lineTo(134, 168); g.lineTo(146, 176); g.lineTo(158, 168); g.stroke();
      break;
    case 'terrified': // огромные глаза-белки с точками, рот-волна, капля пота
      for (const x of [L, R]) {
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, Y, 24, 32, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 6; g.beginPath(); g.ellipse(x, Y, 24, 32, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#111'; g.beginPath(); g.arc(x, Y + 4, 6, 0, Math.PI * 2); g.fill();
      }
      g.lineWidth = 8; g.beginPath(); g.moveTo(92, 182);
      for (let i = 1; i <= 6; i++) g.lineTo(92 + i * 12, 182 + (i % 2 ? -9 : 0)); g.stroke();
      g.fillStyle = '#5DB8FF';
      g.beginPath(); g.moveTo(212, 64); g.quadraticCurveTo(226, 96, 212, 106); g.quadraticCurveTo(198, 96, 212, 64); g.fill();
      break;
    case 'stare':   // жуткий немигающий взгляд: белые глаза, крошечные зрачки, прямой рот
      for (const x of [L, R]) {
        g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, Y, 20, 20, 0, 0, Math.PI * 2); g.fill();
        g.lineWidth = 5; g.beginPath(); g.ellipse(x, Y, 20, 20, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#111'; g.beginPath(); g.arc(x, Y, 4, 0, Math.PI * 2); g.fill();
      }
      g.lineWidth = 7; g.beginPath(); g.moveTo(104, 176); g.lineTo(152, 176); g.stroke();
      break;
    case 'void':    // нет лица: чёрная пустота (под капюшоном)
      { const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128);
        gr.addColorStop(0, '#000'); gr.addColorStop(0.75, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
      break;
    case 'grin':      // улыбка «до ушей» — неестественно широкая, с зубами (жуткий гость)
    case 'blackeyes': // то же + глаза полностью чёрные, без бликов
      if (expr === 'grin') { eye(L, Y, 12, 24); eye(R, Y, 12, 24); }
      else { for (const x of [L, R]) { g.beginPath(); g.ellipse(x, Y - 2, 26, 34, 0, 0, Math.PI * 2); g.fill(); } }
      g.fillStyle = '#111'; g.beginPath(); g.moveTo(6, 150); g.quadraticCurveTo(128, 236, 250, 150); g.quadraticCurveTo(128, 196, 6, 150); g.fill();
      g.fillStyle = '#f4f1e8';
      for (let i = 0; i < 12; i++) { const x = 30 + i * 17, y = 150 + 46 * Math.sin(Math.PI * (x - 6) / 244) * 0.62; g.fillRect(x, y - 2, 10, 12); }
      break;
    case 'smile':
    default:
      eye(L, Y); eye(R, Y);
      mouthArc(48, Math.PI * 0.15, Math.PI * 0.85, 130);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** Текстура футболки с простым принтом (символ/эмодзи/короткий текст на груди). */
function createShirtTexture(color, print) {
  const s = 256, c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, s, s);
  if (print) {
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `bold ${print.length > 2 ? 64 : 120}px Arial, sans-serif`;
    g.fillText(print, s / 2, s / 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ───────────────────────── Материалы и меши ─────────────────────────
/**
 * PBR-материалы по типу поверхности:
 *   plastic   — пластик персонажей и блоков: MeshPhysical, clearcoat 0.8, низкий roughness → блики на скруглённых гранях
 *   glass     — стекло: прозрачный, clearcoat 1, roughness 0.05 (отражает Environment, без дорогого transmission)
 *   wet       — мокрые поверхности/лужи/дождевик: clearcoat 1, roughness 0.15
 *   metal     — металл: metalness 1, roughness 0.3
 *   wall / cardboard / fabric — матовые: roughness 0.85–0.95
 *   rubber    — резина/шины: roughness 0.8
 * RIG.material('glass', '#bfe3ff', { opacity: 0.2 })
 */
export function material(kind = 'plastic', color = '#ffffff', extra = {}) {
  switch (kind) {
    case 'plastic': return new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.28, ...extra });
    case 'glass': return new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
      transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 1.5, ...extra });
    case 'wet': return new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, ...extra });
    case 'metal': return new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 1, ...extra });
    case 'wall': return new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...extra });
    case 'cardboard': return new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...extra });
    case 'fabric': return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...extra });
    case 'rubber': return new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...extra });
    default: return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra });
  }
}
// по умолчанию всё в риге — пластик (персонажи, аксессуары, блоки)
const mat = (color, extra = {}) => material('plastic', color, extra);

const box = (w, h, d, material, radius = 0.08) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, radius), material);
  m.castShadow = true; m.receiveShadow = true;
  return m;
};

/** Блок-проп с studs сверху (кирпич, платформа, стена). */
export function createBlock({ w = 4, h = 1, d = 2, color = COLORS.red, studs = true, kind = null } = {}) {
  // небольшие блоки — глянцевый пластик; большие плоскости (пол, стены, платформы > 12 studs) — матовые, иначе ловят огромный блик
  const k = kind || (Math.max(w, d) > 12 ? 'matte' : 'plastic');
  const M = (c, extra) => k === 'plastic' ? mat(c, extra) : material(k === 'matte' ? 'default' : k, c, { roughness: 0.75, ...extra });
  const sideMat = M(color);
  const topMat = studs ? M('#ffffff', { map: createStudsTexture(color, w, d) }) : sideMat;
  // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z
  // скруглённые грани (RoundedBox) — на рёбрах появляются блики; грани и порядок материалов как у BoxGeometry
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(0.08, Math.min(w, h, d) * 0.04)), [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/** Baseplate — большое поле с studs. */
export function createBaseplate({ size = 128, color = COLORS.grass } = {}) {
  const m = createBlock({ w: size, h: 1, d: size, color });
  m.position.y = -0.5;
  m.castShadow = false;
  return m;
}

// ───────────────────────── Аксессуары ─────────────────────────
function createHat(type, color) {
  const g = new THREE.Group();
  if (type === 'cap') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(color));
    const visor = box(1.2, 0.08, 0.7, mat(color), 0.03);
    visor.position.set(0, 0.02, 0.75);
    g.add(crown, visor);
    g.position.y = 0.38;
  } else if (type === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 32), mat(color));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.9, 32), mat(color));
    top.position.y = 0.48;
    g.add(brim, top);
    g.position.y = 0.6;
  } else if (type === 'crown') {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.35, 8, 1, true), mat('#FFD21F', { metalness: 0.6, roughness: 0.3, side: THREE.DoubleSide }));
    g.add(ring);
    for (let i = 0; i < 8; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), ring.material);
      const a = (i / 8) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.6, 0.3, Math.sin(a) * 0.6);
      g.add(spike);
    }
    g.position.y = 0.72;
  } else if (type === 'hood') {
    // капюшон: оболочка вокруг головы, спереди проём; козырёк выступает вперёд и затеняет лицо
    const m = mat(color, { side: THREE.DoubleSide });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.86, 1.5, 32, 1, true, Math.PI * 0.32, Math.PI * 1.36), m);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), m);
    top.scale.y = 0.55; top.position.y = 0.75;
    // рамка проёма (проём смотрит в +Z: θ=0 у CylinderGeometry — это +Z)
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.11, 8, 24, Math.PI * 1.1), m);
    brim.position.set(0, 0.2, 0.46); brim.rotation.set(-0.25, 0, -Math.PI * 0.05);
    g.add(shell, top, brim);
    g.position.y = 0.05;
  } else if (type === 'headphones') {
    const m = mat(color), m2 = mat('#222');
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.08, 8, 24, Math.PI), m);
    band.position.y = 0.1;
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 20), m2);
    cupL.rotation.z = Math.PI / 2; cupL.position.set(-0.72, 0.05, 0);
    const cupR = cupL.clone(); cupR.position.x = 0.72;
    g.add(band, cupL, cupR);
    g.position.y = 0.05;
  } else if (type === 'hair') {
    const top = box(1.3, 0.4, 1.3, mat(color), 0.15);
    const back = box(1.3, 0.9, 0.3, mat(color), 0.1);
    back.position.set(0, -0.35, -0.55);
    g.add(top, back);
    g.position.y = 0.55;
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Жилетка / куртка / плащ поверх торса: лицевая грань — текстура, остальные — цвет одежды. */
function createOverlay(kind, color, under) {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  if (kind === 'coat') {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 6; g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.35)'; for (const y of [60, 130, 200]) { g.beginPath(); g.arc(s / 2 + 18, y, 9, 0, Math.PI * 2); g.fill(); }
  } else {
    g.fillStyle = under; g.fillRect(0, 0, s, s);
    g.fillStyle = color;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(96, 0); g.lineTo(122, 120); g.lineTo(116, s); g.lineTo(0, s); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(s, 0); g.lineTo(160, 0); g.lineTo(134, 120); g.lineTo(140, s); g.lineTo(s, s); g.closePath(); g.fill();
    if (kind === 'vest') { g.fillStyle = '#fff'; g.fillRect(156, 70, 62, 34); g.fillStyle = '#c33'; g.fillRect(156, 70, 62, 9); }
    if (kind === 'jacket') { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(150, 150, 70, 8); g.fillRect(36, 150, 70, 8); }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const front = mat('#ffffff', { map: tex }), plain = mat(color);
  const m = new THREE.Mesh(new RoundedBoxGeometry(2.08, 2.06, 1.08, 3, 0.08), [plain, plain, plain, plain, front, plain]);
  m.castShadow = true;
  return m;
}

// ───────────────────────── R6-персонаж ─────────────────────────
/**
 * Создаёт R6-персонажа. Размеры в «studs»: торс 2×2×1, руки/ноги 1×2×1, голова ~1.25.
 * Персонаж смотрит в +Z — то есть прямо в камеру, стоящую на +Z. Спиной к камере: group.rotation.y = Math.PI.
 *
 * @param {object} o
 *  skin, shirt, pants — цвета; face — выражение; hat — 'cap'|'tophat'|'crown'|'hair'|null;
 *  hatColor; print — символ на футболке; name — ник над головой (string|null).
 * @returns {{group, root, joints, setFace, say, animate, name}}
 */
export function createR6Character(o = {}) {
  const {
    skin = COLORS.skin, shirt = COLORS.blue, pants = COLORS.green,
    face = 'smile', hat = null, hatColor = COLORS.black, print = null, name = null,
    sleeves = null,          // цвет длинных рукавов (кисть остаётся цвета кожи)
    vest = null,             // цвет жилетки поверх футболки (бейдж на груди)
    jacket = null,           // цвет расстёгнутой куртки поверх футболки (+ длинные рукава)
    coat = null,             // цвет длинного плаща до колен (дождевик); вместе с hat:'hood'
    height = 1,              // масштаб роста (1.15 — «высокий»)
    extras = [],             // доп. аксессуары, которые можно включать: ['headphones', …]
    extrasColor = '#E8E8E8',
  } = o;

  const group = new THREE.Group();   // позиционируйте и вращайте именно его
  const root = new THREE.Group();    // внутренний корень для прыжков/наклонов анимации
  group.add(root);

  const skinMat = mat(skin), pantsMat = mat(pants);
  const shirtMat = mat('#ffffff', { map: createShirtTexture(shirt, print) });

  // Ноги: шарнир в бедре (y=2)
  const hipL = new THREE.Group(); hipL.position.set(-0.5, 2, 0);
  const hipR = new THREE.Group(); hipR.position.set(0.5, 2, 0);
  const legL = box(0.98, 2, 0.98, pantsMat); legL.position.y = -1;
  const legR = box(0.98, 2, 0.98, pantsMat); legR.position.y = -1;
  hipL.add(legL); hipR.add(legR);

  // Торс: центр y=3
  const torso = box(2, 2, 1, shirtMat);
  // принт только спереди (+Z): грани BoxGeometry = +x, -x, +y, -y, +z, -z
  const plain = mat(shirt);
  torso.material = [plain, plain, plain, plain, shirtMat, plain];
  torso.position.y = 3;

  // Руки: шарнир в плече (y=3.75)
  const shL = new THREE.Group(); shL.position.set(-1.5, 3.75, 0);
  const shR = new THREE.Group(); shR.position.set(1.5, 3.75, 0);
  const armL = box(0.98, 2, 0.98, skinMat); armL.position.y = -0.75;
  const armR = box(0.98, 2, 0.98, skinMat); armR.position.y = -0.75;
  // рукава
  const sleeveL = box(1.02, 0.8, 1.02, mat(shirt)); sleeveL.position.y = 0.2; armL.add(sleeveL);
  const sleeveR = box(1.02, 0.8, 1.02, mat(shirt)); sleeveR.position.y = 0.2; armR.add(sleeveR);
  shL.add(armL); shR.add(armR);
  // кисти: группы на конце руки — сюда крепятся предметы (char.hold)
  const handL = new THREE.Group(); handL.position.y = -1.6; armL.add(handL);
  const handR = new THREE.Group(); handR.position.y = -1.6; armR.add(handR);
  const sleeveCol = sleeves || jacket || coat;
  if (sleeveCol) {
    for (const arm of [armL, armR]) {
      const sl = box(1.03, 1.55, 1.03, mat(sleeveCol)); sl.position.y = 0.2; arm.add(sl);
    }
  }

  // Шея + голова: шарнир y=4
  const neck = new THREE.Group(); neck.position.set(0, 4, 0);
  const headMat = skinMat.clone();   // отдельный материал головы: можно затенить лицо (капюшон), не трогая руки
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.2, 32), headMat);
  head.castShadow = true;
  head.position.y = 0.62;
  // скругление головы сверху/снизу
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2), headMat);
  capTop.scale.y = 0.25; capTop.position.y = 0.6;
  const capBot = capTop.clone(); capBot.rotation.x = Math.PI; capBot.position.y = -0.6;
  head.add(capTop, capBot);

  const faceMat = new THREE.MeshBasicMaterial({ map: createFaceTexture(face), transparent: true, depthWrite: false });
  // Лицо — изогнутая полоска по цилиндру, смотрит в +Z
  const faceMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.625, 0.625, 1.0, 32, 1, true, -0.85, 1.7),
    faceMat,
  );
  faceMesh.renderOrder = 2;
  head.add(faceMesh);

  if (hat) head.add(createHat(hat, hatColor));
  neck.add(head);

  root.add(hipL, hipR, torso, shL, shR, neck);

  // Одежда поверх торса (включается/выключается: char.parts.vest.visible = false)
  const parts = {};
  if (vest) { parts.vest = createOverlay('vest', vest, shirt); parts.vest.position.y = 3; root.add(parts.vest); }
  if (jacket) { parts.jacket = createOverlay('jacket', jacket, shirt); parts.jacket.position.y = 3; root.add(parts.jacket); }
  if (coat) {
    const c = new THREE.Group();
    const top = createOverlay('coat', coat, coat); top.position.y = 3; c.add(top);
    const skirt = box(2.16, 1.7, 1.16, mat(coat), 0.06); skirt.position.y = 1.2; c.add(skirt);
    parts.coat = c; root.add(c);
  }
  for (const ex of extras) {
    const acc = createHat(ex, extrasColor); head.add(acc); parts[ex] = acc;
  }
  if (height !== 1) group.scale.setScalar(height);

  // Ник над головой
  let nameTag = null;
  if (name) {
    nameTag = createTextSprite(name, { fontSize: 44, bg: null, color: '#ffffff', stroke: '#000000' });
    nameTag.position.set(0, 6.2, 0);
    nameTag.scale.multiplyScalar(0.9);
    group.add(nameTag);
  }

  // Чат-пузырь
  let bubble = null, bubbleText = null;
  const say = (text) => {
    if (text === bubbleText) return;
    if (bubble) { group.remove(bubble); bubble.material.map.dispose(); bubble.material.dispose(); bubble = null; }
    bubbleText = text;
    if (!text) return;
    bubble = createChatBubble(text);
    bubble.position.set(0, name ? 7.6 : 6.8, 0);
    group.add(bubble);
  };

  const joints = { root, hipL, hipR, shL, shR, neck, head, torso, armL, armR, handL, handR };
  const char = {
    group, root, joints, name, parts, faceMat, headMat,
    /** Вложить предмет в руку ('L'|'R'); obj позиционируется относительно кисти. null — убрать всё из руки. */
    hold: (obj, side = 'R') => {
      const h = side === 'L' ? handL : handR;
      if (obj === null) { while (h.children.length) h.remove(h.children[0]); return; }
      if (obj.parent !== h) h.add(obj);
    },
    /** Повернуть голову поверх позы (yaw — влево/вправо, pitch — вниз +). Вызывать ПОСЛЕ animate. */
    look: (yaw = 0, pitch = 0) => { neck.rotation.y += yaw; neck.rotation.x += pitch; },
    setFace: (expr) => { const tex = createFaceTexture(expr); if (faceMat.map !== tex) { faceMat.map = tex; faceMat.needsUpdate = true; } },
    say,
    animate: (anim, t, opts) => animate(char, anim, t, opts),
  };
  return char;
}

// ───────────────────────── Спрайты: текст и чат-пузырь ─────────────────────────
/** Текстовый спрайт (ник, заголовок в сцене). Поддерживает кириллицу и эмодзи. */
export function createTextSprite(text, { fontSize = 64, color = '#fff', stroke = '#000', bg = null, padding = 24 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `bold ${fontSize}px "Arial Black", Arial, sans-serif`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + padding * 2;
  const h = fontSize + padding * 2;
  c.width = w; c.height = h;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, w, h, 20); g.fill(); }
  if (stroke) { g.lineWidth = fontSize / 8; g.strokeStyle = stroke; g.strokeText(text, w / 2, h / 2); }
  g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 10;
  const k = 0.01;
  sp.scale.set(w * k, h * k, 1);
  return sp;
}

/** Белый чат-пузырь с хвостиком, текст переносится по словам (макс ~22 символа в строке). */
export function createChatBubble(text, { maxChars = 22, fontSize = 52 } = {}) {
  const words = String(text).split(/\s+/);
  const lines = []; let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line) { lines.push(line); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);

  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `bold ${fontSize}px Arial, sans-serif`;
  g.font = font;
  const pad = 30, lh = fontSize * 1.2, tail = 28;
  const tw = Math.max(...lines.map(l => g.measureText(l).width));
  const w = Math.ceil(tw + pad * 2), h = Math.ceil(lines.length * lh + pad * 2);
  c.width = w; c.height = h + tail;
  g.fillStyle = 'rgba(255,255,255,0.96)';
  roundRect(g, 0, 0, w, h, 26); g.fill();
  g.beginPath(); g.moveTo(w / 2 - 22, h - 1); g.lineTo(w / 2, h + tail); g.lineTo(w / 2 + 22, h - 1); g.fill();
  g.font = font; g.fillStyle = '#1B1B1B'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, w / 2, pad + lh * (i + 0.5)));

  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.renderOrder = 11;
  sp.center.set(0.5, 0);
  const k = 0.009;
  sp.scale.set(c.width * k, c.height * k, 1);
  return sp;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ───────────────────────── Анимации ─────────────────────────
// Поза — простой объект углов суставов: { hipL:[x,y,z], hipR, shL, shR, neck, rootPos:[x,y,z], rootRot:[x,y,z] }.
// poseOf() считает позу как чистую функцию от t, applyPose() ставит её на кости, blendPose() смешивает две позы —
// так делаются плавные переходы (сел → встал, стоит → присел под кассу) без рывков.
const JOINTS = ['hipL', 'hipR', 'shL', 'shR', 'neck'];
const zeroPose = () => ({ hipL: [0, 0, 0], hipR: [0, 0, 0], shL: [0, 0, 0], shR: [0, 0, 0], neck: [0, 0, 0], rootPos: [0, 0, 0], rootRot: [0, 0, 0] });
// детерминированная «дрожь» (без Math.random): сумма несоизмеримых синусов
const jitter = (t, k) => Math.sin(t * 37.1 + k * 1.7) * 0.6 + Math.sin(t * 53.3 + k * 4.1) * 0.4;

/**
 * Поза в момент t. anim — имя (см. список ниже), opts: { speed, t0, tremble (0..1), arm: 'L'|'R' }.
 * Зацикленные: idle walk run wave point cheer facepalm tpose dance sit stiffWalk carry crouch reach phone scan lean
 *   coverMouth checkWatch give lookAround hang headbob relax flail air
 * Одноразовые (нужен t0): jump (~0.9 с), fall (~0.8 с), throw (~0.6 с)
 */
export function poseOf(anim, t, opts = {}) {
  const { speed = 1, t0 = 0, tremble = 0 } = opts;
  const P = zeroPose(), T = (t - t0) * speed;
  const breathe = Math.sin(t * 2.2) * 0.03;
  switch (anim) {
    case 'idle':
      P.shL[2] = -0.05 - breathe; P.shR[2] = 0.05 + breathe;
      P.neck[1] = Math.sin(t * 0.7) * 0.08;
      break;
    case 'walk': {
      const s = Math.sin(T * 7);
      P.hipL[0] = s * 0.7; P.hipR[0] = -s * 0.7; P.shL[0] = -s * 0.7; P.shR[0] = s * 0.7;
      P.rootPos[1] = Math.abs(Math.cos(T * 7)) * 0.08;
      break;
    }
    case 'stiffWalk': { // «не сгибаются колени»: маленький мах прямыми ногами, руки по швам, раскачка корпуса
      const s = Math.sin(T * 4.2);
      P.hipL[0] = s * 0.28; P.hipR[0] = -s * 0.28;
      P.shL[2] = -0.04; P.shR[2] = 0.04;
      P.rootRot[2] = s * 0.07; P.rootPos[1] = Math.abs(s) * 0.05;
      break;
    }
    case 'run': {
      const s = Math.sin(T * 12);
      P.hipL[0] = s * 1.1; P.hipR[0] = -s * 1.1; P.shL[0] = -s * 1.2; P.shR[0] = s * 1.2;
      P.rootRot[0] = 0.12; P.rootPos[1] = Math.abs(Math.cos(T * 12)) * 0.25;
      break;
    }
    case 'wave':
      P.shR[2] = Math.PI * 0.85; P.shR[0] = Math.sin(T * 10) * 0.35;
      P.shL[2] = -0.05 - breathe; P.neck[2] = Math.sin(T * 5) * 0.06;
      break;
    case 'point':
      P.shR[0] = -Math.PI / 2; P.shL[2] = -0.05;
      break;
    case 'cheer': {
      P.shL[2] = -Math.PI * 0.85; P.shR[2] = Math.PI * 0.85;
      P.shL[0] = P.shR[0] = Math.sin(T * 8) * 0.2; P.rootPos[1] = Math.abs(Math.sin(T * 8)) * 0.6;
      break;
    }
    case 'facepalm':
      P.shR[0] = -Math.PI * 0.75; P.shR[2] = -0.5; P.neck[0] = 0.35; P.neck[1] = Math.sin(T * 3) * 0.12;
      break;
    case 'tpose':
      P.shL[2] = -Math.PI / 2; P.shR[2] = Math.PI / 2;
      break;
    case 'dance': {
      const s = Math.sin(T * 6), c2 = Math.cos(T * 6);
      P.rootRot[1] = s * 0.35; P.rootPos[1] = Math.abs(c2) * 0.35;
      P.shL[2] = -1.2 - s * 0.6; P.shR[2] = 1.2 - s * 0.6; P.shL[0] = P.shR[0] = c2 * 0.4;
      P.hipL[0] = s > 0 ? -s * 0.6 : 0; P.hipR[0] = s < 0 ? s * 0.6 : 0; P.neck[2] = c2 * 0.15;
      break;
    }
    case 'headbob': // кивает под музыку (сидя/стоя)
      P.neck[0] = Math.max(0, Math.sin(T * 7.5)) * 0.22; P.shL[2] = -0.05; P.shR[2] = 0.05;
      P.rootPos[1] = Math.max(0, Math.sin(T * 7.5)) * 0.04;
      break;
    case 'sit':
      P.hipL[0] = P.hipR[0] = -Math.PI / 2; P.rootPos[1] = -1; P.shL[0] = P.shR[0] = -0.6;
      break;
    case 'relax': // сидит, развалившись, телефон в правой руке у лица
      P.hipL[0] = P.hipR[0] = -Math.PI / 2 + 0.25; P.rootPos[1] = -1; P.rootRot[0] = -0.2;
      P.shR[0] = -1.25; P.shR[2] = -0.35; P.shL[0] = -0.4; P.neck[0] = 0.32;
      break;
    case 'phone': // стоя смотрит в телефон в правой руке
      P.shR[0] = -1.15; P.shR[2] = -0.35; P.shL[2] = -0.05; P.neck[0] = 0.35;
      break;
    case 'crouch': { // сжался в комок: колени к груди (под прилавком)
      // корень вращается вокруг стоп, поэтому опускаем на 1.75 и наклоняем вперёд: бёдра на полу, макушка ≈ 3 studs
      P.hipL[0] = P.hipR[0] = -2.6; P.rootPos[1] = -1.75; P.rootRot[0] = 0.5;
      P.shL[0] = P.shR[0] = -1.0; P.shL[2] = 0.3; P.shR[2] = -0.3; P.neck[0] = -0.35;
      break;
    }
    case 'carry': // несёт перед собой (башню коробок) — обе руки вперёд
      P.shL[0] = P.shR[0] = -1.45; P.shL[2] = 0.06; P.shR[2] = -0.06; P.neck[0] = -0.05;
      { const s = Math.sin(T * 4.2); P.hipL[0] = s * 0.28; P.hipR[0] = -s * 0.28; P.rootRot[2] = s * 0.05; }
      break;
    case 'reach': // тянется рукой вперёд (к ручке двери)
      P.shR[0] = -1.35; P.shR[2] = 0.08; P.shL[2] = -0.08; P.rootRot[0] = 0.08;
      break;
    case 'scan': { // пробивает товар: обе руки на прилавке, правая ходит туда-сюда
      P.shL[0] = -1.0; P.shR[0] = -1.05; P.shR[1] = Math.sin(T * 5) * 0.3 - 0.1; P.shL[2] = 0.2;
      P.neck[0] = 0.45;
      break;
    }
    case 'lean': // навис над прилавком
      P.rootRot[0] = 0.32; P.shL[0] = P.shR[0] = -1.15; P.neck[0] = -0.3; P.rootPos[2] = -0.2;
      break;
    case 'coverMouth': // зажал рот обеими руками
      P.shL[0] = P.shR[0] = -2.45; P.shL[2] = 0.55; P.shR[2] = -0.55; P.neck[0] = 0.1;
      break;
    case 'checkWatch': // смотрит на часы на левой руке
      P.shL[0] = -1.45; P.shL[1] = 0.9; P.shL[2] = 0.25; P.neck[0] = 0.4; P.neck[1] = 0.25; P.shR[2] = 0.05;
      break;
    case 'give': // протягивает что-то правой рукой
      P.shR[0] = -1.25; P.shR[2] = -0.1; P.shL[2] = -0.05; P.neck[0] = 0.1;
      break;
    case 'hang': // вешает что-то: правая рука вверх-вперёд
      P.shR[0] = -2.5; P.shR[2] = -0.15; P.neck[0] = -0.25;
      break;
    case 'lookAround':
      P.shL[2] = -0.05; P.shR[2] = 0.05; P.neck[1] = Math.sin(T * 1.6) * 0.9;
      break;
    case 'flail': { // машет руками в панике
      const s = Math.sin(T * 14), c = Math.cos(T * 11);
      P.shL[2] = -2.2 - s * 0.5; P.shR[2] = 2.2 + c * 0.5; P.hipL[0] = s * 0.6; P.hipR[0] = -s * 0.6;
      break;
    }
    case 'air': // поза в полёте/прыжке (корень не двигаем — траекторию задаёт group)
      P.shL[2] = -0.9; P.shR[2] = 0.9; P.hipL[0] = -0.45; P.hipR[0] = 0.3;
      break;
    case 'jump': {
      const d = 0.9, p = clamp(T / d), up = p > 0 && p < 1 ? 1 : 0;
      P.rootPos[1] = 4 * p * (1 - p) * 3.2;
      P.shL[2] = -0.4 * up - 0.05; P.shR[2] = 0.4 * up + 0.05; P.hipL[0] = -0.25 * up; P.hipR[0] = 0.2 * up;
      break;
    }
    case 'throw': { // замах назад и бросок вперёд правой рукой за ~0.6 с
      const p = clamp(T / 0.6);
      const k = p < 0.45 ? -ease.out(p / 0.45) : -1 + 2.4 * ease.out((p - 0.45) / 0.55);
      P.shR[0] = -1.4 - k * 1.2; P.rootRot[1] = -0.4 * k; P.shL[0] = -0.6; P.rootRot[0] = 0.1 * Math.max(0, k);
      break;
    }
    case 'fall': {
      const p = ease.bounce(clamp(T / 0.8));
      P.rootRot[0] = -p * Math.PI / 2; P.rootPos[1] = p * 0.5; P.shL[2] = -0.6 * p; P.shR[2] = 0.6 * p;
      break;
    }
    default: break;
  }
  if (tremble) { // дрожь от страха (детерминированная)
    const a = tremble * 0.06;
    P.shL[0] += jitter(t, 1) * a; P.shR[0] += jitter(t, 2) * a; P.neck[2] += jitter(t, 3) * a * 0.6;
    P.rootPos[0] += jitter(t, 4) * a * 0.3;
  }
  return P;
}

/** Смешать две позы: w=0 → a, w=1 → b. */
export function blendPose(a, b, w) {
  const P = zeroPose();
  for (const k of Object.keys(P)) for (let i = 0; i < 3; i++) P[k][i] = lerp(a[k][i], b[k][i], w);
  return P;
}

/** Поставить позу на кости персонажа (перезаписывает все суставы — состояние не копится между кадрами). */
export function applyPose(char, P) {
  const j = char.joints;
  for (const k of JOINTS) j[k].rotation.set(P[k][0], P[k][1], P[k][2]);
  j.root.position.set(...P.rootPos); j.root.rotation.set(...P.rootRot);
}

/**
 * Постоянное процедурное дыхание поверх любой позы (~16 вдохов в минуту): грудь расширяется, плечи и голова чуть
 * поднимаются, руки отходят от корпуса. Вызывается из animate/transition автоматически; сила — opts.breath или
 * char.breath (по умолчанию 1; 0 — выкл., 2 — тяжёлое дыхание после бега/испуга). Фаза своя у каждого персонажа.
 */
export function breathe(char, t, amp = 1) {
  const j = char.joints;
  if (char._breathPhase === undefined) char._breathPhase = hash(String(char.name || '').length * 7.13 + (char.group.id || 0) * 0.37) * Math.PI * 2;
  const rate = 0.26 + 0.12 * Math.max(0, amp - 1);
  const b = Math.sin(t * Math.PI * 2 * rate + char._breathPhase) * amp;
  j.shL.position.y = 3.75 + 0.03 * b; j.shR.position.y = 3.75 + 0.03 * b; j.neck.position.y = 4 + 0.025 * b;
  j.torso.scale.set(1 + 0.008 * b, 1 + 0.01 * b, 1 + 0.03 * b);
  j.shL.rotation.z -= 0.025 * b; j.shR.rotation.z += 0.025 * b;
  j.neck.rotation.x -= 0.015 * b;
}

/** animate(char, 'walk', t, opts) — поставить позу (+ дыхание). */
export function animate(char, anim, t, opts = {}) { applyPose(char, poseOf(anim, t, opts)); breathe(char, t, opts.breath ?? char.breath ?? 1); }

/**
 * Переход между позами: от позы A к позе B за [start, end].
 *   RIG.transition(bob, t, 10, 10.4, 'idle', 'crouch')            // встал → присел
 *   RIG.transition(bob, t, 10, 10.4, ['walk', {speed:2}], 'idle')  // с опциями
 */
export function transition(char, t, start, end, a, b, fn = ease.inOut) {
  const [an, ao] = Array.isArray(a) ? a : [a, {}];
  const [bn, bo] = Array.isArray(b) ? b : [b, {}];
  applyPose(char, blendPose(poseOf(an, t, ao), poseOf(bn, t, bo), progress(t, start, end, fn)));
  breathe(char, t, char.breath ?? 1);
}

/**
 * Пружинный поворот головы по ключам (вместо линейного): keys = [[t, yaw, pitch], …]. Вызывать ПОСЛЕ animate.
 * Голова «доезжает» с лёгким перелётом, как spring() в Remotion.
 */
export function lookSpring(char, t, keys, config = { damping: 12, stiffness: 120 }) {
  const v = springValue(t, keys.map(([k, y, p = 0]) => [k, [y, p]]), config);
  char.look(v[0], v[1]);
}

/** Смена эмоции с «подпрыгиванием» головы: times = моменты смены лица (tl.face). Вызывать ПОСЛЕ animate. */
export function emotionPop(char, t, times, { amount = 0.09 } = {}) {
  let k = 0;
  for (const t0 of times) if (t >= t0 && t < t0 + 1.2) k += (1 - springRaw(t, t0, { damping: 9, stiffness: 260 })) * amount;
  char.joints.head.scale.set(1 - k * 0.5, 1 + k, 1 - k * 0.5);
}

// Пружина (как spring() в Remotion) — та же формула, что FX.spring; здесь, чтобы риг не зависел от fx.js
function springRaw(t, t0, { damping = 10, mass = 1, stiffness = 100 } = {}) {
  const x = t - t0; if (x <= 0) return 0;
  const w0 = Math.sqrt(stiffness / mass), z = damping / (2 * Math.sqrt(stiffness * mass));
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * x) * (Math.cos(wd * x) + (z * w0 / wd) * Math.sin(wd * x)); }
  return 1 - Math.exp(-w0 * x) * (1 + w0 * x);
}
export { springRaw as spring };
/** Значение по ключам [[t, value|array], …] с пружинным переходом к каждому следующему ключу. */
export function springValue(t, keys, config = {}) {
  let i = 0; while (i + 1 < keys.length && t >= keys[i + 1][0]) i++;
  const cur = keys[i][1]; if (i === 0) return cur;
  const prev = springValue(keys[i][0], keys.slice(0, i), config), k = springRaw(t, keys[i][0], config);
  return Array.isArray(cur) ? cur.map((v, j) => prev[j] + (v - prev[j]) * k) : prev + (cur - prev) * k;
}

/**
 * Прыжок/перелёт по дуге: group летит из from {x,y,z} в to за dur с высотой height; поза 'air' в полёте.
 * Возвращает прогресс 0..1.
 */
export function hop(char, t, t0, from, to, { dur = 0.8, height = 2.5, face = true } = {}) {
  const p = clamp((t - t0) / dur);
  char.group.position.set(lerp(from.x, to.x, p), lerp(from.y ?? 0, to.y ?? 0, p) + 4 * height * p * (1 - p), lerp(from.z, to.z, p));
  if (face && (to.x !== from.x || to.z !== from.z)) char.group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
  animate(char, p > 0 && p < 1 ? 'air' : 'idle', t);
  return p;
}

/** Развернуть персонажа лицом к точке (x, z). */
export function faceTo(char, x, z) {
  char.group.rotation.y = Math.atan2(x - char.group.position.x, z - char.group.position.z);
}

/** Моргание: возвращает true в короткие моменты моргания (каждые ~period с, со сдвигом phase). */
export const blinkAt = (t, period = 3.7, phase = 0) => ((t + phase) % period) < 0.12;

/** Плавно переместить персонажа по прямой из from в to (Vector3-подобные {x,z}) за [start,end]; разворачивает лицом по ходу. */
export function moveAlong(char, t, start, end, from, to, fn = ease.inOut) {
  const p = progress(t, start, end, fn);
  char.group.position.x = lerp(from.x, to.x, p);
  char.group.position.z = lerp(from.z, to.z, p);
  if (t >= start && t <= end) {
    // персонаж смотрит в +Z локально → угол для направления движения
    char.group.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
  }
  return p;
}

// ───────────────────────── Таймлайн ─────────────────────────
/**
 * Простой таймлайн: список событий [start, end) с колбэком (localT, p) → void.
 * Детерминированный: update(t) можно вызывать в любом порядке (render.mjs прыгает по кадрам).
 *
 *   const tl = new Timeline();
 *   tl.at(0, 3, (lt) => bob.animate('walk', lt));
 *   tl.say(bob, 1, 3, 'Привет!');
 *   tl.update(t);
 */
export class Timeline {
  constructor() { this.tracks = []; this.speech = []; }
  at(start, end, fn) { this.tracks.push({ start, end, fn }); return this; }
  /** Реплика в чат-пузыре на отрезке [start, end). */
  say(char, start, end, text) { this.speech.push({ char, start, end, text }); return this; }
  /** Лицо на отрезке [start, end). */
  face(char, start, end, expr) {
    return this.at(start, end, () => char.setFace(expr));
  }
  get duration() {
    return Math.max(0, ...this.tracks.map(x => x.end), ...this.speech.map(x => x.end));
  }
  update(t) {
    for (const tr of this.tracks) {
      if (t >= tr.start && t < tr.end) tr.fn(t - tr.start, (t - tr.start) / (tr.end - tr.start), t);
    }
    const chars = new Set(this.speech.map(s => s.char));
    for (const c of chars) {
      const line = this.speech.find(s => s.char === c && t >= s.start && t < s.end);
      c.say(line ? line.text : null);
    }
  }
}

// ───────────────────────── Окружение ─────────────────────────
/**
 * Свет + небо + туман в стиле «игровой» сцены. Возвращает { sun, hemi, fill, rim }.
 * Стандарт: никакого плоского яркого ambient — слабый hemi + солнце с мягкими тенями + заполняющий + контровой.
 * Для настроений по сюжету (спокойно / напряжение / кульминация / темнота / рассвет) — createMoodRig + MOODS из fx.js.
 */
export function setupEnvironment(scene, { sky = COLORS.sky, fog = true } = {}) {
  scene.background = new THREE.Color(sky);
  if (fog) scene.fog = new THREE.FogExp2(sky, 0.0035);   // экспоненциальный туман — глубина кадра
  const hemi = new THREE.HemisphereLight('#e8f0ff', '#5a6a4a', 0.55);
  const sun = new THREE.DirectionalLight('#fff3e0', 2.4);
  sun.position.set(30, 50, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.near = 1; sc.far = 150;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.45); fill.position.set(-30, 18, 25);      // без теней
  const rim = new THREE.DirectionalLight('#ffffff', 0.7); rim.position.set(-10, 25, -45);         // контровой — отделяет силуэты от фона
  scene.add(hemi, sun, fill, rim);
  return { sun, hemi, fill, rim };
}

/** Блочное дерево. */
export function createTree({ height = 6, color = COLORS.grass } = {}) {
  const g = new THREE.Group();
  const trunk = createBlock({ w: 1, h: height, d: 1, color: COLORS.wood, studs: false });
  trunk.position.y = height / 2;
  const leaves = createBlock({ w: 5, h: 4, d: 5, color, studs: true });
  leaves.position.y = height + 1.5;
  g.add(trunk, leaves);
  return g;
}

// ───────────────────────── Пропсы общего назначения ─────────────────────────
/**
 * Плоскость с текстом/рисунком из canvas (вывеска, табличка, листок, экран).
 * draw(g, W, H) — свой рисунок; или text + опции. Размер в studs: w × h. Возвращает Mesh (лицо смотрит в +Z).
 */
export function createLabel({ w = 4, h = 1, text = '', bg = '#fff', color = '#111', font = 'bold 120px Arial, sans-serif',
  px = 256, draw = null, emissive = false, doubleSide = false, pad = 0.1 } = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(px * w / h); c.height = px;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  if (draw) draw(g, c.width, c.height);
  else if (text) {
    // текст всегда вписывается: перенос по словам + уменьшение шрифта, отступ pad от краёв (доля меньшей стороны)
    const m = /^(.*?)(\d+)px\s+(.+)$/.exec(font) || [null, 'bold ', '120', 'Arial, sans-serif'];
    const p = Math.round(Math.min(c.width, c.height) * pad);
    fitText(g, text, p, p, c.width - 2 * p, c.height - 2 * p, { color, weight: m[1].trim() || 'normal', family: m[3], max: +m[2] });
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const material = emissive
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: !bg, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide, toneMapped: false })
    : new THREE.MeshStandardMaterial({ map: tex, transparent: !bg, roughness: 0.7, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.receiveShadow = true;
  m.userData.canvas = c; m.userData.redraw = (fn) => { fn(g, c.width, c.height); tex.needsUpdate = true; };
  return m;
}

/**
 * Вписать текст в прямоугольник canvas (x, y, w, h): перенос по словам ('\n' — принудительный),
 * шрифт уменьшается от max до min, пока всё не влезет по ширине и высоте. Возвращает итоговый размер шрифта.
 * Используй для ВСЕХ надписей на 3D-пропсах (этикетки, таблички, экраны, записки) — текст не обрежется и не налезет.
 */
export function fitText(g, text, x, y, w, h, { family = 'Arial, sans-serif', weight = 'bold', max = 120, min = 10, lineHeight = 1.12,
  color = '#111', align = 'center', valign = 'middle', stroke = null, strokeWidth = 0.12 } = {}) {
  const wrap = (size) => {
    g.font = `${weight} ${size}px ${family}`;
    const lines = [];
    for (const para of String(text).split('\n')) {
      let cur = '';
      for (const word of para.split(/\s+/)) {
        const tryL = cur ? cur + ' ' + word : word;
        if (g.measureText(tryL).width <= w || !cur) cur = tryL; else { lines.push(cur); cur = word; }
      }
      lines.push(cur);
    }
    return lines;
  };
  let size = max, lines = wrap(size);
  while (size > min && (lines.length * size * lineHeight > h || lines.some(l => g.measureText(l).width > w))) { size = Math.max(min, Math.floor(size * 0.92)); lines = wrap(size); }
  g.textAlign = align; g.textBaseline = 'middle';
  const total = lines.length * size * lineHeight;
  let cy = valign === 'top' ? y + size * lineHeight / 2 : valign === 'bottom' ? y + h - total + size * lineHeight / 2 : y + (h - total) / 2 + size * lineHeight / 2;
  const cx = align === 'left' ? x : align === 'right' ? x + w : x + w / 2;
  for (const l of lines) {
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * strokeWidth; g.strokeStyle = stroke; g.strokeText(l, cx, cy + size * 0.04); }
    g.fillStyle = color; g.fillText(l, cx, cy + size * 0.04);
    cy += size * lineHeight;
  }
  return size;
}

/**
 * Процедурная текстура (детерминированная, без файлов) — чтобы не было стерильных однотонных поверхностей.
 * kind: 'tile' | 'wood' | 'asphalt' | 'brick' | 'concrete' | 'linoleum'. repeat — повтор на поверхности [u, v].
 * Возвращает CanvasTexture; tex.userData.roughness — рекомендованная шероховатость материала (плитка с лёгким глянцем ≈ 0.35).
 *   floor.material = new THREE.MeshStandardMaterial({ map: proceduralTexture('tile', { repeat: [12, 8] }), roughness: 0.35 });
 */
export function proceduralTexture(kind = 'tile', { size = 512, repeat = [1, 1], seed = 1, base = null, accent = null } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  let k = seed * 9301 + 49297;
  const rnd = () => { k = (k * 1103515245 + 12345) % 2147483648; return k / 2147483648; };
  const speck = (n, cols, rmax, a) => { for (let i = 0; i < n; i++) { g.globalAlpha = a * (0.4 + rnd() * 0.6); g.fillStyle = cols[Math.floor(rnd() * cols.length)];
    g.beginPath(); g.arc(rnd() * size, rnd() * size, 0.5 + rnd() * rmax, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; };
  let rough = 0.8;
  if (kind === 'tile') {
    const n = 4, s = size / n; rough = 0.35;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 0.94 + rnd() * 0.06; g.fillStyle = base || '#e9e6df'; g.fillRect(i * s, j * s, s, s);
      g.fillStyle = `rgba(0,0,0,${(1 - v) * 1.2})`; g.fillRect(i * s, j * s, s, s);
      const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s); gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(i * s, j * s, s, s);
    }
    speck(900, ['#8a8478', '#b8b2a6'], 1.2, 0.25);
    g.strokeStyle = accent || '#9d978c'; g.lineWidth = size / 128;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, size); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(size, i * s); g.stroke(); }
  } else if (kind === 'wood') {
    rough = 0.6; const planks = 4, s = size / planks;
    for (let i = 0; i < planks; i++) {
      const tone = 0.85 + rnd() * 0.3; g.fillStyle = base || '#8a5a32'; g.fillRect(0, i * s, size, s);
      g.fillStyle = `rgba(${tone > 1 ? '255,230,200' : '0,0,0'},${Math.abs(1 - tone) * 0.6})`; g.fillRect(0, i * s, size, s);
      for (let l = 0; l < 14; l++) { g.strokeStyle = `rgba(40,20,5,${0.08 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 2; const y = i * s + rnd() * s, a = rnd() * 6;
        g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= size; x += 16) g.lineTo(x, y + Math.sin(x / 40 + a) * 3); g.stroke(); }
      g.fillStyle = 'rgba(30,15,5,.55)'; g.fillRect(0, i * s, size, size / 170);
      g.fillRect(((i * 0.37 + rnd()) % 1) * size, i * s, size / 170, s);
    }
  } else if (kind === 'asphalt') {
    rough = 0.95; g.fillStyle = base || '#3a3c40'; g.fillRect(0, 0, size, size);
    speck(5000, ['#2a2c2f', '#55575b', '#6b6d70', '#1f2022'], 1.6, 0.6);
    g.strokeStyle = 'rgba(15,15,18,.6)'; g.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { g.beginPath(); let x = rnd() * size, y = rnd() * size; g.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.3) * 50; g.lineTo(x, y); } g.stroke(); }
  } else if (kind === 'brick') {
    rough = 0.9; g.fillStyle = accent || '#bdb3a4'; g.fillRect(0, 0, size, size);
    const rows = 8, bh = size / rows, bw = size / 4;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 5; i++) {
      const x = i * bw + (r % 2) * bw / 2, t = 0.8 + rnd() * 0.35;
      g.fillStyle = base || '#9c4a32'; g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
      g.fillStyle = `rgba(${t > 1 ? '255,200,170' : '0,0,0'},${Math.abs(1 - t) * 0.7})`; g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
    }
    speck(1500, ['#5a2a1c', '#c87a5a'], 1.3, 0.3);
  } else if (kind === 'concrete') {
    rough = 0.9; g.fillStyle = base || '#9a9a96'; g.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) { const r = 20 + rnd() * 90;
      g.globalAlpha = 0.06; g.fillStyle = rnd() < 0.5 ? '#6f6f6b' : '#c0c0ba'; g.beginPath(); g.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1; speck(2500, ['#7a7a76', '#b5b5b0'], 1, 0.35);
  } else if (kind === 'linoleum') {
    rough = 0.45; g.fillStyle = base || '#c8c2b0'; g.fillRect(0, 0, size, size);
    speck(3000, ['#a8a290', '#e0dac8', accent || '#7d9a8c'], 2.2, 0.35);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); tex.anisotropy = 8;
  tex.userData.roughness = rough;
  return tex;
}

/** Прозрачность для всего объекта (0 — скрыт). Материалы клонируются при первом вызове, чтобы не задеть соседей. */
export function setOpacity(obj, a) {
  obj.visible = a > 0.005;
  obj.traverse(o => {
    if (!o.material) return;
    if (!o.userData._ownMat) { o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); o.userData._ownMat = true; }
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m.transparent = a < 1; m.opacity = a; }
  });
}

/** Детерминированное «случайное» число 0..1 из целого seed (для разброса декора без Math.random). */
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/**
 * Взрыв частиц (искры, брызги, конфетти). burst.update(t, t0) — чистая функция от времени.
 */
export function createBurst({ count = 24, color = '#FFC23D', size = 0.25, speed = 6, gravity = 12, life = 1, spread = 1, up = 0.6, emissive = true } = {}) {
  const g = new THREE.Group();
  const m = emissive ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) : mat(color);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const dirs = [];
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geo, m); g.add(mesh);
    const a = i * 2.39996, e = (hash(i) * 2 - 1) * spread;
    const v = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - e * e * 0.5), up + hash(i + 50) * 0.8, Math.sin(a) * Math.sqrt(1 - e * e * 0.5));
    dirs.push(v.multiplyScalar(speed * (0.5 + hash(i + 99) * 0.7)));
  }
  g.visible = false;
  g.update = (t, t0) => {
    const lt = t - t0;
    g.visible = lt >= 0 && lt < life;
    if (!g.visible) return;
    g.children.forEach((mesh, i) => {
      const d = dirs[i];
      mesh.position.set(d.x * lt, d.y * lt - gravity * lt * lt / 2, d.z * lt);
      mesh.scale.setScalar(size * (1 - lt / life));
      mesh.rotation.set(lt * 7 + i, lt * 5, 0);
    });
  };
  return g;
}

/** Блочная машина (смотрит в +Z). car.update(t, speed) крутит колёса; фары — car.userData.lights. */
export function createCar({ color = '#3B5BA5', lights = true } = {}) {
  const g = new THREE.Group();
  const body = box(4, 1.3, 8, mat(color), 0.25); body.position.y = 1.35;
  const cabin = box(3.6, 1.2, 4.2, mat(color), 0.25); cabin.position.set(0, 2.55, -0.6);
  const glassM = mat('#1d2b3a', { roughness: 0.15, metalness: 0.3 });
  const ws = box(3.4, 1.0, 0.1, glassM, 0.02); ws.position.set(0, 2.55, 1.52); ws.rotation.x = -0.25;
  const bw = ws.clone(); bw.position.z = -2.72; bw.rotation.x = 0.25;
  const sideL = box(0.08, 0.85, 3.6, glassM, 0.02); sideL.position.set(-1.81, 2.6, -0.6);
  const sideR = sideL.clone(); sideR.position.x = 1.81;
  g.add(body, cabin, ws, bw, sideL, sideR);
  const wheels = [];
  for (const [x, z] of [[-1.9, 2.6], [1.9, 2.6], [-1.9, -2.6], [1.9, -2.6]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.6, 20), mat('#151515'));
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.75, z); w.castShadow = true; g.add(w); wheels.push(w);
  }
  const headM = new THREE.MeshBasicMaterial({ color: '#FFF6D0', toneMapped: false });
  const tailM = new THREE.MeshBasicMaterial({ color: '#FF2A2A', toneMapped: false });
  for (const x of [-1.3, 1.3]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.1), headM); h.position.set(x, 1.5, 4.01); g.add(h);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 0.1), tailM); tl.position.set(x, 1.5, -4.01); g.add(tl);
  }
  g.userData.lights = [];
  if (lights) {
    const sp = new THREE.SpotLight('#FFF1C9', 60, 40, 0.5, 0.6, 1.2); sp.position.set(0, 1.6, 4); sp.target.position.set(0, 0, 14);
    g.add(sp, sp.target); g.userData.lights.push(sp);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.update = (dist) => { for (const w of wheels) w.rotation.x = dist / 0.75; };
  return g;
}

/** Фонарный столб; lamp.setOn(0..1) — яркость (для мигания). */
export function createLampPost({ height = 9, color = '#FFD98A', intensity = 120 } = {}) {
  const g = new THREE.Group();
  const pole = box(0.4, height, 0.4, mat('#3a3f45'), 0.05); pole.position.y = height / 2;
  const arm = box(2.2, 0.3, 0.3, mat('#3a3f45'), 0.05); arm.position.set(1, height - 0.2, 0);
  const headM = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 0.7), headM); head.position.set(1.8, height - 0.45, 0);
  const light = new THREE.SpotLight(color, intensity, 30, 0.85, 0.6, 1.3);
  light.position.set(1.8, height - 0.6, 0); light.target.position.set(1.8, 0, 0);
  g.add(pole, arm, head, light, light.target);
  pole.castShadow = true;
  g.setOn = (k) => { light.intensity = intensity * k; headM.color.set(color).multiplyScalar(0.15 + 0.85 * k); };
  g.userData.light = light;
  return g;
}
