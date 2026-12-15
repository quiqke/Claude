// Пресеты визуала. ПО УМОЛЧАНИЮ — VIBRANT ("Vibrant Roblox Style"): яркий, сочный, высококонтрастный
// 3D-стиль для YouTube, который читается на экране смартфона. NOIR — прежний мрачный пресет (только по запросу).
// Все компоненты шаблона (CinematicEffects, CinematicLights, BlockyRig, HUD) берут параметры отсюда.

export const PALETTE = {
  fieryGold: '#FFC814',      // Fiery Gold — заголовки, награды, тёплые акценты
  actionRed: '#E62E2D',      // Action Red — опасность, ключевые слова-угрозы
  skyBlue: '#2D9CDB',        // Bright Sky Blue — холодные акценты, рамки
  neonGreen: '#2EE64B',      // Neon Badge Green — бейджи, «успех», счётчики
  ink: '#1A1A22',            // Outline Ink — обводки и «чёрный» (чистый #000 не используем)
  // фоны и поверхности: глубокие цветные вместо серых/чёрных
  indigo: '#2B2F7A', nightBlue: '#1E2A6A', burgundy: '#7A2230', emerald: '#17765A', warmWood: '#B0642C', cream: '#F4ECDC',
} as const;

export type StylePreset = {
  name: string;
  exposure: number;                                   // toneMappingExposure (ACES Filmic)
  hemi: { sky: string; ground: string; intensity: number };
  key: { color: string; intensity: number; position: [number, number, number] };   // тёплый directional с тенями
  faceFill: { color: string; intensity: number };     // мягкий фронтальный на лице каждого героя
  rim: { color: string; intensity: number };          // цветной контровой — отделяет силуэт от фона
  background: { day: string; night: string };
  env: { preset: 'night' | 'city' | 'sunset' | 'dawn' | 'studio'; intensity: number };
  fog: { density: number } | null;                    // null — без тумана
  post: {
    ao: { intensity: number; aoRadius: number } | false;
    bloom: { luminanceThreshold: number; intensity: number };
    hueSaturation: number;                            // HueSaturation saturation
    brightness: number; contrast: number;             // BrightnessContrast
    vignette: number;                                 // Vignette darkness (0 — выкл.)
  };
  plastic: { roughness: number; metalness: number; clearcoat: number };
  type: {
    title: { family: string; weight: number; gradient: [string, string]; stroke: string };
    ui: { family: string; weight: number };
    subs: { family: string; weight: number; sizePct: number; stroke: string; bottomPct: number; hot: string; danger: string };
  };
};

export const VIBRANT: StylePreset = {
  name: 'Vibrant Roblox Style',
  exposure: 1.4,                                      // допустимо 1.35–1.45
  hemi: { sky: '#87CEEB', ground: '#FFE4B5', intensity: 1.3 },
  key: { color: '#FFF0D6', intensity: 1.7, position: [8, 14, 10] },
  faceFill: { color: '#FFE2BF', intensity: 2.5 },
  rim: { color: '#7FC8FF', intensity: 10 },
  background: { day: '#8FD3F4', night: '#1A2152' },   // после экспозиции 1.4 и HueSat +0.18 — глубокий индиго
  env: { preset: 'city', intensity: 0.7 },
  fog: null,
  post: {
    ao: { intensity: 0.4, aoRadius: 0.35 },
    bloom: { luminanceThreshold: 1.8, intensity: 0.3 },
    hueSaturation: 0.18,
    brightness: 0.05, contrast: 0.08,
    vignette: 0.15,
  },
  plastic: { roughness: 0.4, metalness: 0.05, clearcoat: 0.5 },
  type: {
    title: { family: 'Rubik', weight: 900, gradient: [PALETTE.fieryGold, '#FF7A1A'], stroke: PALETTE.ink },
    ui: { family: 'Montserrat', weight: 700 },
    subs: { family: 'Rubik', weight: 900, sizePct: 5.4, stroke: PALETTE.ink, bottomPct: 15, hot: PALETTE.fieryGold, danger: PALETTE.actionRed },
  },
};

// Прежний «кино-нуар»: тёмный, с туманом и тяжёлой виньеткой. Только если пользователь просит мрачный стиль.
export const NOIR: StylePreset = {
  ...VIBRANT,
  name: 'Noir',
  exposure: 1.0,
  hemi: { sky: '#3a4f80', ground: '#120f14', intensity: 0.25 },
  key: { color: '#ffd9a0', intensity: 1.2, position: [-6, 14, 6] },
  faceFill: { color: '#ffe2bf', intensity: 1.5 },
  rim: { color: '#cfe0ff', intensity: 8 },
  background: { day: '#3a4a5a', night: '#05070c' },
  env: { preset: 'night', intensity: 0.2 },
  fog: { density: 0.03 },
  post: { ao: { intensity: 1.5, aoRadius: 0.5 }, bloom: { luminanceThreshold: 1, intensity: 0.8 }, hueSaturation: 0, brightness: 0, contrast: 0, vignette: 0.6 },
};

export const STYLES = { vibrant: VIBRANT, noir: NOIR };
export type StyleName = keyof typeof STYLES;
export const DEFAULT_STYLE: StyleName = 'vibrant';
