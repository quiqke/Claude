// Карта: рельеф, река, мосты, маршруты через броды/мосты.

export const HALF = 120;          // игровая область: [-120, 120]
export const BOUND = 115;         // юниты не выходят за эту границу
export const EXT = 200;           // рельеф генерируется на [-EXT, EXT]
export const WATER_Y = 0;
export const RIVER_HW = 7;        // полуширина воды

export const PLAYER_BASE = { x: -22, z: 76 };
export const ENEMY_BASE = { x: 30, z: -78 };

// ---------- шум ----------
let SEED = 1648;
function hash2(i: number, j: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(SEED, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}
function vnoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x: number, y: number, oct = 5): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += vnoise(x * f + i * 17.3, y * f - i * 9.1) * a;
    n += a; a *= 0.5; f *= 2.03;
  }
  return s / n;
}
export function noise2(x: number, y: number) { return vnoise(x, y); }

// детерминированный ГПСЧ
let rs = 12345;
export function rand(): number {
  rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0;
  return rs / 4294967296;
}
export function randRange(a: number, b: number) { return a + (b - a) * rand(); }

// ---------- река ----------
export function riverZ(x: number): number {
  return 9 * Math.sin(x * 0.022 + 0.4) + 4 * Math.sin(x * 0.057 + 1.7) - 2;
}

export interface Bridge { x: number; z: number; halfW: number; halfL: number; deckY: number }
export const BRIDGES: Bridge[] = [-56, 52].map((x) => ({ x, z: riverZ(x), halfW: 3.2, halfL: RIVER_HW + 4.5, deckY: 1.55 }));

export function side(x: number, z: number): number { return z > riverZ(x) ? 1 : -1; }

export function onBridge(x: number, z: number, pad = 0): Bridge | null {
  for (const b of BRIDGES) if (Math.abs(x - b.x) < b.halfW + pad && Math.abs(z - b.z) < b.halfL + pad) return b;
  return null;
}
export function inWater(x: number, z: number, pad = 0.6): boolean {
  return Math.abs(z - riverZ(x)) < RIVER_HW + pad;
}

/** Маршрут с учётом реки: если цель на другом берегу — через ближайший мост. */
export function route(fx: number, fz: number, tx: number, tz: number, prefer?: Bridge | null): { x: number; z: number }[] {
  const st = side(tx, tz);
  const ob = onBridge(fx, fz, 1);
  if (ob) {
    return [{ x: ob.x, z: ob.z + st * (ob.halfL + 1.2) }, { x: tx, z: tz }];
  }
  const sf = side(fx, fz);
  if (sf === st) return [{ x: tx, z: tz }];
  let best: Bridge = BRIDGES[0], bd = Infinity;
  for (const b of prefer ? [prefer] : BRIDGES) {
    const ex = b.x, ez1 = b.z + sf * (b.halfL + 1.2), ez2 = b.z - sf * (b.halfL + 1.2);
    const d = Math.hypot(fx - ex, fz - ez1) + Math.hypot(tx - ex, tz - ez2);
    if (d < bd) { bd = d; best = b; }
  }
  return [
    { x: best.x, z: best.z + sf * (best.halfL + 1.2) },
    { x: best.x, z: best.z - sf * (best.halfL + 1.2) },
    { x: tx, z: tz },
  ];
}

