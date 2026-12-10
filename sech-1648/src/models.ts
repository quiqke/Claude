import * as THREE from 'three';
import { GB, box, cyl, cone, sphere, ico, dodeca, prism, hipRoof, wobble } from './geo';
import type { BuildingKind, Team } from './config';

export interface Palette {
  wall: number; wall2: number; timber: number; roof: number; roofDark: number; trim: number;
  flagA: number; flagB: number; stone: number; wood: number; woodDark: number; thatch: boolean;
}
export const PAL: Palette[] = [
  { wall: 0xf3efe4, wall2: 0xe6dcc6, timber: 0x6b4a2e, roof: 0xc9a65c, roofDark: 0x9a7a3e, trim: 0x3359a8, flagA: 0x2a58c0, flagB: 0xf4c430, stone: 0x9d9384, wood: 0x8a6239, woodDark: 0x5c3d22, thatch: true },
  { wall: 0xe0d6c6, wall2: 0xcfc3ae, timber: 0x3f2a1e, roof: 0xa1402c, roofDark: 0x6f2a1e, trim: 0x8a1f2c, flagA: 0xa3162b, flagB: 0xf2efe8, stone: 0x8c8a86, wood: 0x6e4a2e, woodDark: 0x3f2a1a, thatch: false },
];

export interface BuildingModel {
  geo: THREE.BufferGeometry;
  blades?: THREE.BufferGeometry; bladesPos?: THREE.Vector3;
  flags: THREE.Vector3[];
  chimney?: THREE.Vector3;
  glow?: THREE.Vector3;
  height: number;
}

const D = Math.PI / 180;

function logWall(g: GB, len: number, h: number, x: number, z: number, alongX: boolean, color: number, r = 0.26) {
  const n = Math.floor(h / (r * 1.85));
  for (let i = 0; i < n; i++) {
    const y = r + i * r * 1.85;
    const c = i % 2 ? color : new THREE.Color(color).multiplyScalar(0.9).getHex();
    if (alongX) g.add(cyl(r, r, len + r * 2.4, 7), c, x, y, z, 0, 0, 90 * D);
    else g.add(cyl(r, r, len + r * 2.4, 7), c, x, y, z, 90 * D, 0, 0);
  }
}

function windows(g: GB, p: Palette, xs: number[], y: number, z: number, faceZ: number) {
  for (const x of xs) {
    g.add(box(0.9, 0.9, 0.12), 0x2b2219, x, y, z + faceZ * 0.02);
    g.add(box(1.15, 0.14, 0.2), p.trim, x, y - 0.52, z);
    g.add(box(1.15, 0.14, 0.2), p.trim, x, y + 0.52, z);
    // ставни
    g.add(box(0.36, 1.0, 0.08), p.trim, x - 0.68, y, z + faceZ * 0.05);
    g.add(box(0.36, 1.0, 0.08), p.trim, x + 0.68, y, z + faceZ * 0.05);
  }
}

function foundation(g: GB, w: number, d: number, p: Palette) {
  g.add(box(w + 0.6, 2.4, d + 0.6), p.stone, 0, -1.0, 0);
}

function thatchRoof(g: GB, w: number, d: number, h: number, y: number, p: Palette) {
  // слоистая солома: несколько вложенных пирамид
  g.add(hipRoof(w + 1.4, d + 1.4, h), p.roof, 0, y, 0);
  g.add(hipRoof(w + 1.5, d + 1.5, h * 0.35), p.roofDark, 0, y - 0.02, 0);
  g.add(hipRoof(w * 0.5, d * 0.5, h * 0.25), p.roofDark, 0, y + h * 0.75, 0);
}

function tileRoof(g: GB, len: number, w: number, h: number, y: number, p: Palette, alongX = true) {
  const r = alongX ? 90 * D : 0;
  g.add(prism(len + 0.8, w + 1.2, h), p.roof, 0, y, 0, 0, r, 0);
  // черепичные ряды
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    g.add(prism(len + 0.85, (w + 1.2) * (1 - t) + 0.05, 0.08), p.roofDark, 0, y + h * t - 0.04, 0, 0, r, 0);
  }
}

function flagPole(g: GB, x: number, y: number, z: number, h: number, flags: THREE.Vector3[], c = 0x4a3320) {
  g.add(cyl(0.07, 0.09, h, 6), c, x, y + h / 2, z);
  g.add(sphere(0.14, 6, 4), 0xd4a93a, x, y + h + 0.1, z);
  flags.push(new THREE.Vector3(x, y + h - 0.1, z));
}

