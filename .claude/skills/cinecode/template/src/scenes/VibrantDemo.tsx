// Тестовый ролик 30 с в стиле "Vibrant Roblox Style": «Night Diner».
// 0–8 с экстерьер (неон, герой идёт ко входу, заголовок) → 8–18 с внутри (повар, правило, бейдж, счётчик) →
// 18–26 с маскот поворачивается (глитч, наезд, испуг) → 26–30 с финальный титр.
import '@fontsource/rubik/900.css';
import '@fontsource/montserrat/700.css';
import React from 'react';
import * as THREE from 'three';
import { ThreeCanvas } from '@remotion/three';
import { RoundedBox, PerspectiveCamera } from '@react-three/drei';
import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';
import { CinematicEffects } from '../cinematic/CinematicEffects';
import { CinematicShadows, CinematicEnvironment, CinematicLights, HeroLights, LightCone, DustSparkles } from '../cinematic/CinematicWorld';
import { Wall, Glow, Glass, Metal, Plastic, Wet, ReflectiveFloor } from '../cinematic/materials';
import { SPRING } from '../cinematic/springs';
import { PALETTE, VIBRANT } from '../cinematic/style';
import { Director } from '../cinematic/director';
import { useCanvasTexture, useFontsReady } from '../cinematic/labels';
import { BlockyRig } from '../rig/BlockyRig';
import { Title, Badge, Subtitles, Cue } from '../hud/Hud';

type V3 = [number, number, number];
const IN = 100;   // интерьер смещён по X, чтобы декорации не пересекались

const D: Director = {
  moods: [{ from: 0, mood: 'calm' }, { from: 540, mood: 'tension' }],
  glitch: [{ from: 600, to: 612, amount: 1 }, { from: 690, to: 696, amount: 0.6 }],
  dof: [{ from: 330, to: 430, focusDistance: 9.6, focalLength: 0.02, bokehScale: 2 },
        { from: 430, to: 540, focusDistance: 4.2, focalLength: 0.02, bokehScale: 2 },
        { from: 690, to: 780, focusDistance: 4.6, focalLength: 0.02, bokehScale: 2 }],
};

const CUES: Cue[] = [
  { from: 4, to: 100, text: 'It was my *first* night shift.' },
  { from: 100, to: 232, text: 'The sign said *OPEN 24/7*. Nobody was inside.' },
  { from: 250, to: 330, text: 'The cook handed me a list of *rules*.' },
  { from: 330, to: 430, text: 'Rule one: !never! look at the mascot after midnight.' },
  { from: 430, to: 540, text: 'Easy money. *1,000 coins* for one night.' },
  { from: 552, to: 620, text: 'At midnight, the lights *flickered*...' },
  { from: 620, to: 700, text: '...and the mascot !turned around!.' },
  { from: 700, to: 780, text: 'Rule one. I *broke* it.' },
];

// ── кадр → план камеры (пружина внутри плана, склейки — жёсткие)
type Shot = { from: number; to: number; a: V3; b: V3; la: V3; lb: V3; fov: number; set: 'out' | 'in'; track?: boolean };
const SHOTS: Shot[] = [
  { from: 0, to: 120, a: [0, 0, 0], b: [0, 0, 0], la: [0, 0, 0], lb: [0, 0, 0], fov: 34, set: 'out', track: true },
  { from: 120, to: 240, a: [9, 6.5, 14], b: [5, 6, 9], la: [-2, 5.5, -7], lb: [-1, 6.5, -8], fov: 34, set: 'out' },
  { from: 240, to: 330, a: [IN + 12, 8, 13], b: [IN + 9, 7, 10], la: [IN, 4, -4], lb: [IN + 0.5, 4, -4], fov: 36, set: 'in' },
  { from: 330, to: 430, a: [IN + 0.1, 6.7, 4.4], b: [IN + 0.6, 6.4, 3.4], la: [IN + 2, 4.4, -6.5], lb: [IN + 2, 4.5, -6.5], fov: 30, set: 'in' },
  { from: 430, to: 540, a: [IN - 6, 5.6, -7], b: [IN - 5.4, 5.4, -6.4], la: [IN - 1, 4.4, -1.2], lb: [IN - 1, 4.5, -1.2], fov: 30, set: 'in' },
  { from: 540, to: 600, a: [IN - 1, 5.8, 7.5], b: [IN - 1, 5.6, 6.2], la: [IN + 1, 4.8, -3], lb: [IN + 1, 4.8, -3], fov: 34, set: 'in' },
  { from: 600, to: 690, a: [IN + 2.5, 6, 3], b: [IN + 4.2, 6.6, -2.2], la: [IN + 6, 6.1, -8], lb: [IN + 6, 6.3, -8], fov: 32, set: 'in' },
  { from: 690, to: 780, a: [IN - 5.8, 5.4, -7], b: [IN - 4.4, 5.1, -5.6], la: [IN - 1, 4.5, -1.2], lb: [IN - 1, 4.6, -1.2], fov: 30, set: 'in' },
  { from: 780, to: 900, a: [0, 5, 14], b: [0, 8.5, 32], la: [0, 5, -6], lb: [0, 7, -8], fov: 36, set: 'out' },
];
const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

