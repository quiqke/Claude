// PBR-материалы по умолчанию. Пластик персонажей/стекло/мокрое — MeshPhysicalMaterial с clearcoat и низким roughness,
// стены/картон — roughness 0.85+, светящееся — emissiveIntensity > 1 и toneMapped={false} (иначе Bloom с порогом 1 не сработает).
import React from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';

export const Plastic = ({ color, clearcoat = 0.8 }: { color: string; clearcoat?: number }) => (
  <meshPhysicalMaterial color={color} roughness={0.32} metalness={0} clearcoat={clearcoat} clearcoatRoughness={0.18} />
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
export const ReflectiveFloor = ({ color = '#151515', roughness = 0.75, mixStrength = 12, blur = [300, 100] as [number, number], resolution = 1024 }) => (
  <MeshReflectorMaterial blur={blur} resolution={resolution} mixBlur={1} mixStrength={mixStrength} roughness={roughness}
    depthScale={1.2} minDepthThreshold={0.4} maxDepthThreshold={1.4} color={color} metalness={0.4} mirror={0} />
);