// ================= ЗДАНИЯ =================

function townhall(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  if (team === 0) {
    // Курень — бревенчатый, высокая гонтовая крыша, барочная главка
    const W = 11, Dd = 8, H = 3.8;
    foundation(g, W, Dd, p);
    logWall(g, W, H, 0, Dd / 2, true, p.wood);
    logWall(g, W, H, 0, -Dd / 2, true, p.wood);
    logWall(g, Dd, H, W / 2, 0, false, p.wood);
    logWall(g, Dd, H, -W / 2, 0, false, p.wood);
    g.add(box(W - 0.2, H, Dd - 0.2), p.woodDark, 0, H / 2, 0);
    windows(g, p, [-3.6, 3.6], 2.2, Dd / 2 + 0.3, 1);
    g.add(box(1.6, 2.5, 0.3), 0x3a2616, 0, 1.25, Dd / 2 + 0.3);
    // крыльцо
    g.add(box(4.2, 0.3, 2), p.wood, 0, 0.15, Dd / 2 + 1.3);
    for (const x of [-1.8, 1.8]) g.add(cyl(0.16, 0.16, 3.2, 6), p.woodDark, x, 1.6, Dd / 2 + 2.1);
    g.add(prism(2.6, 4.6, 1.6), p.roofDark, 0, 3.2, Dd / 2 + 1.2, 0, 0, 0);
    // гонтовая крыша
    g.add(prism(W + 1.4, Dd + 1.6, 5.2), 0x8a5a32, 0, H + 0.2, 0, 0, 90 * D, 0);
    // ряды гонта — ступенчатые полосы разного тона
    for (let i = 0; i < 7; i++) {
      const t = i / 7;
      g.add(prism(W + 1.5, (Dd + 1.6) * (1 - t) + 0.12, 0.32), i % 2 ? 0x6e4626 : 0x9a6a3c, 0, H + 0.2 + 5.2 * t, 0, 0, 90 * D, 0);
    }
    g.add(box(W + 1.6, 0.35, 0.35), 0x4a2e18, 0, H + 5.35, 0);
    // казацкие «петушки» на коньке
    for (const x of [-W / 2 - 0.6, W / 2 + 0.6]) g.add(cone(0.25, 1.0, 5), 0x4a2e18, x, H + 5.9, 0);
    // башенка с главкой
    g.add(box(2.6, 3.2, 2.6), p.wood, 0, H + 5.6, 0);
    g.add(box(2.8, 0.25, 2.8), p.woodDark, 0, H + 7.2, 0);
    for (const [x, z] of [[0, 1.31], [0, -1.31]]) g.add(box(0.8, 1.2, 0.1), 0x2b2219, x, H + 5.8, z);
    g.add(cyl(1.2, 1.5, 0.8, 8), 0x3f6b4a, 0, H + 7.7, 0);
    g.add(sphere(1.25, 8, 6), 0x3f6b4a, 0, H + 8.6, 0, 0, 0, 0, 1, 1.2, 1);
    g.add(cone(0.5, 1.4, 8), 0x3f6b4a, 0, H + 10.3, 0);
    g.add(box(0.1, 1.2, 0.1), 0xd4a93a, 0, H + 11.4, 0);
    g.add(box(0.7, 0.1, 0.1), 0xd4a93a, 0, H + 11.6, 0);
    flagPole(g, W / 2 - 0.6, H + 2.5, Dd / 2 - 0.6, 4.5, flags);
    // бочки и колоды у входа
    g.add(cyl(0.45, 0.4, 1.0, 8), p.woodDark, 3.4, 0.5, Dd / 2 + 1.0);
    g.add(cyl(0.45, 0.4, 1.0, 8), p.woodDark, 4.3, 0.5, Dd / 2 + 1.3);
    return { geo: g.build(), flags, height: H + 11.5 };
  }
  // Ратуша — каменный низ, фахверк, черепица, часовая башня со шпилем
  const W = 11, Dd = 8, H = 4.6;
  foundation(g, W, Dd, p);
  g.add(box(W, H, Dd), p.wall, 0, H / 2, 0);
  g.add(box(W + 0.1, 1.0, Dd + 0.1), p.stone, 0, 0.5, 0);
  for (let i = -5; i <= 5; i += 2) {
    g.add(box(0.25, H, 0.1), p.timber, i, H / 2, Dd / 2 + 0.03);
    g.add(box(0.25, H, 0.1), p.timber, i, H / 2, -Dd / 2 - 0.03);
  }
  g.add(box(W, 0.25, 0.1), p.timber, 0, H - 0.1, Dd / 2 + 0.03);
  g.add(box(W, 0.25, 0.1), p.timber, 0, 2.3, Dd / 2 + 0.03);
  windows(g, p, [-3, 3], 3.3, Dd / 2 + 0.1, 1);
  g.add(box(1.8, 2.6, 0.3), 0x2e1d14, 0, 1.3, Dd / 2 + 0.1);
  g.add(cyl(0.9, 0.9, 0.3, 10), 0x2e1d14, 0, 2.6, Dd / 2 + 0.1, 90 * D, 0, 0);
  tileRoof(g, W, Dd, 4.2, H, p);
  // башня
  g.add(box(3.2, 6, 3.2), p.wall2, 0, H + 3, 0);
  g.add(box(3.3, 0.3, 3.3), p.timber, 0, H + 6, 0);
  g.add(cyl(0.8, 0.8, 0.12, 14), 0xf0ead8, 0, H + 4.6, 1.62, 90 * D, 0, 0);
  g.add(box(0.08, 0.6, 0.05), 0x222222, 0, H + 4.75, 1.7);
  g.add(hipRoof(3.6, 3.6, 1.0), p.roofDark, 0, H + 6.1, 0);
  g.add(cone(1.0, 4.5, 8), 0x4e5a62, 0, H + 9.3, 0);
  g.add(sphere(0.2, 6, 4), 0xd4a93a, 0, H + 11.6, 0);
  flagPole(g, -W / 2 + 0.8, H + 1.6, Dd / 2 - 0.8, 4.5, flags);
  flagPole(g, W / 2 - 0.8, H + 1.6, Dd / 2 - 0.8, 4.5, flags);
  return { geo: g.build(), flags, height: H + 12 };
}