/** Мост, через который выгоднее вести отряд из (fx,fz) в (tx,tz), или null — если река не мешает. */
export function bestBridge(fx: number, fz: number, tx: number, tz: number): Bridge | null {
  const sf = side(fx, fz), st = side(tx, tz);
  if (sf === st) return null;
  let best: Bridge | null = null, bd = Infinity;
  for (const b of BRIDGES) {
    const d = Math.hypot(fx - b.x, fz - (b.z + sf * b.halfL)) + Math.hypot(tx - b.x, tz - (b.z - sf * b.halfL));
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/** Если точка в реке (не на мосту) — сдвинуть к ближайшему берегу. */
export function fixTarget(x: number, z: number): { x: number; z: number } {
  x = Math.max(-BOUND, Math.min(BOUND, x));
  z = Math.max(-BOUND, Math.min(BOUND, z));
  if (onBridge(x, z)) return { x, z };
  const rz = riverZ(x);
  if (Math.abs(z - rz) < RIVER_HW + 1.2) z = rz + Math.sign(z - rz || 1) * (RIVER_HW + 1.3);
  return { x, z };
}

// ---------- дороги ----------
export const ROADS: { x: number; z: number }[][] = [];
for (const b of BRIDGES) {
  ROADS.push([
    { x: PLAYER_BASE.x, z: PLAYER_BASE.z },
    { x: (PLAYER_BASE.x + b.x) / 2 + 6, z: (PLAYER_BASE.z + b.z + b.halfL) / 2 + 4 },
    { x: b.x, z: b.z + b.halfL + 6 },
    { x: b.x, z: b.z - b.halfL - 6 },
    { x: (ENEMY_BASE.x + b.x) / 2 - 6, z: (ENEMY_BASE.z + b.z - b.halfL) / 2 - 4 },
    { x: ENEMY_BASE.x, z: ENEMY_BASE.z },
  ]);
}
function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function roadDist(x: number, z: number): number {
  let d = Infinity;
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, segDist(x, z, r[i].x, r[i].z, r[i + 1].x, r[i + 1].z));
  return d;
}

// ---------- месторождения ----------
export interface MineSpot { x: number; z: number; type: 'gold' | 'iron' }
export const MINE_SPOTS: MineSpot[] = [
  { x: 26, z: 50, type: 'gold' },
  { x: -68, z: 42, type: 'iron' },
  { x: -6, z: 30, type: 'gold' },
  { x: 76, z: 34, type: 'iron' },
  { x: -18, z: -56, type: 'gold' },
  { x: 76, z: -48, type: 'iron' },
  { x: 12, z: -32, type: 'iron' },
  { x: -82, z: -38, type: 'gold' },
];

// ---------- высоты ----------
function smooth(e0: number, e1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
const BASE_H = 3.2;
function rawHeight(x: number, z: number): number {
  let h = 3.2 + fbm(x * 0.011, z * 0.011, 4) * 11 + fbm(x * 0.045 + 50, z * 0.045, 3) * 1.6;
  // всхолмления у месторождений
  for (const m of MINE_SPOTS) {
    const d = Math.hypot(x - m.x, z - m.z);
    h += smooth(9, 0, d) * 2.2;
  }
  // плато баз
  for (const b of [PLAYER_BASE, ENEMY_BASE]) {
    const d = Math.hypot(x - b.x, z - b.z);
    h = h + (BASE_H + fbm(x * 0.08, z * 0.08, 2) * 0.4 - h) * smooth(48, 26, d);
  }
  // низины — луговые, не ниже уровня поймы
  h = 1.3 + Math.log(1 + Math.exp((h - 1.3) * 1.6)) / 1.6;
  // долина реки
  const d = Math.abs(z - riverZ(x));
  h = h + (1.1 - h) * smooth(RIVER_HW + 22, RIVER_HW + 2.5, d) * 0.9;
  // подходы к мостам
  for (const b of BRIDGES) {
    for (const s of [-1, 1]) {
      const dd = Math.hypot((x - b.x) * 0.9, z - (b.z + s * (b.halfL + 1)));
      h = h + (1.35 - h) * smooth(9, 3, dd);
    }
  }
  // русло
  h = h + (-2.4 - h) * smooth(RIVER_HW + 1.4, RIVER_HW - 3, d);
  // окраина карты — к уровню горизонта
  const e = Math.max(Math.abs(x), Math.abs(z));
  h = h + (4 - h) * smooth(165, EXT - 2, e);
  return h;
}

export const GRID_N = EXT * 2 + 1; // шаг 1
export const heights = new Float32Array(GRID_N * GRID_N);
for (let j = 0; j < GRID_N; j++) {
  for (let i = 0; i < GRID_N; i++) heights[j * GRID_N + i] = rawHeight(i - EXT, j - EXT);
}

export function terrainY(x: number, z: number): number {
  const fx = Math.max(0, Math.min(GRID_N - 1.001, x + EXT));
  const fz = Math.max(0, Math.min(GRID_N - 1.001, z + EXT));
  const i = Math.floor(fx), j = Math.floor(fz);
  const u = fx - i, v = fz - j;
  const a = heights[j * GRID_N + i], b = heights[j * GRID_N + i + 1];
  const c = heights[(j + 1) * GRID_N + i], d = heights[(j + 1) * GRID_N + i + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Высота опоры для юнитов (с учётом настила мостов). */
export function groundY(x: number, z: number): number {
  const t = terrainY(x, z);
  const b = onBridge(x, z);
  if (b) return Math.max(t, b.deckY);
  return t;
}

export function slopeAt(x: number, z: number): number {
  return Math.hypot(terrainY(x + 1, z) - terrainY(x - 1, z), terrainY(x, z + 1) - terrainY(x, z - 1)) * 0.5;
}

export { smooth };
