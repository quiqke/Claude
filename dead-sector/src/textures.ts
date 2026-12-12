import * as THREE from 'three';

let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
export const reseed = (s: number) => { seed = s >>> 0; };
export const R = rnd;

/** Tileable fractal value noise in [0,1]. */
export function fbm(size: number, base: number, oct: number): Float32Array {
  const out = new Float32Array(size * size);
  let amp = 1, tot = 0, cells = base;
  for (let o = 0; o < oct; o++) {
    const g = new Float32Array(cells * cells);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const ya = (y0 % cells) * cells, yb = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % cells, xb = (x0 + 1) % cells;
        const a = g[ya + xa], b = g[ya + xb], c = g[yb + xa], d = g[yb + xb];
        const top = a + (b - a) * sx;
        out[y * size + x] += amp * (top + (c + (d - c) * sx - top) * sy);
      }
    }
    tot += amp; amp *= 0.5; cells *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

const cv = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function normalFrom(h: Float32Array, size: number, k: number): HTMLCanvasElement {
  const c = cv(size), x = c.getContext('2d')!, d = x.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let xx = 0; xx < size; xx++) {
    const l = h[y * size + ((xx - 1 + size) % size)], r = h[y * size + ((xx + 1) % size)];
    const u = h[((y - 1 + size) % size) * size + xx], dn = h[((y + 1) % size) * size + xx];
    let nx = (l - r) * k, ny = (dn - u) * k, nz = 1;
    const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
    const i = (y * size + xx) * 4;
    d.data[i] = (nx * 0.5 + 0.5) * 255; d.data[i + 1] = (ny * 0.5 + 0.5) * 255; d.data[i + 2] = (nz * 0.5 + 0.5) * 255; d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return c;
}
function tex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
export interface PBR { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }

/** Build a PBR set from a per-pixel callback: returns [r,g,b,rough,height]. */
function build(size: number, normalK: number, f: (x: number, y: number, i: number) => [number, number, number, number, number], post?: (x: CanvasRenderingContext2D) => void): PBR {
  const c = cv(size), rc = cv(size), cx = c.getContext('2d')!, rx = rc.getContext('2d')!;
  const cd = cx.createImageData(size, size), rd = rx.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = i * 4;
    const [r, g, b, ro, he] = f(x, y, i);
    cd.data[o] = r; cd.data[o + 1] = g; cd.data[o + 2] = b; cd.data[o + 3] = 255;
    const rv = clamp(ro) * 255; rd.data[o] = rv; rd.data[o + 1] = rv; rd.data[o + 2] = rv; rd.data[o + 3] = 255;
    h[i] = he;
  }
  cx.putImageData(cd, 0, 0); rx.putImageData(rd, 0, 0);
  post?.(cx);
  return { map: tex(c, true), normalMap: tex(normalFrom(h, size, normalK), false), roughnessMap: tex(rc, false) };
}

export function concreteFloor(size = 512): PBR {
  const h = fbm(size, 4, 5), st = fbm(size, 3, 4), wet = fbm(size, 2, 3), fine = fbm(size, 64, 2);
  return build(size, 1.5, (x, y, i) => {
    const w = sstep(0.5, 0.64, wet[i]);
    let v = 58 + h[i] * 62 + st[i] * 26 + fine[i] * 10;
    v *= 1 - 0.4 * w;
    let he = h[i] * 0.85 + fine[i] * 0.1 - w * 0.12;
    if (x < 3 || y < 3) { v *= 0.55; he -= 0.5; }
    return [v * 0.98, v * 1.0, v * 1.06, 0.9 - w * 0.55 - fine[i] * 0.05, he];
  }, (c) => {
    c.strokeStyle = 'rgba(12,12,14,0.5)'; c.lineWidth = 1.4;
    for (let k = 0; k < 6; k++) {
      let px = rnd() * size, py = rnd() * size; c.beginPath(); c.moveTo(px, py);
      for (let s = 0; s < 14; s++) { px += (rnd() - 0.5) * 50; py += (rnd() - 0.2) * 40; c.lineTo(px, py); }
      c.stroke();
    }
  });
}

export function wallPanel(size = 512): PBR {
  const h = fbm(size, 4, 4), st = fbm(size, 2, 3), fine = fbm(size, 48, 2);
  const streak = new Float32Array(size); for (let x = 0; x < size; x++) streak[x] = rnd();
  return build(size, 2.6, (x, y, i) => {
    const mortar = (y % (size / 2) < 4) || (x % (size / 2) < 3 && Math.floor(y / (size / 2)) % 2 === 0) || (((x + size / 4) % (size / 2)) < 3 && Math.floor(y / (size / 2)) % 2 === 1);
    let v = 92 + h[i] * 40 + fine[i] * 12 - streak[(x >> 2) % size] * 16 * (y / size);
    v *= 0.55 + 0.45 * sstep(0.2, 0.7, st[i]) + 0.1;
    if (mortar) v *= 0.55;
    return [v * 0.93, v * 0.98, v * 0.94, 0.88 - fine[i] * 0.15, mortar ? 0 : 0.5 + h[i] * 0.4];
  });
}