function house(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  const W = 5.6, Dd = 4.2, H = 2.6;
  foundation(g, W, Dd, p);
  g.add(box(W, H, Dd), p.wall, 0, H / 2, 0);
  // призьба (синяя подводка снизу)
  g.add(box(W + 0.3, 0.45, Dd + 0.3), team === 0 ? 0x3a5aa0 : p.stone, 0, 0.22, 0);
  if (team === 1) {
    for (const x of [-2.8, -1, 1, 2.8]) g.add(box(0.2, H, 0.1), p.timber, x, H / 2, Dd / 2 + 0.03);
    g.add(box(W, 0.2, 0.1), p.timber, 0, H * 0.55, Dd / 2 + 0.03);
  }
  windows(g, p, [-1.5, 1.5], 1.55, Dd / 2 + 0.05, 1);
  g.add(box(0.95, 1.9, 0.1), 0x4a3020, 0.0, 0.95, Dd / 2 + 0.06);
  if (p.thatch) thatchRoof(g, W, Dd, 3.0, H, p);
  else tileRoof(g, W, Dd, 2.6, H, p);
  // дымоход
  g.add(box(0.6, 1.6, 0.6), team === 0 ? 0xe8e2d4 : 0x8a5a44, 1.4, H + 2.0, -0.6);
  // тын (плетень) и подсолнухи
  if (team === 0) {
    for (let i = 0; i < 7; i++) g.add(box(0.12, 1.0, 0.12), 0x6e5030, -3.6 + i * 0.6, 0.5, Dd / 2 + 1.8);
    g.add(box(3.8, 0.5, 0.08), 0x8a6a40, -1.8, 0.65, Dd / 2 + 1.8);
    for (const [x, z] of [[2.6, 3.4], [3.2, 3.0], [3.4, 3.8]]) {
      g.add(cyl(0.04, 0.05, 1.9, 4), 0x5d7a2a, x, 0.95, z);
      g.add(cyl(0.32, 0.32, 0.08, 10), 0xf2c01e, x, 1.95, z + 0.05, 75 * D, 0, 0);
      g.add(cyl(0.15, 0.15, 0.1, 8), 0x4a2a10, x, 1.97, z + 0.1, 75 * D, 0, 0);
    }
  } else {
    g.add(cyl(0.5, 0.45, 0.9, 8), p.woodDark, 3.4, 0.45, 1.8);
  }
  return { geo: g.build(), flags, height: H + 3.5 };
}

