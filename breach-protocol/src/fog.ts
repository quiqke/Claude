import * as THREE from 'three';
export const fogU = {
  uFogMap: { value: null as THREE.DataTexture | null },
  uMapSize: { value: new THREE.Vector2(48, 32) },
  uLift: { value: 0 },
};
/** Darkens a material by the fog-of-war map (sampled by world XZ). */
export function fogify<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFogMap = fogU.uFogMap; sh.uniforms.uMapSize = fogU.uMapSize; sh.uniforms.uLift = fogU.uLift;
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
      #endif
      vWPos = (modelMatrix * wp4).xyz;`);
    sh.fragmentShader = 'varying vec3 vWPos; uniform sampler2D uFogMap; uniform vec2 uMapSize; uniform float uLift;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fv = texture2D(uFogMap, vWPos.xz / uMapSize).r;
      gl_FragColor.rgb *= mix(0.45, 1.0, max(fv, uLift));`);
  };
  m.customProgramCacheKey = () => 'fogify1';
  return m;
}
