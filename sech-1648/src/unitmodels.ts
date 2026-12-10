import * as THREE from 'three';
import { GB, box, cyl, cone, sphere } from './geo';
import type { Team, UnitKind } from './config';

const D = Math.PI / 180;
const SKIN = 0xe2b48c;

interface UPal { coat: number; coat2: number; sash: number; trousers: number; boots: number; hat: number; hatTop: number; metal: number }
const UP: UPal[] = [
  { coat: 0x2d4fa3, coat2: 0x23407f, sash: 0xd23a2a, trousers: 0xb3262a, boots: 0xa0301f, hat: 0x2b2018, hatTop: 0xd2342a, metal: 0xb8c0c8 },
  { coat: 0x8e1b2a, coat2: 0x6d1420, sash: 0x2b2b30, trousers: 0x3c3a40, boots: 0x1d1a18, hat: 0x7f8a94, hatTop: 0x9aa4ae, metal: 0xaeb8c2 },
];

/** Корпус (торс, руки, голова, шапка). Начало координат — ступни, «вперёд» = +Z. */
export function bodyGeo(team: Team, kind: UnitKind | 'crew'): THREE.BufferGeometry {
  const p = UP[team];
  const g = new GB();
  g.jitter = 0.02;
  const vill = kind === 'villager';
  const coat = vill ? (team === 0 ? 0xefe9dc : 0x9a8f7a) : kind === 'pike' && team === 0 ? 0x3a5fb0 : p.coat;
  // торс-жупан
  g.add(cyl(0.25, vill ? 0.3 : 0.36, 0.95, 8), coat, 0, 1.0, 0);
  g.add(cyl(0.27, 0.27, 0.12, 8), vill ? (team === 0 ? 0xc0392b : 0x5a4a3a) : p.sash, 0, 0.95, 0);
  if (vill && team === 0) {
    // безрукавка поверх вышиванки
    g.add(cyl(0.262, 0.29, 0.5, 8), 0x3a5fb0, 0, 1.22, -0.02, 0, 0, 0, 1, 1, 0.9);
    g.add(box(0.06, 0.4, 0.02), 0xc0392b, 0, 1.25, 0.25);
  }
  if (team === 1 && !vill && kind !== 'crew') {
    // кираса
    g.add(cyl(0.275, 0.3, 0.48, 8), p.metal, 0, 1.22, 0.01);
    g.add(box(0.08, 0.4, 0.05), 0xd8e0e8, 0, 1.24, 0.29);
  }
  // плечи и руки
  g.add(box(0.62, 0.16, 0.3), coat, 0, 1.43, 0);
  g.add(cyl(0.085, 0.075, 0.6, 6), coat, -0.33, 1.2, 0.1, -25 * D, 0, 8 * D);
  g.add(cyl(0.085, 0.075, 0.6, 6), coat, 0.33, 1.2, 0.1, -25 * D, 0, -8 * D);
  g.add(sphere(0.07, 5, 4), SKIN, -0.36, 0.93, 0.22);
  g.add(sphere(0.07, 5, 4), SKIN, 0.36, 0.93, 0.22);
  // голова
  g.add(sphere(0.19, 8, 6), SKIN, 0, 1.68, 0);
  g.add(box(0.06, 0.06, 0.04), 0x2a1e14, -0.07, 1.62, 0.18, 0, 0, 25 * D);
  g.add(box(0.06, 0.06, 0.04), 0x2a1e14, 0.07, 1.62, 0.18, 0, 0, -25 * D);
  // головной убор
  if (vill) {
    if (team === 0) {
      g.add(cyl(0.42, 0.42, 0.03, 10), 0xe0c46a, 0, 1.81, 0);
      g.add(cyl(0.17, 0.2, 0.18, 8), 0xd8bb5c, 0, 1.9, 0);
    } else {
      g.add(sphere(0.2, 7, 4, ), 0x5a4a3a, 0, 1.78, 0, 0, 0, 0, 1, 0.6, 1);
    }
  } else if (team === 0) {
    const top = kind === 'musket' ? 0xd2342a : kind === 'cavalry' ? 0xf0c030 : kind === 'crew' ? 0x2d4fa3 : 0x2d4fa3;
    g.add(cyl(0.21, 0.21, 0.26, 9), p.hat, 0, 1.86, 0);
    g.add(sphere(0.19, 8, 5), top, 0.02, 1.98, -0.04, 0, 0, 0, 1, 0.7, 1.1);
    g.add(cone(0.1, 0.3, 5), top, 0, 2.0, -0.24, -70 * D, 0, 0);
    // чуб
    g.add(box(0.05, 0.05, 0.25), 0x2a1e14, 0.15, 1.78, 0.05, 0.4, 0, 0.6);
  } else if (kind === 'musket' || kind === 'crew') {
    g.add(cyl(0.38, 0.38, 0.04, 10), 0x1e1b1a, 0, 1.82, 0);
    g.add(cyl(0.17, 0.2, 0.26, 8), 0x1e1b1a, 0, 1.94, 0);
    g.add(box(0.06, 0.2, 0.18), 0xe9e4da, 0.2, 1.95, 0.05);
  } else {
    // морион
    g.add(sphere(0.23, 8, 5, ), p.hat, 0, 1.78, 0, 0, 0, 0, 1, 0.85, 1.1);
    g.add(cyl(0.34, 0.34, 0.03, 10), p.hat, 0, 1.76, 0, 0, 0, 0, 1, 1, 1.25);
    g.add(box(0.03, 0.2, 0.36), p.hatTop, 0, 1.95, 0);
    if (kind === 'cavalry') g.add(box(0.5, 0.06, 0.6), 0xa3162b, 0, 1.4, -0.32, 0.5, 0, 0);
  }
  if (kind === 'cavalry') {
    // ноги всадника, сидящего в седле
    const tr = team === 0 ? p.trousers : 0x3c3a40;
    g.add(box(0.2, 0.2, 0.5), tr, -0.3, 0.62, 0.15, 0.1, 0, 0);
    g.add(box(0.2, 0.2, 0.5), tr, 0.3, 0.62, 0.15, 0.1, 0, 0);
    g.add(box(0.18, 0.55, 0.2), p.boots, -0.36, 0.3, 0.32);
    g.add(box(0.18, 0.55, 0.2), p.boots, 0.36, 0.3, 0.32);
  }
  return g.build();
}

