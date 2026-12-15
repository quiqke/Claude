// Блочный R6-персонаж (оригинальный, без чужих ассетов): RoundedBox на всех частях → живые блики на гранях,
// PBR-пластик с clearcoat, встроенное процедурное дыхание от кадра, поворот головы и смена эмоций на пружинах.
import React, { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBox } from '@react-three/drei';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { Plastic } from '../cinematic/materials';
import { springKeys, popIn, SPRING } from '../cinematic/springs';

export type Emotion = 'neutral' | 'happy' | 'scared' | 'surprised' | 'angry' | 'grin';
export type RigProps = {
  position?: [number, number, number];
  rotationY?: number;
  skin?: string; shirt?: string; pants?: string; hair?: string;
  emotions?: { at: number; e: Emotion }[];        // смена эмоций по кадрам (с «поп»-пружиной)
  look?: { at: number; yaw: number; pitch?: number }[];   // поворот головы по кадрам (пружина)
  wave?: { from: number; to: number };            // помахать правой рукой
  breath?: number;                                // сила дыхания (1 = норма, 1.6 = после бега/страх)
  seed?: number;                                  // сдвиг фазы дыхания, чтобы персонажи не дышали синхронно
  walk?: number;                                  // 0…1 — сила шага (ноги/руки маятником), скорость 2 шага/с
  scale?: number;
};

const R = 0.04, S = 4;   // RoundedBox radius / smoothness — по стандарту

