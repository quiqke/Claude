// <CinematicEffects /> — киношная пост-обработка по умолчанию для всех Roblox-мультиков.
// AO в стыках блоков → Bloom только для «горячих» материалов (emissive > 1, toneMapped={false}) →
// ACES Filmic → виньетка по настроению → короткие глитчи и DOF крупных планов по director.json.
import React, { useMemo } from 'react';
import { Vector2 } from 'three';
import { useCurrentFrame } from 'remotion';
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, ChromaticAberration, DepthOfField } from '@react-three/postprocessing';
import { ToneMappingMode, BlendFunction } from 'postprocessing';
import { Director, moodAt, glitchAt, dofAt } from './director';

export type CinematicEffectsProps = {
  director: Director;
  ao?: { aoRadius?: number; intensity?: number } | false;
  bloomIntensity?: number;        // множитель к bloom настроения
  vignetteBoost?: number;         // добавка к тёмности виньетки (напряжённые сцены)
  quality?: 'draft' | 'final';    // draft: без AO и с низким multisampling — для быстрых проверок
};

export function CinematicEffects({ director, ao = {}, bloomIntensity = 1, vignetteBoost = 0, quality = 'final' }: CinematicEffectsProps) {
  const frame = useCurrentFrame();
  const m = moodAt(director, frame);
  const glitch = glitchAt(director, frame);
  const dof = dofAt(director, frame);
  const caOffset = useMemo(() => new Vector2(), []);
  caOffset.set(0.004 * glitch, 0.0025 * glitch);

  const effects: React.ReactElement[] = [];
  if (ao !== false && quality === 'final') effects.push(<N8AO key="ao" aoRadius={ao.aoRadius ?? 0.5} intensity={ao.intensity ?? 1.5} halfRes={false} />);
  if (dof) effects.push(<DepthOfField key="dof" worldFocusDistance={dof.focusDistance ?? 6} worldFocusRange={2} focalLength={dof.focalLength ?? 0.02} bokehScale={dof.bokehScale ?? 3} />);
  effects.push(<Bloom key="bloom" mipmapBlur luminanceThreshold={1} intensity={0.8 * (m.bloom / 0.8) * bloomIntensity} />);
  if (glitch > 0) effects.push(<ChromaticAberration key="ca" offset={caOffset} radialModulation={false} modulationOffset={0} blendFunction={BlendFunction.NORMAL} />);
  effects.push(<ToneMapping key="tm" mode={ToneMappingMode.ACES_FILMIC} />);
  effects.push(<Vignette key="vig" eskil={false} offset={0.2} darkness={Math.min(0.95, m.vignette + vignetteBoost)} />);

  return (
    <EffectComposer multisampling={quality === 'final' ? 4 : 0} enableNormalPass={false}>
      {effects}
    </EffectComposer>
  );
}