/** Нога: точка вращения в бедре (y = 0), длина вниз. */
export function legGeo(team: Team, vill: boolean): THREE.BufferGeometry {
  const p = UP[team];
  const g = new GB();
  g.jitter = 0;
  const tr = vill ? (team === 0 ? 0xd8d0be : 0x6a5a48) : p.trousers;
  if (team === 0) g.add(cyl(0.12, 0.15, 0.6, 6), tr, 0, -0.3, 0);
  else g.add(box(0.2, 0.6, 0.22), tr, 0, -0.3, 0);
  g.add(box(0.19, 0.32, 0.23), vill ? 0x4a3524 : p.boots, 0, -0.68, 0.02);
  g.add(box(0.19, 0.08, 0.32), vill ? 0x3a2a1c : p.boots, 0, -0.82, 0.06);
  return g.build();
}

export function pikeGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(cyl(0.035, 0.045, 5.6, 5), 0x8a6a42, 0, 2.0, 0);
  g.add(cone(0.07, 0.45, 4), 0xd8dee4, 0, 5.0, 0);
  return g.build();
}
export function musketGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(box(0.08, 0.55, 0.12), 0x6a4426, 0, -0.25, 0);
  g.add(cyl(0.03, 0.035, 1.25, 5), 0x3a3d42, 0, 0.55, 0.02);
  g.add(box(0.07, 0.75, 0.07), 0x6a4426, 0, 0.3, -0.02);
  return g.build();
}
export function saberGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(box(0.05, 0.22, 0.05), 0x3a2a1a, 0, 0.0, 0);
  g.add(box(0.16, 0.04, 0.06), 0xc9a23a, 0, 0.12, 0);
  g.add(box(0.03, 0.55, 0.07), 0xe2e8ee, 0, 0.42, 0.01);
  g.add(box(0.03, 0.4, 0.07), 0xe2e8ee, 0, 0.85, 0.06, 0.25, 0, 0);
  return g.build();
}
export function axeGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(cyl(0.03, 0.035, 0.95, 5), 0x8a6a42, 0, 0.3, 0);
  g.add(box(0.05, 0.22, 0.28), 0xa8b0b8, 0, 0.7, 0.1);
  return g.build();
}
export function carryGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(sphere(0.25, 6, 4), 0xffffff, 0, 0, 0, 0, 0, 0, 1, 1.2, 0.8);
  return g.build();
}