function drawFace(g: CanvasRenderingContext2D, e: Emotion) {
  const W = 256; g.clearRect(0, 0, W, W); g.fillStyle = '#111'; g.strokeStyle = '#111'; g.lineCap = 'round'; g.lineWidth = 12;
  const eye = (x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  const big = e === 'scared' || e === 'surprised';
  eye(88, 100, big ? 18 : 12, big ? 24 : 18); eye(168, 100, big ? 18 : 12, big ? 24 : 18);
  if (big) { g.fillStyle = '#fff'; eye(92, 94, 6, 6); eye(172, 94, 6, 6); g.fillStyle = '#111'; }
  if (e === 'angry') { g.beginPath(); g.moveTo(64, 66); g.lineTo(108, 82); g.moveTo(192, 66); g.lineTo(148, 82); g.stroke(); }
  g.beginPath();
  if (e === 'happy') g.arc(128, 150, 44, 0.15 * Math.PI, 0.85 * Math.PI);
  else if (e === 'grin') { g.moveTo(60, 160); g.quadraticCurveTo(128, 215, 196, 160); g.stroke(); g.fillStyle = '#fff';
    for (let i = 0; i < 7; i++) g.fillRect(74 + i * 16, 166 + Math.sin(i / 6 * Math.PI) * 18, 9, 10); return; }
  else if (e === 'surprised' || e === 'scared') { g.ellipse(128, 176, e === 'scared' ? 22 : 16, e === 'scared' ? 14 : 20, 0, 0, Math.PI * 2); g.fill(); return; }
  else if (e === 'angry') { g.moveTo(88, 178); g.quadraticCurveTo(128, 150, 168, 178); }
  else { g.moveTo(96, 168); g.lineTo(160, 168); }
  g.stroke();
}

// Цвета по умолчанию — палитра Vibrant (золотая кожа, Sky Blue, индиго); свои аватары, не чужие
export function BlockyRig({ position = [0, 0, 0], rotationY = 0, skin = '#F7C948', shirt = '#2D9CDB', pants = '#2B2F7A', hair = '#6A3A1C',
  emotions = [{ at: 0, e: 'neutral' }], look = [], wave, breath = 1, seed = 0, walk = 0, scale = 1 }: RigProps) {
  const frame = useCurrentFrame(); const { fps } = useVideoConfig();
  const t = frame / fps;

  // ── эмоция: текущая + «поп» головы на смене
  const cur = [...emotions].reverse().find(k => frame >= k.at) ?? emotions[0];
  const { canvas, tex } = useMemo(() => { const c = document.createElement('canvas'); c.width = c.height = 256;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return { canvas: c, tex: tx }; }, []);
  useMemo(() => { drawFace(canvas.getContext('2d')!, cur.e); tex.needsUpdate = true; }, [cur.e]);
  const pop = 1 + 0.12 * (1 - popIn(frame, fps, cur.at)) * (cur.at > 0 ? 1 : 0);

  // ── дыхание: торс чуть растёт по Y, плечи поднимаются, руки отходят, голова кивает — всё по синусоиде от кадра
  const ph = t * 2 * Math.PI * (0.25 + 0.1 * (breath - 1)) + seed * 1.7;
  const b = Math.sin(ph) * breath;
  const chest = 1 + 0.018 * b, lift = 0.03 * b, armOut = 0.035 * b, nod = 0.02 * Math.sin(ph - 0.6) * breath;

  // ── голова: пружины к ключам взгляда
  const yaw = look.length ? springKeys(frame, fps, [{ at: 0, v: look[0].yaw }, ...look.map(k => ({ at: k.at, v: k.yaw }))], SPRING.head) : 0;
  const pitch = look.length ? springKeys(frame, fps, [{ at: 0, v: look[0].pitch ?? 0 }, ...look.map(k => ({ at: k.at, v: k.pitch ?? 0 }))], SPRING.head) : 0;

  // ── взмах рукой
  const waving = wave && frame >= wave.from && frame < wave.to;
  const raise = wave ? springKeys(frame, fps, [{ at: 0, v: 0 }, { at: wave.from, v: 1 }, { at: wave.to, v: 0 }], SPRING.pop) : 0;
  const swing = waving ? Math.sin(t * 12) * 0.35 : 0;
  // ── шаг: маятник ног и рук + лёгкий подскок
  const st = Math.sin(t * 2 * Math.PI * 2) * 0.6 * walk, bob = Math.abs(Math.cos(t * 2 * Math.PI * 2)) * 0.12 * walk;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}><group position={[0, bob, 0]}>
      {/* ноги: пивот в бедре */}
      <group position={[-0.5, 2, 0]} rotation={[st, 0, 0]}>
        <RoundedBox args={[0.98, 2, 1]} radius={R} smoothness={S} position={[0, -1, 0]} castShadow receiveShadow><Plastic color={pants} /></RoundedBox>
      </group>
      <group position={[0.5, 2, 0]} rotation={[-st, 0, 0]}>
        <RoundedBox args={[0.98, 2, 1]} radius={R} smoothness={S} position={[0, -1, 0]} castShadow receiveShadow><Plastic color={pants} /></RoundedBox>
      </group>
      {/* торс: дыхание масштабом от таза */}
      <group position={[0, 2, 0]} scale={[1, chest, 1 + 0.6 * (chest - 1)]}>
        <RoundedBox args={[2, 2, 1]} radius={R} smoothness={S} position={[0, 1, 0]} castShadow receiveShadow><Plastic color={shirt} /></RoundedBox>
      </group>
      {/* руки: пивот в плече */}
      <group position={[-1.5, 3.8 + lift, 0]} rotation={[-st * 0.8, 0, -armOut]}>
        <RoundedBox args={[0.98, 2, 1]} radius={R} smoothness={S} position={[0, -0.8, 0]} castShadow receiveShadow><Plastic color={skin} /></RoundedBox>
      </group>
      <group position={[1.5, 3.8 + lift, 0]} rotation={[st * 0.8 * (1 - raise), 0, armOut + raise * (2.6 + swing)]}>
        <RoundedBox args={[0.98, 2, 1]} radius={R} smoothness={S} position={[0, -0.8, 0]} castShadow receiveShadow><Plastic color={skin} /></RoundedBox>
      </group>
      {/* голова */}
      <group position={[0, 4.05 + lift * 1.2, 0]} rotation={[pitch + nod, yaw, 0]} scale={pop}>
        <RoundedBox args={[1.2, 1.15, 1.2]} radius={0.12} smoothness={S} position={[0, 0.6, 0]} castShadow receiveShadow><Plastic color={skin} /></RoundedBox>
        <RoundedBox args={[1.3, 0.35, 1.3]} radius={0.1} smoothness={S} position={[0, 1.22, -0.03]} castShadow><Plastic color={hair} clearcoat={0.4} /></RoundedBox>
        <mesh position={[0, 0.58, 0.605]}><planeGeometry args={[1.0, 1.0]} /><meshStandardMaterial map={tex} transparent alphaTest={0.05} roughness={0.5} polygonOffset polygonOffsetFactor={-2} /></mesh>
      </group>
    </group></group>
  );
}