function mill(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  g.add(cyl(2.6, 2.9, 1.2, 8), p.stone, 0, 0.0, 0);
  g.add(cyl(1.9, 2.5, 6.4, 8), team === 0 ? p.wood : p.wall, 0, 3.6, 0);
  for (let i = 0; i < 8; i++) g.add(box(0.12, 6.4, 0.12), p.woodDark, Math.sin(i * 45 * D + 22.5 * D) * 2.2, 3.6, Math.cos(i * 45 * D + 22.5 * D) * 2.2, -0.09 * Math.cos(i * 45 * D + 22.5 * D), 0, 0.09 * Math.sin(i * 45 * D + 22.5 * D));
  g.add(box(1.0, 1.8, 0.2), 0x3a2616, 0, 1.2, 2.45);
  g.add(box(0.6, 0.6, 0.15), 0x2b2219, 0, 4.4, 2.15);
  g.add(cyl(2.25, 2.25, 0.3, 8), p.woodDark, 0, 6.85, 0);
  g.add(cone(2.5, 2.8, 8), p.roof, 0, 8.4, 0);
  g.add(cyl(0.25, 0.3, 1.2, 6), p.woodDark, 0, 7.6, 2.0, 90 * D, 0, 0);
  // мешки
  for (const [x, z] of [[1.9, 2.4], [2.5, 1.7], [2.2, 2.0]]) g.add(sphere(0.45, 6, 4), 0xd9c9a0, x, 0.35, z, 0, 0, 0, 1, 0.8, 1);
  // лопасти
  const b = new GB();
  b.add(cyl(0.35, 0.35, 0.6, 8), p.woodDark, 0, 0, 0, 90 * D, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * 90 * D;
    const m = new THREE.Matrix4().makeRotationZ(a);
    const arm = new GB();
    arm.jitter = 0;
    arm.add(box(0.18, 5.8, 0.14), p.woodDark, 0, 3.0, 0);
    arm.add(box(1.25, 4.4, 0.06), 0xece2c8, 0.72, 3.6, -0.05);
    for (let k = 0; k < 5; k++) arm.add(box(1.3, 0.07, 0.09), p.woodDark, 0.72, 1.6 + k * 1.0, 0.0);
    b.addGeo(arm.build(), m);
  }
  return { geo: g.build(), blades: b.build(), bladesPos: new THREE.Vector3(0, 7.6, 2.65), flags, height: 9.8 };
}

function forge(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  const W = 6.5, Dd = 5;
  foundation(g, W, Dd, p);
  g.add(box(W, 2.8, 0.5), p.stone, 0, 1.4, -Dd / 2 + 0.25);
  g.add(box(0.5, 2.8, Dd), p.stone, -W / 2 + 0.25, 1.4, 0);
  g.add(box(0.5, 2.8, Dd), team === 0 ? p.wall : p.stone, W / 2 - 0.25, 1.4, 0);
  for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) g.add(cyl(0.18, 0.2, 3, 6), p.woodDark, x, 1.5, Dd / 2 - 0.2);
  if (p.thatch) thatchRoof(g, W, Dd, 2.2, 2.8, p);
  else tileRoof(g, W, Dd, 2.0, 2.8, p);
  // горн и труба
  g.add(box(1.8, 1.1, 1.5), 0x6d6359, -1.6, 0.55, -1.2);
  g.add(box(1.2, 0.3, 1.0), 0xff7a1a, -1.6, 1.15, -1.1);
  g.add(box(1.0, 5.6, 1.0), 0x6d6359, -1.6, 3.6, -1.6);
  // наковальня
  g.add(box(0.5, 0.6, 0.5), 0x4a3a2a, 1.0, 0.3, 1.0);
  g.add(box(0.9, 0.3, 0.4), 0x3c3f44, 1.0, 0.75, 1.0);
  g.add(cyl(0.4, 0.4, 0.9, 8), p.woodDark, 2.2, 0.45, 2.6);
  g.add(cyl(0.4, 0.4, 0.9, 8), p.woodDark, 2.9, 0.45, 2.2);
  return { geo: g.build(), flags, chimney: new THREE.Vector3(-1.6, 6.6, -1.6), glow: new THREE.Vector3(-1.6, 1.4, -0.8), height: 6.5 };
}

function longHouse(team: Team, W: number, Dd: number, H: number, g: GB) {
  const p = PAL[team];
  foundation(g, W, Dd, p);
  if (team === 0) {
    logWall(g, W, H, 0, Dd / 2, true, p.wood);
    logWall(g, W, H, 0, -Dd / 2, true, p.wood);
    logWall(g, Dd, H, W / 2, 0, false, p.wood);
    logWall(g, Dd, H, -W / 2, 0, false, p.wood);
    g.add(box(W - 0.2, H, Dd - 0.2), p.woodDark, 0, H / 2, 0);
  } else {
    g.add(box(W, H, Dd), p.wall, 0, H / 2, 0);
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 2) {
      g.add(box(0.25, H, 0.1), p.timber, x, H / 2, Dd / 2 + 0.03);
      g.add(box(0.25, H, 0.1), p.timber, x, H / 2, -Dd / 2 - 0.03);
    }
    g.add(box(W, 0.22, 0.1), p.timber, 0, H * 0.5, Dd / 2 + 0.03);
  }
}