/** Конь: туловище, шея, голова, хвост, попона. Ноги отдельно. */
export function horseGeo(team: Team): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  const hc = 0x7a4f2e;
  g.add(cyl(0.42, 0.42, 1.9, 8), hc, 0, 1.25, 0, 90 * D, 0, 0, 1, 1, 1.15);
  g.add(sphere(0.43, 8, 6), hc, 0, 1.28, 0.9, 0, 0, 0, 1, 1.1, 0.8);
  g.add(sphere(0.45, 8, 6), hc, 0, 1.3, -0.9, 0, 0, 0, 1, 1.1, 0.8);
  g.add(cyl(0.2, 0.3, 1.0, 7), hc, 0, 1.85, 1.2, 35 * D, 0, 0);
  g.add(box(0.3, 0.32, 0.7), hc, 0, 2.2, 1.6, 30 * D, 0, 0);
  g.add(box(0.06, 0.12, 0.08), 0x2a1a10, -0.1, 2.48, 1.42);
  g.add(box(0.06, 0.12, 0.08), 0x2a1a10, 0.1, 2.48, 1.42);
  g.add(box(0.08, 0.6, 0.35), 0x2a1a10, 0, 2.0, 1.05, 35 * D, 0, 0);
  g.add(cone(0.12, 0.9, 5), 0x2a1a10, 0, 1.0, -1.35, -150 * D, 0, 0);
  // попона и седло
  const cloth = team === 0 ? 0x2d4fa3 : 0x9a1a2a;
  const trim = team === 0 ? 0xf2c230 : 0xe8e4da;
  g.add(box(1.0, 0.06, 1.0), cloth, 0, 1.68, -0.05);
  g.add(box(1.02, 0.5, 0.06), cloth, 0, 1.45, -0.05, 0, 0, 0, 1, 1, 16);
  g.add(box(1.04, 0.06, 1.02), trim, 0, 1.2, -0.05);
  g.add(box(0.5, 0.16, 0.6), 0x4a2c18, 0, 1.75, 0);
  return g.build();
}
export function horseLegGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(box(0.15, 0.95, 0.18), 0x6e4628, 0, -0.47, 0);
  g.add(box(0.17, 0.12, 0.2), 0x1e1612, 0, -0.95, 0.02);
  return g.build();
}

export function carriageGeo(team: Team): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  const w = team === 0 ? 0x6a4426 : 0x4a3a30;
  g.add(box(0.55, 0.3, 2.6), w, 0, 0.55, -1.0, -12 * D, 0, 0);
  g.add(box(1.25, 0.18, 0.3), w, 0, 0.66, 0.1);
  for (const s of [-1, 1]) {
    g.add(cyl(0.66, 0.66, 0.12, 12), 0x3a2a1c, s * 0.72, 0.66, 0.1, 0, 0, 90 * D);
    g.add(cyl(0.18, 0.18, 0.2, 8), 0x2a2a2a, s * 0.75, 0.66, 0.1, 0, 0, 90 * D);
    for (let k = 0; k < 4; k++) g.add(box(0.05, 1.2, 0.06), 0x5a4030, s * 0.72, 0.66, 0.1, k * 45 * D, 0, 0);
  }
  return g.build();
}
export function barrelGeo(team: Team): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  const c = team === 0 ? 0xb8893c : 0x55595e;
  g.add(cyl(0.16, 0.25, 2.3, 10), c, 0, 0, 0.5, 90 * D, 0, 0);
  g.add(sphere(0.26, 8, 5), c, 0, 0, -0.65);
  g.add(cyl(0.2, 0.2, 0.12, 10), c, 0, 0, 1.6, 90 * D, 0, 0);
  g.add(cyl(0.3, 0.3, 0.1, 10), c, 0, 0, -0.2, 90 * D, 0, 0);
  return g.build();
}

export function bannerPoleGeo(): THREE.BufferGeometry {
  const g = new GB();
  g.jitter = 0;
  g.add(cyl(0.04, 0.05, 4.6, 5), 0x5a3d22, 0, 2.3, 0);
  g.add(cone(0.08, 0.3, 5), 0xd4a93a, 0, 4.7, 0);
  return g.build();
}

export function flagTexture(team: Team): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 80;
  const x = c.getContext('2d')!;
  if (team === 0) {
    x.fillStyle = '#2a58c0'; x.fillRect(0, 0, 128, 40);
    x.fillStyle = '#f4c430'; x.fillRect(0, 40, 128, 40);
    // золотой крест-оберег
    x.fillStyle = '#f9e6a0';
    x.fillRect(22, 12, 8, 26); x.fillRect(14, 20, 24, 8);
    x.strokeStyle = '#1b3f8f'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 125, 77);
  } else {
    x.fillStyle = '#a3162b'; x.fillRect(0, 0, 128, 80);
    x.fillStyle = '#f2efe8';
    x.fillRect(0, 34, 128, 12); x.fillRect(30, 0, 12, 80);
    x.strokeStyle = '#d4a93a'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 125, 77);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
