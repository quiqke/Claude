// Пример пресета NOIR (тёмный «кино-нуар», только по запросу; стиль по умолчанию — Vibrant, см. VibrantDemo.tsx):
// ночная комната — неон, лампа с объёмным конусом, мокрый отражающий пол,
// персонаж с дыханием, пыль, дождь за окном. Все параметры кадра — функции от useCurrentFrame().
import React from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { RoundedBox, PerspectiveCamera } from '@react-three/drei';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate } from 'remotion';
import { CinematicEffects } from '../cinematic/CinematicEffects';
import { CinematicShadows, CinematicEnvironment, CinematicFog, LightCone, DustSparkles, Precipitation } from '../cinematic/CinematicWorld';
import { Wall, Wet, Glow, Glass, Cardboard, Metal, ReflectiveFloor } from '../cinematic/materials';
import { moodAt, Director } from '../cinematic/director';
import { springKeys, SPRING } from '../cinematic/springs';
import { BlockyRig } from '../rig/BlockyRig';
import director from '../director.json';

const D = director as Director;

function CameraRig() {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  // камера на пружинах: общий план → наезд на героя → чуть ниже на кульминации
  const z = springKeys(frame, fps, [{ at: 0, v: 16 }, { at: 30, v: 9.5 }, { at: 110, v: 8 }], SPRING.camera);
  const y = springKeys(frame, fps, [{ at: 0, v: 7 }, { at: 30, v: 5.6 }, { at: 110, v: 4.6 }], SPRING.camera);
  const x = springKeys(frame, fps, [{ at: 0, v: 4 }, { at: 30, v: 2.2 }, { at: 110, v: 1.4 }], SPRING.camera);
  return <PerspectiveCamera makeDefault position={[x, y, z]} fov={35} ref={(c: THREE.PerspectiveCamera | null) => { if (c) c.lookAt(0, 4.4, 0); }} />;
}

function World() {
  const frame = useCurrentFrame();
  const m = moodAt(D, frame);
  const neon = 3 + (frame % 37 < 2 ? -2.2 : 0);                      // неон иногда «моргает»
  return (
    <>
      <CinematicShadows />
      <CinematicEnvironment preset="night" environmentIntensity={m.env} />
      <CinematicFog color={m.tint} density={m.fog} />
      <color attach="background" args={[m.tint]} />

      {/* свет: ключ (лампа), заполняющий, контровой — множители из настроения */}
      <spotLight position={[-3, 9, 3]} angle={0.55} penumbra={0.8} intensity={180 * m.key} color="#ffd9a0" castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} target-position={[0, 0, 0]} />
      <pointLight position={[5, 4, 5]} intensity={18 * m.fill} color="#7aa2ff" />
      <pointLight position={[2, 6, -6]} intensity={60 * m.rim} color="#ff4d7a" />
      <LightCone position={[-3, 9, 3]} rotation={[0.25, 0, -0.3]} length={9.5} radius={3.4} opacity={0.12 * m.key} />

      {/* комната */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[40, 40]} /><ReflectiveFloor color="#16181d" /></mesh>
      <mesh position={[0, 7, -7]} receiveShadow><planeGeometry args={[40, 14]} /><Wall color="#2c3a3a" /></mesh>
      <mesh position={[-10, 7, 5]} rotation={[0, Math.PI / 2, 0]} receiveShadow><planeGeometry args={[30, 14]} /><Wall color="#2c3a3a" /></mesh>

      {/* окно с дождём */}
      <mesh position={[5, 6, -6.95]}><planeGeometry args={[6, 4]} /><Glass /></mesh>
      <Precipitation kind="rain" count={900} area={[8, 8, 4]} center={[5, 6, -9]} />

      {/* неон */}
      <RoundedBox args={[5.2, 0.35, 0.35]} radius={0.04} smoothness={4} position={[-3.5, 8.6, -6.7]}><Glow color="#ff2d6f" intensity={neon} /></RoundedBox>
      <RoundedBox args={[3.2, 0.3, 0.3]} radius={0.04} smoothness={4} position={[-3.5, 7.8, -6.7]}><Glow color="#35d0ff" intensity={neon * 0.8} /></RoundedBox>

      {/* пропсы */}
      <RoundedBox args={[4, 1.6, 2]} radius={0.04} smoothness={4} position={[-4.5, 0.8, -2]} castShadow receiveShadow><Cardboard /></RoundedBox>
      <RoundedBox args={[1.4, 1.4, 1.4]} radius={0.04} smoothness={4} position={[3.6, 0.7, 1]} castShadow receiveShadow><Wet color="#7b2430" /></RoundedBox>
      <RoundedBox args={[0.5, 3, 0.5]} radius={0.04} smoothness={4} position={[3.6, 2.9, 1]} castShadow><Metal /></RoundedBox>
      <mesh position={[3.6, 4.6, 1]}><sphereGeometry args={[0.35, 24, 16]} /><Glow color="#ffd9a0" intensity={4} /></mesh>
      <pointLight position={[3.6, 4.6, 1]} intensity={6} color="#ffd9a0" distance={8} />

      {/* персонаж */}
      <BlockyRig position={[0, 0, 0]} rotationY={0.25}
        emotions={[{ at: 0, e: 'neutral' }, { at: 45, e: 'happy' }, { at: 95, e: 'surprised' }, { at: 122, e: 'scared' }]}
        look={[{ at: 0, yaw: 0 }, { at: 60, yaw: -0.5, pitch: -0.05 }, { at: 96, yaw: 0.45, pitch: 0.08 }]}
        wave={{ from: 46, to: 80 }} breath={frame > 120 ? 1.6 : 1} />

      <DustSparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.3} position={[0, 4, 0]} />
    </>
  );
}

export const RobloxScene: React.FC<{ quality?: 'draft' | 'final' }> = ({ quality = 'final' }) => {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const hud = interpolate(frame, [96, 104], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <ThreeCanvas width={width} height={height} shadows camera={{ fov: 35, position: [4, 7, 16] }}
        gl={{ toneMapping: THREE.NoToneMapping, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }}>
        <CameraRig />
        <World />
        <CinematicEffects director={D} quality={quality} style="noir" />
      </ThreeCanvas>
      <div style={{ position: 'absolute', left: 60, top: 50, color: '#fff', font: '700 44px sans-serif', opacity: hud, textShadow: '0 4px 12px #000' }}>RULE 1 / 3</div>
    </AbsoluteFill>
  );
};