function barracks(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  const W = 11, Dd = 6.5, H = 3.4;
  longHouse(team, W, Dd, H, g);
  windows(g, p, [-3.8, -1.3, 3.8], 2.0, Dd / 2 + 0.25, 1);
  g.add(box(1.8, 2.4, 0.3), 0x3a2616, 1.4, 1.2, Dd / 2 + 0.25);
  if (p.thatch) {
    g.add(prism(W + 1.6, Dd + 1.8, 3.8), p.roof, 0, H, 0, 0, 90 * D, 0);
    g.add(prism(W + 1.7, Dd + 1.9, 0.6), p.roofDark, 0, H - 0.05, 0, 0, 90 * D, 0);
    g.add(cyl(0.25, 0.25, W + 1.6, 6), p.roofDark, 0, H + 3.75, 0, 0, 0, 90 * D);
  } else tileRoof(g, W, Dd, 3.6, H, p);
  // стойка с пиками
  g.add(box(3.2, 0.15, 0.15), p.woodDark, -3, 1.4, Dd / 2 + 1.4);
  for (let i = 0; i < 7; i++) {
    g.add(cyl(0.04, 0.04, 4.8, 4), 0x7a5a36, -4.4 + i * 0.45, 2.4, Dd / 2 + 1.3, -0.08, 0, 0);
    g.add(cone(0.08, 0.35, 4), 0xc9d0d6, -4.4 + i * 0.45, 4.95, Dd / 2 + 1.1);
  }
  // мишень/барабан
  g.add(cyl(0.45, 0.45, 0.6, 10), 0xb03a2e, 4.3, 0.6, Dd / 2 + 1.4);
  g.add(cyl(0.47, 0.47, 0.06, 10), 0xe8e0d0, 4.3, 0.92, Dd / 2 + 1.4);
  flagPole(g, W / 2 + 0.8, 0, Dd / 2 + 0.8, 7, flags);
  return { geo: g.build(), flags, height: H + 4 };
}

function stable(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  const W = 11, Dd = 5.5, H = 2.8;
  longHouse(team, W, Dd, H, g);
  for (let i = 0; i < 4; i++) {
    const x = -4 + i * 2.7;
    g.add(box(1.4, 1.8, 0.2), 0x2b1d12, x, 1.0, Dd / 2 + 0.22);
    g.add(box(1.5, 0.12, 0.25), p.trim, x, 1.95, Dd / 2 + 0.25);
  }
  if (p.thatch) thatchRoof(g, W, Dd, 2.6, H, p);
  else tileRoof(g, W, Dd, 2.8, H, p);
  // загон
  const fz = Dd / 2 + 4.0;
  for (let i = 0; i <= 8; i++) g.add(box(0.18, 1.2, 0.18), p.woodDark, -5.4 + i * 1.35, 0.6, fz);
  g.add(box(11, 0.12, 0.1), p.wood, 0, 0.95, fz);
  g.add(box(11, 0.12, 0.1), p.wood, 0, 0.5, fz);
  // сено
  g.add(cyl(0.7, 0.7, 1.2, 10), 0xd8b65a, 4.0, 0.7, Dd / 2 + 1.6, 0, 0, 90 * D);
  g.add(cone(1.4, 2.2, 8), 0xd1ad55, -4.6, 1.1, Dd / 2 + 1.9);
  // корыто
  g.add(box(2.2, 0.5, 0.7), p.woodDark, 0.5, 0.25, Dd / 2 + 1.8);
  flagPole(g, -W / 2 - 0.6, 0, Dd / 2, 6, flags);
  return { geo: g.build(), flags, height: H + 3 };
}