export function containerMetal(hex: number, size = 512): PBR {
  const col = new THREE.Color(hex), rr = col.r * 255, gg = col.g * 255, bb = col.b * 255;
  const n = fbm(size, 5, 4), rust = fbm(size, 3, 4), fine = fbm(size, 64, 2);
  const ribs = 10;
  return build(size, 4.5, (x, y, i) => {
    const t = (x / size) * ribs, rib = Math.sin(t * Math.PI * 2) * 0.5 + 0.5;
    const edge = Math.pow(1 - Math.abs(Math.sin(t * Math.PI)), 3);
    const r = sstep(0.62, 0.8, rust[i]) + sstep(0.86, 1.0, y / size) * 0.5 * rust[i] * 2;
    let k = 0.72 + n[i] * 0.4 + rib * 0.18 - edge * 0.22 + fine[i] * 0.1;
    let R = rr * k, G = gg * k, B = bb * k;
    const rm = clamp(r);
    R = R * (1 - rm) + 120 * rm * k; G = G * (1 - rm) + 58 * rm * k; B = B * (1 - rm) + 28 * rm * k;
    return [R, G, B, 0.45 + n[i] * 0.3 + rm * 0.3, rib * 0.8 + fine[i] * 0.1];
  }, (c) => {
    c.strokeStyle = 'rgba(220,220,210,0.16)'; c.lineWidth = 1;
    for (let k = 0; k < 40; k++) { const x = rnd() * size, y = rnd() * size; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 12); c.stroke(); }
  });
}

export function woodPlanks(size = 512): PBR {
  const n = fbm(size, 4, 3), fine = fbm(size, 32, 2);
  const planks = 5, ph = size / planks;
  const base: number[] = []; for (let p = 0; p < planks; p++) base.push(0.8 + rnd() * 0.35);
  const grain = new Float32Array(size * planks); for (let i = 0; i < grain.length; i++) grain[i] = rnd();
  return build(size, 3, (x, y, i) => {
    const p = Math.floor(y / ph), ly = y - p * ph;
    const g = grain[p * size + ((x * 0.35) | 0) % size] * 0.5 + n[i] * 0.5;
    const stripe = Math.sin((ly / ph) * 20 + n[i] * 9 + p) * 0.5 + 0.5;
    let k = base[p] * (0.62 + g * 0.35 + stripe * 0.14);
    let gap = 0; if (ly < 3 || ly > ph - 2) { k *= 0.35; gap = 1; }
    return [150 * k, 100 * k, 56 * k, 0.78 - fine[i] * 0.2, gap ? 0 : 0.5 + stripe * 0.3 + fine[i] * 0.2];
  }, (c) => {
    c.fillStyle = 'rgba(30,26,22,0.8)';
    for (let p = 0; p < planks; p++) for (const x of [14, size - 14]) { c.beginPath(); c.arc(x, p * ph + ph / 2, 3, 0, 6.3); c.fill(); }
  });
}

export function steelDoor(size = 512): PBR {
  const n = fbm(size, 6, 4), fine = fbm(size, 64, 2);
  return build(size, 4, (x, y, i) => {
    const bx = Math.min(x, size - 1 - x), by = Math.min(y, size - 1 - y), b = Math.min(bx, by);
    const frame = b < 34, inset = b < 40 && b >= 34;
    let k = 0.7 + n[i] * 0.3 + fine[i] * 0.1;
    let he = frame ? 0.8 : 0.4;
    if (inset) { k *= 0.5; he = 0.1; }
    // hazard stripes along the bottom
    let R = 52 * k, G = 66 * k, B = 68 * k;
    if (y > size * 0.84 && y < size * 0.95 && !frame) {
      const s = ((x + y) >> 5) & 1; if (s) { R = 220 * k; G = 170 * k; B = 20 * k; } else { R = 20; G = 20; B = 20; }
    }
    return [R, G, B, 0.42 + n[i] * 0.25, he];
  }, (c) => {
    c.fillStyle = 'rgba(160,170,170,0.55)';
    for (let k = 0; k < 16; k++) for (const [rx, ry] of [[22, 22 + k * 30], [size - 22, 22 + k * 30]]) { c.beginPath(); c.arc(rx, ry, 3.2, 0, 6.3); c.fill(); }
    c.fillStyle = 'rgba(230,230,220,0.55)'; c.font = 'bold 56px Arial'; c.textAlign = 'center';
    c.fillText('SECURE', size / 2, size * 0.42); c.font = 'bold 30px Arial'; c.fillText('AUTHORIZED ONLY', size / 2, size * 0.52);
  });
}

