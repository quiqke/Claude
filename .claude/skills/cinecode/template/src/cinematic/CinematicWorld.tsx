// Свет, тени и «объёмный воздух»: SoftShadows (PCSS), окружение для отражений, FogExp2,
// аддитивные конусы света, пыль в воздухе, дождь/снег на InstancedMesh.
// ВАЖНО: всё анимированное считается от useCurrentFrame(), а не от clock/useFrame —
// при рендере Remotion сам вызывает advance(performance.now()), и время R3F «плывёт».
import React, { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { SoftShadows, Environment, Lightformer } from '@react-three/drei';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { STYLES, StyleName, DEFAULT_STYLE } from './style';

// ── мягкие тени: SoftShadows один раз на сцену; у Canvas должно быть shadows
export const CinematicShadows = ({ size = 25, samples = 16 }: { size?: number; samples?: number }) => (
  <SoftShadows size={size} samples={samples} focus={0.5} />
);

// ── окружение: preset (HDR с CDN drei-assets) или офлайн-набор Lightformer'ов той же «погоды».
// offline=true по умолчанию: рендер не зависит от сети и всегда одинаков.
type EnvPreset = 'night' | 'city' | 'sunset' | 'dawn' | 'warehouse' | 'apartment' | 'studio' | 'park' | 'forest' | 'lobby';
const OFFLINE: Record<string, { sky: string; ground: string; panels: { color: string; i: number; pos: [number, number, number]; scale: [number, number] }[] }> = {
  night:  { sky: '#0b1430', ground: '#05060a', panels: [{ color: '#ffb46b', i: 2.5, pos: [-6, 2, -4], scale: [2, 4] }, { color: '#7aa2ff', i: 1.5, pos: [6, 5, 3], scale: [6, 2] }, { color: '#ff3d6e', i: 1.2, pos: [0, 2, 8], scale: [3, 1] }] },
  sunset: { sky: '#ff9a5a', ground: '#2a1a14', panels: [{ color: '#ffd2a0', i: 4, pos: [-8, 3, 0], scale: [8, 3] }, { color: '#6a7cff', i: 1, pos: [6, 6, 4], scale: [6, 3] }] },
  dawn:   { sky: '#ffd8b0', ground: '#3a2e26', panels: [{ color: '#fff0d8', i: 4, pos: [-6, 5, 2], scale: [8, 4] }, { color: '#9fb6ff', i: 1.2, pos: [6, 6, -4], scale: [6, 3] }] },
  city:   { sky: '#7f93b5', ground: '#2b2b30', panels: [{ color: '#ffffff', i: 3, pos: [0, 8, 0], scale: [10, 10] }, { color: '#ffd9a8', i: 1.5, pos: [-8, 2, 4], scale: [4, 3] }] },
  studio: { sky: '#3a3a40', ground: '#1a1a1e', panels: [{ color: '#ffffff', i: 5, pos: [0, 6, 4], scale: [6, 3] }, { color: '#ffffff', i: 2, pos: [-6, 2, -2], scale: [3, 4] }, { color: '#ffffff', i: 2, pos: [6, 2, -2], scale: [3, 4] }] },
};

export function CinematicEnvironment({ preset = 'night', environmentIntensity = 0.2, offline = true }: { preset?: EnvPreset; environmentIntensity?: number; offline?: boolean }) {
  if (!offline) return <Environment preset={preset} environmentIntensity={environmentIntensity} />;
  const o = OFFLINE[preset] ?? OFFLINE.night;
  return (
    <Environment resolution={256} frames={1} environmentIntensity={environmentIntensity}>
      <color attach="background" args={[o.sky]} />
      <mesh scale={100} position={[0, -50.5, 0]}><boxGeometry /><meshBasicMaterial color={o.ground} side={THREE.BackSide} /></mesh>
      {o.panels.map((p, i) => <Lightformer key={i} form="rect" color={p.color} intensity={p.i} position={p.pos} scale={p.scale} target={[0, 0, 0]} />)}
    </Environment>
  );
}

// ── туман FogExp2: плотность и цвет из настроения (moodAt) — даёт глубину кадра
export function CinematicFog({ color, density }: { color: string; density: number }) {
  const scene = useThree(s => s.scene);
  useLayoutEffect(() => {
    if (!(scene.fog instanceof THREE.FogExp2)) scene.fog = new THREE.FogExp2(color, density);
    (scene.fog as THREE.FogExp2).color.set(color);
    (scene.fog as THREE.FogExp2).density = density;
  });
  return null;
}

// ── объёмный конус света (фонарь, лампа, фонарик): аддитивный, мягкий край, затухание к низу
const coneVS = /* glsl */`
  varying float vH; varying vec3 vN; varying vec3 vV;
  void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.0);
    vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const coneFS = /* glsl */`
  uniform vec3 uColor; uniform float uOpacity; varying float vH; varying vec3 vN; varying vec3 vV;
  void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float fall = smoothstep(0.0, 1.0, vH);
    gl_FragColor = vec4(uColor, uOpacity * edge * fall); }`;

export function LightCone({ position, rotation = [0, 0, 0], length = 6, radius = 2.2, color = '#ffd9a0', opacity = 0.25 }:
  { position: [number, number, number]; rotation?: [number, number, number]; length?: number; radius?: number; color?: string; opacity?: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: coneVS, fragmentShader: coneFS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
  }), []);
  mat.uniforms.uColor.value.set(color); mat.uniforms.uOpacity.value = opacity;
  // вершина конуса — в position, раструб вниз (по −Y локально)
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, -length / 2, 0]} material={mat} renderOrder={10}>
        <coneGeometry args={[radius, length, 48, 1, true]} />
      </mesh>
    </group>
  );
}

// ── пыль в воздухе: аналог <Sparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.3} />,
// но время берётся из кадра (drei Sparkles крутит uniform от clock — при рендере это недетерминировано)
const sparkVS = /* glsl */`
  uniform float uTime; uniform float uSize; uniform float uPx; attribute float aSeed; varying float vA;
  void main(){ vec3 p = position;
    p.x += sin(uTime * 0.7 + aSeed * 6.28) * 0.35; p.y += sin(uTime * 0.5 + aSeed * 12.1) * 0.5; p.z += cos(uTime * 0.6 + aSeed * 3.7) * 0.35;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPx * (0.6 + 0.4 * aSeed) / -mv.z; vA = 0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 40.0); }`;
const sparkFS = /* glsl */`
  uniform vec3 uColor; uniform float uOpacity; varying float vA;
  void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, uOpacity * vA * smoothstep(0.5, 0.0, d)); }`;

export function DustSparkles({ count = 40, scale = 10, size = 1.5, speed = 0.2, opacity = 0.3, color = '#fff3d6', position = [0, 2, 0] as [number, number, number], seed = 1 }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry(); const pos = new Float32Array(count * 3); const s = new Float32Array(count);
    let x = seed * 9301 + 49297; const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < count; i++) { pos[i * 3] = (rnd() - 0.5) * scale; pos[i * 3 + 1] = (rnd() - 0.5) * scale; pos[i * 3 + 2] = (rnd() - 0.5) * scale; s[i] = rnd(); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: sparkVS, fragmentShader: sparkFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uSize: { value: size }, uPx: { value: 40 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } } });
    return { geo: g, mat: m };
  }, [count, scale, seed]);
  mat.uniforms.uTime.value = (frame / fps) * speed * 5; mat.uniforms.uOpacity.value = opacity;
  return <points geometry={geo} material={mat} position={position} frustumCulled={false} />;
}

// ── дождь / снег: InstancedMesh, позиция капли — чистая функция от кадра
export function Precipitation({ kind = 'rain', count = 1500, area = [30, 16, 30] as [number, number, number], center = [0, 8, 0] as [number, number, number], speed, opacity = 0.35 }:
  { kind?: 'rain' | 'snow'; count?: number; area?: [number, number, number]; center?: [number, number, number]; speed?: number; opacity?: number }) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const ref = useRef<THREE.InstancedMesh>(null);
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => [Math.sin(i * 12.9898) * 0.5 + 0.5, Math.sin(i * 78.233) * 0.5 + 0.5, Math.sin(i * 37.719) * 0.5 + 0.5, Math.sin(i * 4.1) * 0.5 + 0.5]), [count]);
  const m = useMemo(() => new THREE.Matrix4(), []), q = useMemo(() => new THREE.Quaternion(), []), sc = useMemo(() => new THREE.Vector3(1, 1, 1), []), p = useMemo(() => new THREE.Vector3(), []);
  const v = speed ?? (kind === 'rain' ? 22 : 1.6), t = frame / fps;
  useLayoutEffect(() => {
    const mesh = ref.current; if (!mesh) return;
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = seeds[i];
      const y = ((b * area[1] - t * v * (0.8 + 0.4 * d)) % area[1] + area[1]) % area[1];
      const sway = kind === 'snow' ? Math.sin(t * 0.8 + d * 20) * 0.6 : 0;
      p.set(center[0] + (a - 0.5) * area[0] + sway, center[1] - area[1] / 2 + y, center[2] + (c - 0.5) * area[2]);
      m.compose(p, q, sc); mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      {kind === 'rain' ? <boxGeometry args={[0.02, 0.6, 0.02]} /> : <sphereGeometry args={[0.05, 6, 4]} />}
      <meshBasicMaterial color={kind === 'rain' ? '#b8c8e8' : '#ffffff'} transparent opacity={opacity} depthWrite={false} />
    </instancedMesh>
  );
}

// ── базовый свет стиля: hemisphere (заполняющий, без чёрных провалов) + тёплый directional с мягкими тенями + фон

export function CinematicLights({ style = DEFAULT_STYLE, night = false, target = [0, 2, 0] as [number, number, number], shadowBox = 18 }:
  { style?: StyleName; night?: boolean; target?: [number, number, number]; shadowBox?: number }) {
  const S = STYLES[style];
  const scene = useThree(s => s.scene);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  useLayoutEffect(() => {
    scene.background = new THREE.Color(night ? S.background.night : S.background.day);
    if (!S.fog) scene.fog = null;
    const k = keyRef.current; if (k) { k.target.position.set(...target); k.target.updateMatrixWorld(); }
  });
  const kp = S.key.position;
  return (
    <>
      <hemisphereLight args={[S.hemi.sky, S.hemi.ground, S.hemi.intensity]} />
      <directionalLight ref={keyRef} color={S.key.color} intensity={S.key.intensity} position={[target[0] + kp[0], target[1] + kp[1], target[2] + kp[2]]}
        castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-shadowBox} shadow-camera-right={shadowBox} shadow-camera-top={shadowBox} shadow-camera-bottom={-shadowBox} shadow-camera-near={0.5} shadow-camera-far={80} />
    </>
  );
}

// ── обязательный Face Fill + цветной Rim на КАЖДОМ герое в кадре. heads — позиции голов, camera — позиция камеры
// (той же, что в кадре): заполняющий ставится между камерой и лицом, контровой — за головой напротив камеры.
export function HeroLights({ heads, camera, style = DEFAULT_STYLE, rimColor }:
  { heads: [number, number, number][]; camera: [number, number, number]; style?: StyleName; rimColor?: string }) {
  const S = STYLES[style];
  return (
    <>
      {heads.map((h, i) => {
        const dx = camera[0] - h[0], dz = camera[2] - h[2], n = Math.hypot(dx, dz) || 1, x = dx / n, z = dz / n;
        return (
          <group key={i}>
            <pointLight color={S.faceFill.color} intensity={S.faceFill.intensity} distance={10} decay={1.5}
              position={[h[0] + x * 3 - z * 1.1, h[1] + 0.9, h[2] + z * 3 + x * 1.1]} />
            <pointLight color={rimColor ?? S.rim.color} intensity={S.rim.intensity} distance={10} decay={1.4}
              position={[h[0] - x * 2.6 + z * 1.4, h[1] + 2.2, h[2] - z * 2.6 - x * 1.4]} />
          </group>
        );
      })}
    </>
  );
}