function artillery(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  const W = 11, Dd = 7;
  foundation(g, W, Dd, p);
  g.add(box(W, 3.0, 0.5), team === 0 ? p.wall : p.stone, 0, 1.5, -Dd / 2 + 0.25);
  g.add(box(0.5, 3.0, Dd), p.stone, -W / 2 + 0.25, 1.5, 0);
  for (let x = -W / 2 + 0.4; x <= W / 2; x += 3.5) g.add(cyl(0.2, 0.22, 3.2, 6), p.woodDark, x, 1.6, Dd / 2 - 0.3);
  g.add(cyl(0.2, 0.22, 3.2, 6), p.woodDark, W / 2 - 0.3, 1.6, -Dd / 2 + 0.6);
  if (p.thatch) {
    g.add(prism(W + 1.2, Dd + 1.6, 2.8), p.roof, 0, 3.1, 0, 0, 90 * D, 0);
    g.add(prism(W + 1.3, Dd + 1.7, 0.5), p.roofDark, 0, 3.05, 0, 0, 90 * D, 0);
  } else tileRoof(g, W, Dd, 2.6, 3.1, p);
  // пушка под навесом
  g.add(cyl(0.32, 0.42, 3.0, 10), 0xb0823a, -1.5, 1.25, 0.8, 80 * D, 0, 0);
  g.add(cyl(0.75, 0.75, 0.2, 10), p.woodDark, -2.3, 0.75, 0.4, 0, 0, 90 * D);
  g.add(cyl(0.75, 0.75, 0.2, 10), p.woodDark, -0.7, 0.75, 0.4, 0, 0, 90 * D);
  // пирамиды ядер и пороховые бочки
  const balls = [[0, 0, 0], [0.5, 0, 0], [0.25, 0, 0.43], [0.25, 0.42, 0.15]];
  for (const [x, y, z] of balls) g.add(sphere(0.27, 8, 6), 0x2a2a2c, 2.5 + x, 0.27 + y, 2.4 + z);
  for (const [x, z] of [[3.7, 1.0], [4.4, 1.4], [4.1, 0.3]]) {
    g.add(cyl(0.45, 0.4, 1.0, 8), 0x6a4426, x, 0.5, z);
    g.add(cyl(0.47, 0.47, 0.08, 8), 0x2a2a2a, x, 0.75, z);
  }
  flagPole(g, W / 2 + 0.6, 0, Dd / 2, 6.5, flags);
  return { geo: g.build(), flags, height: 7 };
}

function tower(team: Team): BuildingModel {
  const p = PAL[team];
  const g = new GB();
  const flags: THREE.Vector3[] = [];
  g.add(box(3.6, 1.6, 3.6), p.stone, 0, 0.0, 0);
  for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
    g.add(cyl(0.22, 0.28, 8, 6), p.woodDark, x, 4, z, x * 0.02, 0, -z * 0.02);
  }
  for (const y of [2.5, 5]) {
    g.add(box(3.2, 0.14, 0.14), p.wood, 0, y, 1.4, 0, 0, 0.6);
    g.add(box(3.2, 0.14, 0.14), p.wood, 0, y, -1.4, 0, 0, -0.6);
    g.add(box(0.14, 0.14, 3.2), p.wood, 1.4, y, 0, 0.6, 0, 0);
    g.add(box(0.14, 0.14, 3.2), p.wood, -1.4, y, 0, -0.6, 0, 0);
  }
  g.add(box(4.2, 0.3, 4.2), p.wood, 0, 7.6, 0);
  const before = g.parts.length;
  logWall(g, 4.0, 1.2, 0, 2.0, true, p.wood, 0.18);
  logWall(g, 4.0, 1.2, 0, -2.0, true, p.wood, 0.18);
  logWall(g, 4.0, 1.2, 2.0, 0, false, p.wood, 0.18);
  logWall(g, 4.0, 1.2, -2.0, 0, false, p.wood, 0.18);
  // смещённые ряды — подняты на площадку
  const top = new GB();
  for (const pt of g.parts.splice(before)) top.parts.push(pt);
  g.addGeo(top.build(), new THREE.Matrix4().makeTranslation(0, 7.7, 0));
  for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) g.add(cyl(0.1, 0.1, 2.6, 5), p.woodDark, x, 9.0, z);
  if (p.thatch) g.add(hipRoof(5.4, 5.4, 2.6), p.roof, 0, 10.2, 0);
  else g.add(hipRoof(5.0, 5.0, 3.0), p.roof, 0, 10.2, 0);
  // лестница
  g.add(box(0.1, 8, 0.1), p.wood, -0.4, 4, 2.0, -0.15, 0, 0);
  g.add(box(0.1, 8, 0.1), p.wood, 0.4, 4, 2.0, -0.15, 0, 0);
  flagPole(g, 0, 12.6, 0, 2.6, flags);
  return { geo: g.build(), flags, height: 13 };
}

