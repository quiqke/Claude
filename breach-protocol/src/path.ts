import { Level, W, H } from './level';
export interface V2 { x: number; z: number }

class Heap {
  a: number[] = []; f: Float32Array;
  constructor(f: Float32Array) { this.f = f; }
  push(n: number) { const a = this.a; a.push(n); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (this.f[a[p]] <= this.f[a[i]]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop(): number {
    const a = this.a, top = a[0], last = a.pop()!;
    if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && this.f[a[l]] < this.f[a[m]]) m = l; if (r < a.length && this.f[a[r]] < this.f[a[m]]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
}

const ok = (L: Level, x: number, z: number) => x >= 0 && z >= 0 && x < W && z < H && !L.blockMove[z * W + x];

function clear(L: Level, ax: number, az: number, bx: number, bz: number, r: number) {
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 0.2));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (L.hard(Math.floor(x + ox), Math.floor(z + oz))) return false;
  }
  return true;
}

export function findPath(L: Level, sx: number, sz: number, tx: number, tz: number): V2[] | null {
  const si = Math.floor(sz) * W + Math.floor(sx), ti = Math.floor(tz) * W + Math.floor(tx);
  if (!ok(L, Math.floor(tx), Math.floor(tz))) return null;
  if (si === ti) return [{ x: tx, z: tz }];
  const N = W * H, g = new Float32Array(N).fill(1e9), f = new Float32Array(N), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = new Heap(f);
  const hx = Math.floor(tx), hz = Math.floor(tz);
  g[si] = 0; f[si] = 0; heap.push(si);
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = false;
  while (heap.a.length) {
    const c = heap.pop();
    if (closed[c]) continue; closed[c] = 1;
    if (c === ti) { found = true; break; }
    const cx = c % W, cz = (c / W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = cx + D[k][0], nz = cz + D[k][1];
      if (!ok(L, nx, nz)) continue;
      if (k >= 4 && (!ok(L, cx + D[k][0], cz) || !ok(L, cx, cz + D[k][1]))) continue;
      const ni = nz * W + nx; if (closed[ni]) continue;
      let cost = k < 4 ? 1 : 1.414;
      if (L.closedDoorAt(nx, nz)) cost += 4;
      if (!ok(L, nx + 1, nz) || !ok(L, nx - 1, nz) || !ok(L, nx, nz + 1) || !ok(L, nx, nz - 1)) cost += 0.45;
      const ng = g[c] + cost;
      if (ng < g[ni]) { g[ni] = ng; came[ni] = c; f[ni] = ng + Math.hypot(nx - hx, nz - hz); heap.push(ni); }
    }
  }
  if (!found) return null;
  const cells: V2[] = [];
  for (let c = ti; c !== -1 && c !== si; c = came[c]) cells.push({ x: (c % W) + 0.5, z: ((c / W) | 0) + 0.5 });
  cells.reverse();
  cells[cells.length - 1] = { x: tx, z: tz };
  const pts: V2[] = [{ x: sx, z: sz }, ...cells];
  const out: V2[] = [];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(L, pts[i].x, pts[i].z, pts[j].x, pts[j].z, 0.34)) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}

/** Nearest walkable cell centre to (x,z) that keeps `minD` from every point in `avoid`. */
export function nearestFree(L: Level, x: number, z: number, avoid: V2[], minD: number): V2 | null {
  for (let r = 0; r <= 6; r++) {
    let best: V2 | null = null, bd = 1e9;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const cx = Math.floor(x) + dx, cz = Math.floor(z) + dz;
      if (!ok(L, cx, cz) || L.closedDoorAt(cx, cz)) continue;
      const px = cx + 0.5, pz = cz + 0.5;
      if (avoid.some((a) => Math.hypot(a.x - px, a.z - pz) < minD)) continue;
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz }; }
    }
    if (best) return best;
  }
  return null;
}
