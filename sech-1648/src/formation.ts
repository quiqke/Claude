import type { Unit, Formation } from './entities';
import type { UnitKind } from './config';

export interface Slot { u: Unit; x: number; z: number; rot: number }

const PRIORITY: Record<UnitKind, number> = { pike: 0, musket: 1, villager: 2, cannon: 3, cavalry: 4 };
const SPACING: Record<UnitKind, number> = { pike: 1.45, musket: 1.5, villager: 1.6, cannon: 4.2, cavalry: 2.5 };

/**
 * Расставить отряд вокруг точки (cx, cz) лицом в направлении (fx, fz).
 * Шеренга: блоки по типам (пики впереди, мушкеты за ними, пушки и конница позади).
 * Каре: полые кольца, пики снаружи, все лицом наружу. Свободный: разреженная сетка.
 */
export function formationSlots(units: Unit[], cx: number, cz: number, fx: number, fz: number, type: Formation): Slot[] {
  const fl = Math.hypot(fx, fz) || 1;
  fx /= fl; fz /= fl;
  const rx = -fz, rz = fx; // «вправо»
  const face = Math.atan2(fx, fz);
  const out: Slot[] = [];
  const sorted = [...units].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);

  // проекции для минимизации пересечений
  const proj = (u: Unit) => ({ f: (u.x - cx) * fx + (u.z - cz) * fz, r: (u.x - cx) * rx + (u.z - cz) * rz });

  if (type === 'square' && units.length >= 4) {
    const n = units.length;
    let k = 2;
    const cap = (k: number) => {
      let c = 0;
      for (let i = 0; i < 2; i++) { const m = k - 2 * i; if (m <= 0) break; c += m === 1 ? 1 : 4 * (m - 1); }
      return c;
    };
    while (cap(k) < n) k++;
    const sp = 1.75;
    const pos: { a: number; b: number; ring: number }[] = [];
    for (let i = 0; i < 2 && pos.length < n; i++) {
      const m = k - 2 * i;
      if (m <= 0) break;
      const h = (m - 1) / 2;
      if (m === 1) { pos.push({ a: 0, b: 0, ring: i }); continue; }
      for (let s = 0; s < m - 1; s++) {
        pos.push({ a: -h + s, b: -h, ring: i });
        pos.push({ a: h, b: -h + s, ring: i });
        pos.push({ a: h - s, b: h, ring: i });
        pos.push({ a: -h, b: h - s, ring: i });
      }
    }
    // пушки/конница в центр, пики по внешнему кольцу
    const order = [...sorted];
    const used = pos.slice(0, n);
    // назначение по углу, чтобы не перебегали
    const ringsSlots = used.map((p, i) => ({ p, i, ang: Math.atan2(p.a, p.b) }));
    const assigned: { u: Unit; p: { a: number; b: number; ring: number } }[] = [];
    let idx = 0;
    for (let ring = 0; ring < 2; ring++) {
      const rs = ringsSlots.filter((s) => s.p.ring === ring).sort((a, b) => a.ang - b.ang);
      const us = order.slice(idx, idx + rs.length);
      idx += rs.length;
      us.sort((a, b) => Math.atan2(proj(a).r, proj(a).f) - Math.atan2(proj(b).r, proj(b).f));
      // сдвиг, при котором суммарная дистанция минимальна — грубо: по углу
      for (let i = 0; i < us.length; i++) assigned.push({ u: us[i], p: rs[i].p });
    }
    for (const { u, p } of assigned) {
      const lx = p.a * sp, lz = p.b * sp; // a — вдоль «вправо», b — вдоль «вперёд»
      const x = cx + rx * lx + fx * lz, z = cz + rz * lx + fz * lz;
      const outward = Math.hypot(lx, lz) < 0.1 ? face : Math.atan2(rx * lx + fx * lz, rz * lx + fz * lz);
      out.push({ u, x, z, rot: outward });
    }
    return out;
  }

  // группы по типу
  const groups = new Map<UnitKind, Unit[]>();
  for (const u of sorted) {
    let g = groups.get(u.kind);
    if (!g) groups.set(u.kind, (g = []));
    g.push(u);
  }
  let depth = 0;
  const loose = type === 'loose';
  for (const [kind, g] of groups) {
    const sp = SPACING[kind] * (loose ? 2.1 : 1);
    const n = g.length;
    const maxCols = loose ? Math.ceil(Math.sqrt(n * 1.6)) : kind === 'cannon' ? 6 : 22;
    const cols = Math.min(n, maxCols);
    const ranks = Math.ceil(n / cols);
    // юниты: по глубине (кто ближе к цели — в первые шеренги), затем по ширине
    const us = [...g].sort((a, b) => proj(b).f - proj(a).f);
    for (let rk = 0; rk < ranks; rk++) {
      const row = us.slice(rk * cols, rk * cols + cols).sort((a, b) => proj(a).r - proj(b).r);
      const w = row.length;
      for (let i = 0; i < w; i++) {
        let lx = (i - (w - 1) / 2) * sp;
        let lz = -(depth + rk * sp * (kind === 'pike' || kind === 'musket' ? 0.85 : 1));
        if (loose) { lx += (Math.random() - 0.5) * sp * 0.4; lz += (Math.random() - 0.5) * sp * 0.4; }
        out.push({ u: row[i], x: cx + rx * lx + fx * lz, z: cz + rz * lx + fz * lz, rot: face });
      }
    }
    depth += ranks * sp * 0.9 + 0.8;
  }
  // центрируем по глубине
  const shift = (depth - 0.8) / 2;
  for (const s of out) { s.x += fx * shift; s.z += fz * shift; }
  return out;
}