const BUILDERS: Record<BuildingKind, (t: Team) => BuildingModel> = { townhall, house, mill, forge, barracks, stable, artillery, tower };
const cache = new Map<string, BuildingModel>();
export function buildingModel(kind: BuildingKind, team: Team): BuildingModel {
  const k = kind + team;
  let m = cache.get(k);
  if (!m) { m = BUILDERS[kind](team); cache.set(k, m); }
  return m;
}

/** Строительные леса вокруг стройки. */
export function scaffoldGeo(r: number, h: number): THREE.BufferGeometry {
  const g = new GB();
  const s = r * 0.8;
  for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s], [0, s], [0, -s], [s, 0], [-s, 0]]) g.add(cyl(0.1, 0.1, h, 5), 0xa07a48, x, h / 2, z);
  for (let y = 1.5; y < h; y += 2.2) {
    g.add(box(s * 2, 0.12, 0.12), 0x8a6a40, 0, y, s);
    g.add(box(s * 2, 0.12, 0.12), 0x8a6a40, 0, y, -s);
    g.add(box(0.12, 0.12, s * 2), 0x8a6a40, s, y, 0);
    g.add(box(0.12, 0.12, s * 2), 0x8a6a40, -s, y, 0);
  }
  g.add(box(s * 1.6, 0.1, 0.8), 0xb08a58, 0, 0.05, s + 0.8);
  return g.build();
}

// ================= ПРИРОДА =================

export function birchGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(0.13, 0.2, 5.4, 6), 0xe9e5da, 0, 2.7, 0);
  for (let i = 0; i < 6; i++) g.add(box(0.27, 0.07, 0.27), 0x2f2a25, 0, 0.6 + i * 0.8 + (i % 2) * 0.2, 0, 0, i, 0);
  g.add(wobble(ico(1.5, 1), 0.25, 1), 0x8eb04a, 0.1, 5.2, 0, 0, 0, 0, 1, 1.5, 1);
  g.add(wobble(ico(1.1, 1), 0.25, 2), 0x9cbb52, -0.6, 4.2, 0.4);
  g.add(wobble(ico(1.0, 1), 0.25, 3), 0x7fa043, 0.6, 6.4, -0.2);
  return g.build();
}
export function oakGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(0.3, 0.45, 3.4, 7), 0x5a4330, 0, 1.7, 0);
  g.add(cyl(0.14, 0.2, 2, 5), 0x5a4330, 0.7, 3.4, 0, 0, 0, -0.6);
  g.add(wobble(ico(2.2, 1), 0.3, 4), 0x56772f, 0, 5.0, 0, 0, 0, 0, 1.1, 0.85, 1.1);
  g.add(wobble(ico(1.6, 1), 0.3, 5), 0x4c6b2a, 1.4, 4.4, 0.6);
  g.add(wobble(ico(1.5, 1), 0.3, 6), 0x5f8034, -1.3, 4.6, -0.5);
  g.add(wobble(ico(1.3, 1), 0.3, 7), 0x5a7b30, 0.2, 6.2, 0.9);
  return g.build();
}
export function poplarGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(0.15, 0.25, 3, 6), 0x5e4a36, 0, 1.5, 0);
  g.add(wobble(ico(1.3, 1), 0.2, 8), 0x5f7f34, 0, 5.5, 0, 0, 0, 0, 1, 3.2, 1);
  return g.build();
}
export function bushGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(wobble(ico(0.9, 1), 0.3, 9), 0x5d7a32, 0, 0.5, 0, 0, 0, 0, 1.3, 0.8, 1.1);
  g.add(wobble(ico(0.6, 1), 0.3, 10), 0x6e8a3a, 0.7, 0.4, 0.3);
  return g.build();
}
export function wheatGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0.08;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3, r = 0.18;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const lean = (i - 2) * 0.08;
    g.add(box(0.035, 1.05, 0.035), 0xc9a64a, x, 0.52, z, lean, 0, -lean);
    g.add(box(0.09, 0.28, 0.09), 0xe8c564, x - lean * 0.9, 1.12, z + lean * 0.9, lean, 0, -lean);
  }
  return g.build();
}
export function grassGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0.1;
  for (let i = 0; i < 4; i++) g.add(cone(0.08, 0.7, 3), 0x7f9a44, Math.cos(i * 1.7) * 0.15, 0.3, Math.sin(i * 1.7) * 0.15, Math.cos(i) * 0.3, 0, Math.sin(i) * 0.3);
  return g.build();
}
export function flowerGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0.05;
  for (let i = 0; i < 3; i++) {
    const x = Math.cos(i * 2.1) * 0.25, z = Math.sin(i * 2.1) * 0.25;
    g.add(cyl(0.02, 0.02, 0.6, 3), 0x5d7a2a, x, 0.3, z);
    g.add(sphere(0.1, 5, 3), 0xd2322a, x, 0.62, z);
  }
  return g.build();
}
export function rockGeo(seed: number): THREE.BufferGeometry {
  const g = new GB();
  g.add(wobble(dodeca(1), 0.35, seed), 0x8f877a, 0, 0, 0);
  return g.build();
}

