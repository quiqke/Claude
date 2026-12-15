// PBR-материалы по умолчанию. Пластик персонажей/стекло/мокрое — MeshPhysicalMaterial с clearcoat и низким roughness,
// стены/картон — roughness 0.85+, светящееся — emissiveIntensity > 1 и toneMapped={false} (иначе Bloom с порогом 1 не сработает).
import React from 'react';
import * as THREE from 'three';
import { MeshReflectorMaterial } from '@react-three/drei';

import { VIBRANT } from './style';
// Чистый стилизованный пластик (Vibrant): roughness 0.35–0.45, metalness 0.05, лёгкий глянец
export const Plastic = ({ color, clearcoat = VIBRANT.plastic.clearcoat, roughness = VIBRANT.plastic.roughness }: { color: string; clearcoat?: number; roughness?: number }) => (
  <meshPhysicalMaterial color={color} roughness={roughness} metalness={VIBRANT.plastic.metalness} clearcoat={clearcoat} clearcoatRoughness={0.2} />
);
export const Glass = ({ color = '#cfe0ff', opacity = 0.25 }: { color?: string; opacity?: number }) => (
  <meshPhysicalMaterial color={color} roughness={0.05} metalness={0} clearcoat={1} clearcoatRoughness={0.02} transparent opacity={opacity} depthWrite={false} />
);
export const Wet = ({ color }: { color: string }) => (
  <meshPhysicalMaterial color={color} roughness={0.15} metalness={0.05} clearcoat={1} clearcoatRoughness={0.05} />
);
export const Wall = ({ color }: { color: string }) => <meshStandardMaterial color={color} roughness={0.9} metalness={0} />;
export const Cardboard = ({ color = '#b48a5a' }: { color?: string }) => <meshStandardMaterial color={color} roughness={0.95} metalness={0} />;
export const Metal = ({ color = '#c9a24a', roughness = 0.3 }: { color?: string; roughness?: number }) => (
  <meshPhysicalMaterial color={color} roughness={roughness} metalness={1} clearcoat={0.4} />
);
// Неон, экраны, лампы, глаза в темноте
export const Glow = ({ color, intensity = 3 }: { color: string; intensity?: number }) => (
  <meshStandardMaterial color="#000000" emissive={color} emissiveIntensity={intensity} toneMapped={false} />
);

// Пол с размытым отражением: плитка, асфальт, лужи
export const ReflectiveFloor = ({ color = '#151515', roughness = 0.75, mixStrength = 12, blur = [300, 100] as [number, number], resolution = 1024, map }:
  { color?: string; roughness?: number; mixStrength?: number; blur?: [number, number]; resolution?: number; map?: THREE.Texture }) => (
  <MeshReflectorMaterial blur={blur} resolution={resolution} mixBlur={1} mixStrength={mixStrength} roughness={roughness} map={map}
    depthScale={1.2} minDepthThreshold={0.4} maxDepthThreshold={1.4} color={color} metalness={0.2} mirror={0} />
);
