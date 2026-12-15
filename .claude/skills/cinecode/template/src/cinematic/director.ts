// director.json → что включать в кадре: настроение (свет/виньетка/туман), глитчи, DOF крупных планов.
// Все времена — в кадрах композиции. Чистые функции от frame: рендер детерминирован.
import { interpolate } from 'remotion';

export type Mood = 'calm' | 'tension' | 'climax' | 'dark' | 'dawn';

export type Director = {
  moods: { from: number; mood: Mood }[];                 // трек настроения, переходы плавные (fade кадров)
  glitch?: { from: number; to: number; amount?: number }[];  // короткие ChromaticAberration-вспышки
  dof?: { from: number; to: number; focusDistance?: number; focalLength?: number; bokehScale?: number }[];
  fade?: number;
};

// Настроение → параметры кадра. vignette — тёмность виньетки, fog — плотность FogExp2, env — сила окружения,
// key/fill/rim — множители света, bloom — сила свечения, tint — цвет тумана/фона.
export const MOODS: Record<Mood, { vignette: number; fog: number; env: number; key: number; fill: number; rim: number; bloom: number; tint: string }> = {
  calm:    { vignette: 0.45, fog: 0.018, env: 0.35, key: 1.0, fill: 0.6, rim: 0.6, bloom: 0.6, tint: '#1a2233' },
  tension: { vignette: 0.6,  fog: 0.03,  env: 0.2,  key: 0.8, fill: 0.35, rim: 1.0, bloom: 0.8, tint: '#0f1626' },
  climax:  { vignette: 0.75, fog: 0.04,  env: 0.15, key: 0.6, fill: 0.2, rim: 1.6, bloom: 1.1, tint: '#1a0b10' },
  dark:    { vignette: 0.85, fog: 0.05,  env: 0.08, key: 0.25, fill: 0.1, rim: 0.8, bloom: 1.2, tint: '#05070c' },
  dawn:    { vignette: 0.35, fog: 0.022, env: 0.6,  key: 1.3, fill: 0.7, rim: 0.4, bloom: 0.5, tint: '#3a2a22' },
};

type MoodParams = (typeof MOODS)[Mood];
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function moodAt(d: Director, frame: number): MoodParams & { mood: Mood } {
  const tr = [...d.moods].sort((a, b) => a.from - b.from);
  let i = 0;
  while (i + 1 < tr.length && tr[i + 1].from <= frame) i++;
  const cur = tr[i], prev = tr[i - 1];
  const fade = d.fade ?? 18;
  const k = prev ? interpolate(frame, [cur.from, cur.from + fade], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
  const A = MOODS[prev ? prev.mood : cur.mood], B = MOODS[cur.mood];
  const out = {} as MoodParams;
  for (const key of Object.keys(B) as (keyof MoodParams)[]) {
    (out as Record<string, unknown>)[key] = typeof B[key] === 'number' ? lerp(A[key] as number, B[key] as number, k) : (k < 0.5 ? A[key] : B[key]);
  }
  return { ...out, mood: cur.mood };
}

// Глитч: 0…1 с резкой атакой и быстрым спадом внутри окна.
export function glitchAt(d: Director, frame: number): number {
  for (const g of d.glitch ?? []) {
    if (frame >= g.from && frame < g.to) {
      const k = (frame - g.from) / Math.max(1, g.to - g.from);
      return (g.amount ?? 1) * (1 - k) * (0.6 + 0.4 * Math.abs(Math.sin(frame * 12.9898)));
    }
  }
  return 0;
}

export function dofAt(d: Director, frame: number) {
  return (d.dof ?? []).find(o => frame >= o.from && frame < o.to) ?? null;
}
