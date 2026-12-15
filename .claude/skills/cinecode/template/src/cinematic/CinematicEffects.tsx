// <CinematicEffects /> — пост-обработка по стилю (по умолчанию VIBRANT — "Vibrant Roblox Style").
// Цепочка: N8AO (мягко, без затемнения) → DOF крупных планов → Bloom только для Glow (порог 1.8) →
// глитч → Exposure (toneMappingExposure 1.35–1.45) → ACES Filmic → HueSaturation → BrightnessContrast → лёгкая виньетка.
import React, { useMemo } from 'react';
import { Uniform, Vector2 } from 'three';
import { useCurrentFrame } from 'remotion';
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, ChromaticAberration, DepthOfField, HueSaturation, BrightnessContrast } from '@react-three/postprocessing';
import { ToneMappingMode, BlendFunction, Effect } from 'postprocessing';
import { Director, moodAt, glitchAt, dofAt } from './director';
import { STYLES, StyleName, DEFAULT_STYLE } from './style';

// Экспозиция до тон-маппинга (аналог toneMappingExposure для цепочки postprocessing)
class ExposureEffect extends Effect {
  constructor(exposure = 1) {
    super('ExposureEffect', /* glsl */`uniform float exposure;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb * exposure, inputColor.a); }`,
      { uniforms: new Map([['exposure', new Uniform(exposure)]]) });
  }
}
const Exposure = ({ value }: { value: number }) => {
  const fx = useMemo(() => new ExposureEffect(value), []);
  (fx.uniforms.get('exposure') as Uniform<number>).value = value;
  return <primitive object={fx} dispose={null} />;
};

export type CinematicEffectsProps = {
  director: Director;
  style?: StyleName;
  quality?: 'draft' | 'final';    // draft: без AO и multisampling — для быстрых проверок
  exposureBoost?: number;         // множитель экспозиции для отдельного плана (вспышка, молния)
};

export function CinematicEffects({ director, style = DEFAULT_STYLE, quality = 'final', exposureBoost = 1 }: CinematicEffectsProps) {
  const S = STYLES[style];
  const frame = useCurrentFrame();
  const m = moodAt(director, frame);
  const glitch = glitchAt(director, frame);
  const dof = dofAt(director, frame);
  const caOffset = useMemo(() => new Vector2(), []);
  caOffset.set(0.004 * glitch, 0.0025 * glitch);
  // в VIBRANT настроение не затемняет кадр: виньетка фиксированная и лёгкая; в NOIR — из настроения
  const vignette = style === 'vibrant' ? S.post.vignette : m.vignette;

  const effects: React.ReactElement[] = [];
  if (S.post.ao && quality === 'final') effects.push(<N8AO key="ao" aoRadius={S.post.ao.aoRadius} intensity={S.post.ao.intensity} halfRes={false} />);
  if (dof) effects.push(<DepthOfField key="dof" worldFocusDistance={dof.focusDistance ?? 6} worldFocusRange={2.5} focalLength={dof.focalLength ?? 0.02} bokehScale={dof.bokehScale ?? 2} />);
  effects.push(<Bloom key="bloom" mipmapBlur luminanceThreshold={S.post.bloom.luminanceThreshold} intensity={S.post.bloom.intensity} />);
  if (glitch > 0) effects.push(<ChromaticAberration key="ca" offset={caOffset} radialModulation={false} modulationOffset={0} blendFunction={BlendFunction.NORMAL} />);
  effects.push(<Exposure key="exp" value={S.exposure * exposureBoost} />);
  effects.push(<ToneMapping key="tm" mode={ToneMappingMode.ACES_FILMIC} />);
  if (S.post.hueSaturation) effects.push(<HueSaturation key="hs" saturation={S.post.hueSaturation} />);
  if (S.post.brightness || S.post.contrast) effects.push(<BrightnessContrast key="bc" brightness={S.post.brightness} contrast={S.post.contrast} />);
  if (vignette > 0) effects.push(<Vignette key="vig" eskil={false} offset={0.2} darkness={vignette} />);

  return (
    <EffectComposer multisampling={quality === 'final' ? 4 : 0} enableNormalPass={false}>
      {effects}
    </EffectComposer>
  );
}