/** Деревянный мост вдоль оси Z, центр в 0. */
export function bridgeGeo(halfW: number, halfL: number, deckY: number, groundAt: (dz: number) => number): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0.06;
  const L = halfL * 2;
  for (let z = -halfL; z <= halfL; z += 0.55) {
    g.add(box(halfW * 2 + 0.4, 0.18, 0.5), 0x8a6a42, 0, deckY - 0.09, z, 0, (Math.random() - 0.5) * 0.04, 0);
  }
  for (const s of [-1, 1]) {
    g.add(box(0.3, 0.3, L), 0x5c4128, s * (halfW + 0.1), deckY - 0.3, 0);
    g.add(box(0.14, 0.14, L), 0x6e4e30, s * (halfW + 0.05), deckY + 1.05, 0);
    for (let z = -halfL; z <= halfL + 0.01; z += 2.2) {
      g.add(box(0.18, 1.2, 0.18), 0x5c4128, s * (halfW + 0.05), deckY + 0.5, z);
      const gy = groundAt(z);
      const h = deckY - gy + 1.0;
      if (h > 0.5) g.add(cyl(0.22, 0.25, h, 6), 0x4a3320, s * (halfW - 0.3), deckY - h / 2 - 0.15, z);
    }
  }
  return g.build();
}

export function palisadeLogGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(0.28, 0.3, 3.2, 6), 0x7a5a38, 0, 0.6, 0);
  g.add(cone(0.28, 0.6, 6), 0x8a6a46, 0, 2.5, 0);
  return g.build();
}

export function haystackGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(1.1, 1.3, 1.2, 9), 0xd6b25a, 0, 0.6, 0);
  g.add(cone(1.15, 1.8, 9), 0xceaa52, 0, 2.1, 0);
  g.add(cyl(0.05, 0.05, 1, 4), 0x5a4330, 0, 3.2, 0);
  return g.build();
}

export function oreGeo(type: 'gold' | 'iron'): THREE.BufferGeometry {
  const g = new GB();
  const c = type === 'gold' ? 0xf2c23a : 0x8a4b32;
  const c2 = type === 'gold' ? 0xffe27a : 0x5a3a2c;
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, r = 1.2 + (i % 3) * 0.8;
    g.add(new THREE.OctahedronGeometry(0.35 + (i % 3) * 0.12, 0), i % 2 ? c : c2, Math.cos(a) * r, 0.5 + (i % 2) * 0.4, Math.sin(a) * r, i, i * 2, 0, 1, 1.6, 1);
  }
  return g.build();
}

export function wellGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(cyl(0.9, 1.0, 1.0, 10), 0x9d9384, 0, 0.5, 0);
  g.add(cyl(0.7, 0.7, 0.05, 10), 0x203040, 0, 0.95, 0);
  for (const x of [-0.85, 0.85]) g.add(box(0.15, 2.2, 0.15), 0x5c3d22, x, 1.1, 0);
  g.add(cyl(0.12, 0.12, 1.9, 6), 0x6e4a2e, 0, 1.9, 0, 0, 0, Math.PI / 2);
  g.add(prism(1.6, 2.4, 0.8), 0xc9a65c, 0, 2.2, 0, 0, Math.PI / 2, 0);
  return g.build();
}

export function cartGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.add(box(1.6, 0.5, 2.6), 0x7a5a38, 0, 0.9, 0);
  for (const [x, z] of [[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]]) g.add(cyl(0.55, 0.55, 0.12, 10), 0x4a3320, x, 0.55, z, 0, 0, Math.PI / 2);
  g.add(box(0.1, 0.1, 2.2), 0x5c3d22, -0.3, 0.8, 2.2, 0.2, 0, 0);
  g.add(box(0.1, 0.1, 2.2), 0x5c3d22, 0.3, 0.8, 2.2, 0.2, 0, 0);
  g.add(sphere(0.5, 6, 4), 0xd9c9a0, 0.2, 1.3, -0.4);
  g.add(sphere(0.45, 6, 4), 0xd9c9a0, -0.3, 1.25, 0.4);
  return g.build();
}
