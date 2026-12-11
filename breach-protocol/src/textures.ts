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
