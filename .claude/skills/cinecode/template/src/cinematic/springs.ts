// «Juice»: пружины Remotion вместо линейного interpolate — повороты головы, смена эмоций, HUD, камера.
import { spring, SpringConfig } from 'remotion';

export const SPRING = {
  head:   { damping: 14, stiffness: 120, mass: 0.8 } as Partial<SpringConfig>,   // поворот головы: лёгкий перелёт
  pop:    { damping: 9, stiffness: 220, mass: 0.6 } as Partial<SpringConfig>,    // смена эмоции / появление HUD
  camera: { damping: 26, stiffness: 60, mass: 1.2 } as Partial<SpringConfig>,    // камера: мягко, без дрожи
};

// Значение по ключам [{ at: кадр, v: значение }]: между ключами — пружина от предыдущего к следующему.
export function springKeys(frame: number, fps: number, keys: { at: number; v: number }[], config = SPRING.head): number {
  if (!keys.length) return 0;
  let v = keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const k = spring({ frame: frame - keys[i].at, fps, config });
    v = v + (keys[i].v - v) * k;
  }
  return v;
}

// Появление (HUD/эмоция): масштаб с перелётом 0 → 1 с кадра `at`.
export const popIn = (frame: number, fps: number, at: number) => spring({ frame: frame - at, fps, config: SPRING.pop });