export function fabric(size = 128): THREE.CanvasTexture {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = ((x >> 1) + (y >> 1)) % 2 ? 0.6 : 0.3 + rnd() * 0.1;
  return tex(normalFrom(h, size, 1.6), false);
}
export function brushed(size = 256): THREE.CanvasTexture {
  const n = fbm(size, 2, 2), h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = n[(y >> 3) * size + x] * 0.6 + rnd() * 0.1;
  return tex(normalFrom(h, size, 1.2), false);
}

export function sign(lines: string[], bg: string, fg: string, w = 256, h = 128): THREE.CanvasTexture {
  const c = cv(w, h), x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const fs = Math.min(46, (h - 24) / lines.length - 6);
  lines.forEach((l, i) => { x.font = `bold ${fs}px Arial`; x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (fs + 6)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function repeat(p: PBR, rx: number, ry: number): PBR {
  for (const t of [p.map, p.normalMap, p.roughnessMap]) t.repeat.set(rx, ry);
  return p;
}

// ---------------- DEAD SECTOR additions ----------------
/** Wet metal grating floor, tile = 4 world units. */
export function grateFloor(size = 512): PBR {
  const n = fbm(size, 4, 4), wet = fbm(size, 3, 3), rust = fbm(size, 5, 3), fine = fbm(size, 64, 2);
  const cell = size / 8;
  return build(size, 1.8, (x, y, i) => {
    const lx = x % cell, ly = y % cell;
    const bar = lx < 5 || ly < 5;
    const seam = x < 3 || y < 3;
    const plate = Math.floor(x / (size / 2)) + Math.floor(y / (size / 2));
    const dia = ((lx + ly) % 32) < 4 || ((lx - ly + 320) % 32) < 4;
    const w = sstep(0.52, 0.66, wet[i]), r = sstep(0.8, 0.92, rust[i]) * 0.6;
    let v = 78 + n[i] * 34 + fine[i] * 14 + (plate % 2) * 6;
    if (!bar && dia) v *= 1.18;
    if (bar) v *= 0.72;
    if (seam) v *= 0.45;
    v *= 1 - 0.3 * w;
    const R = v * (1 - r) + v * 1.25 * r, G = v * 1.02 * (1 - r) + v * 0.68 * r, B = v * 1.08 * (1 - r) + v * 0.45 * r;
    return [R, G, B, 0.55 - w * 0.35 + r * 0.35 + fine[i] * 0.1, seam ? 0 : bar ? 0.35 : dia ? 0.75 : 0.55];
  });
}
/** Reinforced wall panel for a 2x3 face: grime top, panel seams, rivets, hazard band at bottom. */
export function wallPanelHaz(size = 512, cracked = false): PBR {
  const n = fbm(size, 4, 4), fine = fbm(size, 48, 2), grime = fbm(size, 3, 3);
  return build(size, cracked ? 4 : 2.6, (x, y, i) => {
    const vy = y / size;
    const seamV = Math.abs(x - size / 2) < 3 || x < 3 || x > size - 4, seamH = Math.abs(vy - 0.45) < 0.008;
    let v = 96 + n[i] * 34 + fine[i] * 10;
    v *= 0.75 + 0.25 * (1 - sstep(0.0, 0.25, 0.25 - vy) * grime[i]);
    let R = v * 0.92, G = v * 0.97, B = v * 1.02, he = 0.6 + n[i] * 0.2;
    if (seamV || seamH) { R *= 0.5; G *= 0.5; B *= 0.5; he = 0.1; }
    if (vy > 0.8) { const s = ((x + y) >> 5) & 1; if (s) { R = 205; G = 158; B = 24; } else { R = G = B = 22; } R *= 0.75 + n[i] * 0.3; G *= 0.75 + n[i] * 0.3; he = 0.5; }
    if (vy > 0.78 && vy < 0.8) { R = G = B = 30; he = 0.2; }
    return [R, G, B, 0.5 + fine[i] * 0.3, he];
  }, (c) => {
    c.fillStyle = 'rgba(175,185,195,0.55)';
    for (const ry of [0.06, 0.4, 0.5, 0.74]) for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(14 + k * (size - 28) / 5, ry * size, 3, 0, 6.3); c.fill(); }
    if (cracked) {
      c.strokeStyle = 'rgba(8,8,8,0.9)'; c.lineWidth = 3;
      for (let k = 0; k < 5; k++) {
        let px = size * (0.3 + R() * 0.4), py = size * (0.2 + R() * 0.4); c.beginPath(); c.moveTo(px, py);
        for (let s = 0; s < 9; s++) { px += (R() - 0.5) * 90; py += (R() - 0.3) * 60; c.lineTo(px, py); }
        c.stroke();
      }
      c.strokeStyle = 'rgba(255,150,60,0.25)'; c.lineWidth = 1; c.stroke();
    }
  });
}
/** White splat with droplets (alpha), tinted per instance. */
export function splatTex(kind: 0 | 1): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  if (kind === 0) {
    for (let k = 0; k < 9; k++) { x.beginPath(); x.arc(S / 2 + (R() - 0.5) * 70, S / 2 + (R() - 0.5) * 70, 18 + R() * 40, 0, 6.3); x.fill(); }
    for (let k = 0; k < 36; k++) { const a = R() * 6.28, d = 60 + R() * 60; x.beginPath(); x.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, 2 + R() * 7, 0, 6.3); x.fill(); }
  } else {
    x.translate(S / 2, S / 2); x.rotate(0.2);
    for (let k = 0; k < 14; k++) { x.beginPath(); x.ellipse(-80 + k * 12, (R() - 0.5) * 16, 16 + R() * 10, 9 + R() * 8, 0, 0, 6.3); x.fill(); }
    for (let k = 0; k < 20; k++) { x.beginPath(); x.arc(-100 + R() * 220, (R() - 0.5) * 50, 2 + R() * 5, 0, 6.3); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Sci-fi supply crate side: steel panel, frame, corner hazard stripes, stencil. */
export function crateTex(variant: 0 | 1): PBR {
  const size = 256, n = fbm(size, 4, 3), fine = fbm(size, 32, 2);
  const base = variant ? [74, 82, 62] : [62, 70, 80];
  return build(size, 3, (x, y, i) => {
    const b = Math.min(x, y, size - 1 - x, size - 1 - y), frame = b < 18, groove = b >= 18 && b < 22;
    let k = 0.72 + n[i] * 0.35 + fine[i] * 0.1; let he = frame ? 0.8 : 0.45;
    if (groove) { k *= 0.45; he = 0.1; }
    let R = base[0] * k, G = base[1] * k, B = base[2] * k;
    const corner = (x < 60 && y < 60 && x + y < 70) || (x > size - 60 && y > size - 60 && x + y > size * 2 - 72);
    if (frame && corner) { if (((x + y) >> 3) & 1) { R = 210; G = 160; B = 25; } else { R = G = B = 22; } }
    return [R, G, B, 0.45 + n[i] * 0.3, he];
  }, (c) => {
    c.fillStyle = 'rgba(200,205,210,0.6)'; for (const [px, py] of [[9, 9], [size - 9, 9], [9, size - 9], [size - 9, size - 9], [size / 2, 9], [size / 2, size - 9]]) { c.beginPath(); c.arc(px, py, 3, 0, 6.3); c.fill(); }
    c.fillStyle = variant ? 'rgba(235,225,180,0.75)' : 'rgba(220,230,240,0.7)'; c.font = 'bold 30px Arial'; c.textAlign = 'center';
    c.fillText(variant ? 'BIO-MED' : 'AMMO', size / 2, size / 2 - 4); c.font = 'bold 16px Arial'; c.fillText(variant ? 'CLASS B // 04' : '5.56 // SL-04', size / 2, size / 2 + 22);
    c.fillStyle = variant ? 'rgba(60,255,120,0.9)' : 'rgba(255,190,40,0.9)'; c.fillRect(size / 2 - 22, size - 48, 44, 6);
  });
}
/** Blast door leaf: heavy steel with yellow chevrons. */
export function blastDoorTex(): PBR {
  const size = 512, n = fbm(size, 5, 4), fine = fbm(size, 48, 2);
  return build(size, 3.5, (x, y, i) => {
    let k = 0.6 + n[i] * 0.35 + fine[i] * 0.1, he = 0.5;
    let R = 70 * k, G = 76 * k, B = 84 * k;
    const band = y > size * 0.38 && y < size * 0.62;
    if (band) { const s = ((x + Math.abs(y - size / 2) * 1.2) >> 5) & 1; if (s) { R = 215; G = 165; B = 25; } else { R = G = B = 25; } he = 0.6; }
    if (y % 128 < 4 || x < 6 || x > size - 7) { R *= 0.4; G *= 0.4; B *= 0.4; he = 0.05; }
    return [R, G, B, 0.35 + n[i] * 0.25, he];
  });
}
export function screenTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d')!;
  x.fillStyle = '#021a10'; x.fillRect(0, 0, 256, 160); x.fillStyle = '#3dff8a'; x.font = 'bold 14px monospace';
  ['SUB-LEVEL 04 // SEC-NET', '> CONTAINMENT: BREACHED', '> SECTORS SEALED: 4', '> BIO-SIGNS: 200+', '> EXTRACTION LIFT: OFFLINE', '_'].forEach((l, i) => x.fillText(l, 10, 22 + i * 22));
  x.strokeStyle = '#3dff8a'; x.strokeRect(3, 3, 250, 154);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