function useShot() {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const sh = SHOTS.find(s => frame >= s.from && frame < s.to) ?? SHOTS[SHOTS.length - 1];
  const k = spring({ frame: frame - sh.from, fps, config: SPRING.camera, durationInFrames: sh.to - sh.from });
  let pos = lerp3(sh.a, sh.b, k), look = lerp3(sh.la, sh.lb, k);
  if (sh.track) {   // ведущая камера: держит героя, отстаёт на пружине
    const h = heroAt(Math.max(0, frame - 6)).pos;
    pos = [h[0] - 3, 6.2, h[2] + 17 - 3 * k]; look = [h[0] + 3, 4.2, h[2] - 4];
  }
  if (frame >= 690 && frame < 720) { const s = (720 - frame) / 30 * 0.12; pos = [pos[0] + Math.sin(frame * 2.1) * s, pos[1] + Math.sin(frame * 3.7) * s, pos[2]]; }   // толчок испуга
  return { sh, pos, look };
}

// ── герой: путь снаружи → внутри у стойки
function heroAt(frame: number): { pos: V3; ry: number; walk: number } {
  if (frame < 232) { const k = interpolate(frame, [0, 220], [0, 1], { extrapolateRight: 'clamp' });
    return { pos: [-17 + 16 * k, 0, 1 - 7 * k], ry: Math.atan2(16, -7), walk: frame < 220 ? 1 : 0 }; }
  if (frame >= 780) { const k = interpolate(frame, [784, 880], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return { pos: [0, 0, -9 + 13 * k], ry: 0, walk: k > 0 && k < 1 ? 1.4 : 0 }; }
  return { pos: [IN - 1, 0, -1.2], ry: Math.PI + (frame > 600 && frame < 700 ? -0.7 : 0), walk: 0 };
}

function NeonSign({ text, position, w = 12, h = 2.6, color = '#ff3d6e', intensity = 3.2 }: { text: string; position: V3; w?: number; h?: number; color?: string; intensity?: number }) {
  const tex = useCanvasTexture(1024, 224, (g, W, H) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.font = '900 150px Rubik'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    g.fillText(text, W / 2, H / 2 + 8);
  });
  return (
    <group position={position}>
      <RoundedBox args={[w + 0.6, h + 0.5, 0.3]} radius={0.04} smoothness={4} position={[0, 0, -0.2]}><Plastic color={PALETTE.ink} /></RoundedBox>
      <mesh><planeGeometry args={[w, h]} /><meshStandardMaterial color="#000" emissive={color} emissiveMap={tex} emissiveIntensity={intensity} toneMapped={false} /></mesh>
    </group>
  );
}

