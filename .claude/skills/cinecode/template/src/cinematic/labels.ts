// Текстуры с текстом (вывески, меню) на canvas.
// В рендере @remotion/three кадр рисуется один раз (frameloop "never"), поэтому текстуру нельзя «дорисовать» потом:
// сначала ждём шрифты (useFontsReady → delayRender), монтируем ThreeCanvas только после этого, и рисуем синхронно.
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { delayRender, continueRender } from 'remotion';

export const DEFAULT_FONTS = ['900 100px Rubik', '700 100px Montserrat'];

export function useFontsReady(fonts: string[] = DEFAULT_FONTS) {
  const [handle] = useState(() => delayRender('fonts for canvas textures'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all(fonts.map(f => document.fonts.load(f))).then(() => { setReady(true); continueRender(handle); });
  }, []);
  return ready;
}

export function useCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  return useMemo(() => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d')!, w, h);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }, []);
}
