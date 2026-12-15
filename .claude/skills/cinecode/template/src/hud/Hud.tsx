// HUD под мобильный YouTube (Vibrant): заголовки Rubik 900 с градиентом жёлтый → оранжевый и плотной обводкой,
// плашки/бейджи/счётчики Montserrat 700 с неоновой рамкой, субтитры — крупный белый с толстой обводкой,
// ключевые слова цветом, низ субтитров не ниже 15% от края кадра. Появление — пружины (popIn).
import '@fontsource/rubik/900.css';
import '@fontsource/montserrat/700.css';
import React from 'react';
import { useCurrentFrame, useVideoConfig, interpolate } from 'remotion';
import { popIn } from '../cinematic/springs';
import { STYLES, StyleName, DEFAULT_STYLE, PALETTE } from '../cinematic/style';

const strokeLayer = (px: number, color: string): React.CSSProperties => ({
  WebkitTextStroke: `${px}px ${color}`, color, position: 'absolute', inset: 0, paintOrder: 'stroke fill',
});

// Заголовок: два слоя — снизу обводка + тень, сверху градиентная заливка (background-clip: text)
export function Title({ text, sub, from, to, y = 38, size = 9, style = DEFAULT_STYLE }:
  { text: string; sub?: string; from: number; to: number; y?: number; size?: number; style?: StyleName }) {
  const frame = useCurrentFrame(); const { fps, height } = useVideoConfig();
  if (frame < from || frame >= to) return null;
  const T = STYLES[style].type.title;
  const k = popIn(frame, fps, from), out = interpolate(frame, [to - 8, to], [1, 0], { extrapolateLeft: 'clamp' });
  const px = (size / 100) * height, sw = px * 0.12;
  const base: React.CSSProperties = { fontFamily: T.family, fontWeight: T.weight, fontSize: px, lineHeight: 1.0, letterSpacing: '0.01em', textTransform: 'uppercase', whiteSpace: 'pre' };
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: `${y}%`, textAlign: 'center', transform: `translateY(-50%) scale(${0.6 + 0.4 * k}) rotate(${(1 - k) * -4}deg)`, opacity: Math.min(k * 1.5, 1) * out }}>
      <div style={{ position: 'relative', display: 'inline-block' }}>
        <span style={{ ...base, ...strokeLayer(sw * 2, T.stroke), textShadow: `0 ${px * 0.07}px 0 ${T.stroke}` }}>{text}</span>
        <span style={{ ...base, position: 'relative', background: `linear-gradient(180deg, ${T.gradient[0]} 15%, ${T.gradient[1]} 90%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{text}</span>
      </div>
      {sub && <div style={{ ...base, fontSize: px * 0.36, color: '#fff', marginTop: px * 0.12, position: 'relative' }}>
        <span style={{ ...base, fontSize: px * 0.36, ...strokeLayer(px * 0.05, T.stroke) }}>{sub}</span><span style={{ position: 'relative' }}>{sub}</span></div>}
    </div>
  );
}

// Бейдж / плашка / счётчик: Montserrat 700, неоновая рамка, чёткий контраст
export function Badge({ label, value, color = PALETTE.neonGreen, from, to, x = 3, y = 4, anchor = 'left', style = DEFAULT_STYLE }:
  { label: string; value?: string; color?: string; from: number; to: number; x?: number; y?: number; anchor?: 'left' | 'right'; style?: StyleName }) {
  const frame = useCurrentFrame(); const { fps, height } = useVideoConfig();
  if (frame < from || frame >= to) return null;
  const U = STYLES[style].type.ui, u = height / 100;
  const k = popIn(frame, fps, from);
  return (
    <div style={{ position: 'absolute', top: `${y}%`, [anchor]: `${x}%`, transform: `scale(${k})`, transformOrigin: anchor === 'left' ? 'left top' : 'right top',
      display: 'flex', alignItems: 'center', gap: u * 1.2, padding: `${u * 1}px ${u * 2}px`, borderRadius: u * 1.4,
      background: 'rgba(26,26,34,.88)', border: `${u * 0.35}px solid ${color}`, boxShadow: `0 0 ${u * 1.6}px ${color}, inset 0 0 ${u * 0.8}px ${color}66`,
      fontFamily: U.family, fontWeight: U.weight, color: '#fff', fontSize: u * 3.2, letterSpacing: '0.04em', textTransform: 'uppercase' } as React.CSSProperties}>
      <span style={{ color }}>{label}</span>{value != null && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{value}</span>}
    </div>
  );
}

// Субтитры: *слово* — ключевое (золото), !слово! — опасность (красный). Низ блока — ровно 15% от края.
export type Cue = { from: number; to: number; text: string };
export function Subtitles({ cues, style = DEFAULT_STYLE }: { cues: Cue[]; style?: StyleName }) {
  const frame = useCurrentFrame(); const { height } = useVideoConfig();
  const cue = cues.find(c => frame >= c.from && frame < c.to); if (!cue) return null;
  const S = STYLES[style].type.subs, px = (S.sizePct / 100) * height;
  const parts = cue.text.split(/(\*[^*]+\*|![^!]+!)/g).filter(Boolean).map((p, i) => {
    const hot = p.startsWith('*'), danger = p.startsWith('!'), w = hot || danger ? p.slice(1, -1) : p;
    return <span key={i} style={{ color: hot ? S.hot : danger ? S.danger : '#fff', textShadow: hot || danger ? `0 0 ${px * 0.35}px ${(hot ? S.hot : S.danger)}aa, 0 ${px * 0.08}px 0 ${S.stroke}` : `0 ${px * 0.08}px 0 ${S.stroke}` }}>{w}</span>;
  });
  return (
    <div style={{ position: 'absolute', left: '8%', right: '8%', bottom: `${S.bottomPct}%`, textAlign: 'center',
      fontFamily: S.family, fontWeight: S.weight, fontSize: px, lineHeight: 1.15, color: '#fff', wordSpacing: '0.22em', letterSpacing: '0.01em',
      WebkitTextStroke: `${px * 0.16}px ${S.stroke}`, paintOrder: 'stroke fill' } as React.CSSProperties}>{parts}</div>
  );
}