function Exterior() {
  const frame = useCurrentFrame();
  const flick = frame % 53 < 2 ? 0.4 : 1;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[120, 80]} /><ReflectiveFloor color="#2a2f66" roughness={0.6} mixStrength={6} /></mesh>
      <RoundedBox args={[60, 0.3, 6]} radius={0.04} smoothness={4} position={[0, 0.15, -7]} receiveShadow><Plastic color="#8a93c8" /></RoundedBox>
      {/* фасад */}
      <RoundedBox args={[32, 13, 8]} radius={0.04} smoothness={4} position={[0, 6.5, -14]} castShadow receiveShadow><Wall color="#b8324a" /></RoundedBox>
      <RoundedBox args={[33, 1, 9]} radius={0.04} smoothness={4} position={[0, 13.2, -14]} castShadow><Plastic color={PALETTE.fieryGold} /></RoundedBox>
      {[-9, 9].map(x => (
        <group key={x} position={[x, 4.6, -9.95]}>
          <RoundedBox args={[9, 5.2, 0.4]} radius={0.04} smoothness={4}><Plastic color={PALETTE.cream} /></RoundedBox>
          <mesh position={[0, 0, 0.25]}><planeGeometry args={[8.2, 4.4]} /><meshStandardMaterial color="#000" emissive="#ffb04a" emissiveIntensity={0.55} toneMapped={false} /></mesh>
        </group>
      ))}
      {/* дверь + полосатый козырёк */}
      <RoundedBox args={[4.4, 7.4, 0.4]} radius={0.04} smoothness={4} position={[0, 3.7, -9.95]}><Metal color={PALETTE.fieryGold} /></RoundedBox>
      <mesh position={[0, 3.6, -9.7]}><planeGeometry args={[3.6, 6.6]} /><meshStandardMaterial color="#000" emissive="#ffc670" emissiveIntensity={0.7} toneMapped={false} /></mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <RoundedBox key={i} args={[1.5, 0.35, 3]} radius={0.04} smoothness={4} position={[-5.25 + i * 1.5, 8.2, -8.6]} rotation={[0.35, 0, 0]} castShadow>
          <Plastic color={i % 2 ? '#ffffff' : PALETTE.actionRed} /></RoundedBox>
      ))}
      <NeonSign text="NIGHT DINER" position={[0, 10.8, -9.7]} color="#ff3d8a" intensity={3.4 * flick} />
      {/* фонари с объёмными конусами */}
      {[-14, 14].map(x => (
        <group key={x}>
          <RoundedBox args={[0.4, 9, 0.4]} radius={0.04} smoothness={4} position={[x, 4.5, -4.5]} castShadow><Metal color="#3a4a9a" /></RoundedBox>
          <mesh position={[x, 9.1, -4.5]}><sphereGeometry args={[0.55, 20, 14]} /><Glow color="#ffd27a" intensity={4} /></mesh>
          <pointLight position={[x, 8.6, -4.5]} color="#ffc870" intensity={40} distance={16} decay={1.6} />
          <LightCone position={[x, 9.1, -4.5]} length={9} radius={3.2} opacity={0.14} color="#ffd27a" />
        </group>
      ))}
      {/* ёлки */}
      {[-24, -20, 20, 25].map((x, i) => (
        <group key={x} position={[x, 0, -10 - (i % 2) * 3]}>
          <mesh position={[0, 4, 0]} castShadow><coneGeometry args={[2.6, 7, 8]} /><Plastic color={PALETTE.emerald} /></mesh>
          <mesh position={[0, 0.6, 0]}><cylinderGeometry args={[0.4, 0.4, 1.2, 8]} /><Plastic color={PALETTE.warmWood} /></mesh>
        </group>
      ))}
      <DustSparkles count={60} scale={30} size={2} speed={0.2} opacity={0.5} color="#cfe3ff" position={[0, 10, -4]} />
    </group>
  );
}

function Interior() {
  const frame = useCurrentFrame();
  const midnight = frame >= 552;
  const flick = midnight && frame < 640 && (frame % 9 < 2) ? 0.35 : 1;   // мигание — но без провала в темноту
  const checker = useCanvasTexture(256, 256, (g, W, H) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? PALETTE.indigo : PALETTE.cream; g.fillRect(i * W / 2, j * H / 2, W / 2, H / 2); }
  });
  checker.wrapS = checker.wrapT = THREE.RepeatWrapping; checker.repeat.set(12, 10);
  const menu = useCanvasTexture(512, 320, (g, W, H) => {
    g.fillStyle = PALETTE.ink; g.fillRect(0, 0, W, H); g.strokeStyle = PALETTE.neonGreen; g.lineWidth = 8; g.strokeRect(8, 8, W - 16, H - 16);
    g.fillStyle = PALETTE.fieryGold; g.font = '700 64px Montserrat'; g.textAlign = 'center'; g.fillText('MENU', W / 2, 80);
    g.font = '700 36px Montserrat'; g.fillStyle = '#fff'; g.textAlign = 'left';
    [['BURGER', '5'], ['FRIES', '3'], ['SHAKE', '4']].forEach(([a, b], i) => { g.fillText(a, 50, 150 + i * 55); g.textAlign = 'right'; g.fillText(b + ' ◆', W - 50, 150 + i * 55); g.textAlign = 'left'; });
  });
  return (
    <group position={[IN, 0, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[36, 30]} /><ReflectiveFloor color="#ffffff" map={checker} roughness={0.45} mixStrength={3} /></mesh>
      <mesh position={[0, 7, -10]} receiveShadow><planeGeometry args={[36, 14]} /><Wall color={PALETTE.emerald} /></mesh>
      <mesh position={[-14, 7, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow><planeGeometry args={[30, 14]} /><Wall color="#2b4fb0" /></mesh>
      <mesh position={[14, 7, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow><planeGeometry args={[30, 14]} /><Wall color="#2b4fb0" /></mesh>
      <mesh position={[0, 2.2, -9.95]}><planeGeometry args={[36, 0.5]} /><Metal color={PALETTE.fieryGold} /></mesh>
      {/* стойка: тёплое дерево + глянцевая столешница */}
      <RoundedBox args={[14, 3.2, 2.4]} radius={0.04} smoothness={4} position={[0, 1.6, -4]} castShadow receiveShadow><Plastic color={PALETTE.warmWood} /></RoundedBox>
      <RoundedBox args={[14.6, 0.3, 2.8]} radius={0.04} smoothness={4} position={[0, 3.35, -4]} castShadow receiveShadow><Wet color={PALETTE.burgundy} /></RoundedBox>
      {[-4, 0, 4].map(x => (
        <group key={x} position={[x, 0, -1.6]}>
          <mesh position={[0, 1.2, 0]} castShadow><cylinderGeometry args={[0.15, 0.15, 2.4, 10]} /><Metal color="#c8d0e0" /></mesh>
          <RoundedBox args={[1.4, 0.4, 1.4]} radius={0.04} smoothness={4} position={[0, 2.5, 0]} castShadow><Plastic color={PALETTE.actionRed} /></RoundedBox>
        </group>
      ))}
      {/* меню, неон OPEN, холодильник */}
      <mesh position={[-5, 7.6, -9.9]}><planeGeometry args={[6, 3.75]} /><meshStandardMaterial map={menu} emissiveMap={menu} emissive="#ffffff" emissiveIntensity={0.6} /></mesh>
      <NeonSign text="OPEN" position={[4.5, 8.2, -9.7]} w={5} h={2} color={PALETTE.skyBlue} intensity={3 * flick} />
      <RoundedBox args={[3, 6, 2]} radius={0.04} smoothness={4} position={[10.5, 3, -8.6]} castShadow><Plastic color="#e8eef8" /></RoundedBox>
      <mesh position={[10.5, 3.4, -7.58]}><planeGeometry args={[2.4, 4.8]} /><meshStandardMaterial color="#000" emissive="#7fd8ff" emissiveIntensity={0.6} toneMapped={false} /></mesh>
      <mesh position={[10.5, 3.4, -7.55]}><planeGeometry args={[2.4, 4.8]} /><Glass opacity={0.2} /></mesh>
      {/* подвесные лампы */}
      {[-4, 0, 4].map(x => (
        <group key={x}>
          <mesh position={[x, 11, -4]}><cylinderGeometry args={[0.04, 0.04, 4, 6]} /><Metal color={PALETTE.ink} /></mesh>
          <mesh position={[x, 9, -4]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.9, 0.8, 16, 1, true]} /><Metal color={PALETTE.fieryGold} /></mesh>
          <mesh position={[x, 8.75, -4]}><sphereGeometry args={[0.3, 16, 12]} /><Glow color="#ffe0a0" intensity={4 * flick} /></mesh>
          <pointLight position={[x, 8.4, -4]} color="#ffd08a" intensity={22 * flick} distance={12} decay={1.6} />
          <LightCone position={[x, 8.8, -4]} length={5.4} radius={2.2} opacity={0.12 * flick} color="#ffd890" />
        </group>
      ))}
      <DustSparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.35} position={[0, 5, -2]} />
    </group>
  );
}

function World() {
  const frame = useCurrentFrame();
  const { sh, pos, look } = useShot();
  const hero = heroAt(frame);
  const cookPos: V3 = [IN + 2, 0, -6.5];
  const mascotPos: V3 = [IN + 6, 0, -8];
  const mascotTurn = spring({ frame: frame - 604, fps: 30, config: { damping: 10, stiffness: 90 } });
  const heads: V3[] = sh.set === 'out' ? [[hero.pos[0], 4.7, hero.pos[2]]] : [[hero.pos[0], 4.7, hero.pos[2]], [cookPos[0], 4.7, cookPos[2]], ...(frame >= 600 ? [[mascotPos[0], 6.3, mascotPos[2]] as V3] : [])];
  return (
    <>
      <PerspectiveCamera makeDefault position={pos} fov={sh.fov} near={0.1} far={400} ref={(c: THREE.PerspectiveCamera | null) => { if (c) c.lookAt(...look); }} />
      <CinematicShadows />
      <CinematicEnvironment preset={sh.set === 'out' ? 'night' : 'studio'} environmentIntensity={VIBRANT.env.intensity} />
      <CinematicLights night target={sh.set === 'out' ? [hero.pos[0] * 0.5, 2, -4] : [IN, 2, -4]} shadowBox={22} />
      <HeroLights heads={heads} camera={pos} rimColor={frame >= 600 && sh.set === 'in' ? '#ff5a7a' : undefined} />
      {sh.set === 'out' ? <Exterior /> : <Interior />}
      <BlockyRig position={hero.pos} rotationY={hero.ry} walk={hero.walk} seed={0}
        emotions={[{ at: 0, e: 'happy' }, { at: 240, e: 'neutral' }, { at: 470, e: 'happy' }, { at: 606, e: 'surprised' }, { at: 690, e: 'scared' }, { at: 800, e: 'scared' }]}
        look={[{ at: 0, yaw: 0 }, { at: 560, yaw: -0.4 }, { at: 604, yaw: -0.1, pitch: -0.12 }, { at: 690, yaw: 0.25 }, { at: 780, yaw: 0 }]} breath={frame > 690 ? 1.8 : 1} />
      {sh.set === 'in' && <>
        <BlockyRig position={cookPos} rotationY={-0.15} skin="#F2B98A" shirt="#ffffff" pants={PALETTE.indigo} hair="#E8E8F0" seed={2}
          emotions={[{ at: 0, e: 'happy' }, { at: 330, e: 'neutral' }]} look={[{ at: 0, yaw: 0 }, { at: 360, yaw: -0.25 }]} wave={{ from: 250, to: 300 }} />
        <BlockyRig position={mascotPos} rotationY={Math.PI + mascotTurn * (Math.PI - 0.55)} scale={1.35} skin="#C8742E" shirt={PALETTE.actionRed} pants="#7a3a1a" hair="#8a4a1e" seed={4}
          emotions={[{ at: 0, e: 'neutral' }, { at: 600, e: 'grin' }]} breath={0.6} />
      </>}
    </>
  );
}

export const VibrantDemo: React.FC<{ quality?: 'draft' | 'final' }> = ({ quality = 'final' }) => {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  const coins = Math.round(interpolate(frame, [440, 520], [0, 1000], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const fontsReady = useFontsReady();
  const flash = interpolate(frame, [600, 603, 612], [0, 0.55, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: PALETTE.nightBlue }}>
      {fontsReady && <ThreeCanvas width={width} height={height} shadows
        gl={{ toneMapping: THREE.NoToneMapping, toneMappingExposure: VIBRANT.exposure, antialias: false, preserveDrawingBuffer: true }}>
        <World />
        <CinematicEffects director={D} quality={quality} />
      </ThreeCanvas>}
      <AbsoluteFill style={{ background: '#fff', opacity: flash }} />
      <Title text="3 RULES" sub="of the night diner" from={14} to={118} y={30} />
      <Badge label="Rule 1/3" value="Don't look at the mascot" color={PALETTE.actionRed} from={345} to={540} />
      <Badge label="Coins" value={coins.toLocaleString('en-US')} color={PALETTE.neonGreen} from={440} to={540} anchor="right" />
      <Badge label="Rule 1/3" value="BROKEN" color={PALETTE.actionRed} from={712} to={780} />
      <Title text={"DON'T LOOK\nBACK"} from={790} to={900} y={36} size={10} />
      <Badge label="▶ Subscribe" color={PALETTE.actionRed} from={830} to={900} x={50} y={70} />
      <Subtitles cues={CUES} />
    </AbsoluteFill>
  );
};
