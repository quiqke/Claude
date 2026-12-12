import * as THREE from 'three';
export const cutU = { uPlayer: { value: new THREE.Vector3() }, uCamDir: { value: new THREE.Vector2(0.7071, 0.7071) } };
/** Dither-cut walls standing between the camera and the player so he is never hidden. */
export function cutaway<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPlayer = cutU.uPlayer; sh.uniforms.uCamDir = cutU.uCamDir;
    sh.vertexShader = 'varying vec3 vCWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 cw4 = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        cw4 = instanceMatrix * cw4;
      #endif
      vCWP = (modelMatrix * cw4).xyz;`);
    sh.fragmentShader = 'varying vec3 vCWP; uniform vec3 uPlayer; uniform vec2 uCamDir;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      vec2 cd = vCWP.xz - uPlayer.xz; float cf = dot(cd, uCamDir); float cl = abs(cd.x * uCamDir.y - cd.y * uCamDir.x);
      if (vCWP.y > 0.3 && cf > 0.2 && cf < 11.0 && cl < 3.2) {
        float k = smoothstep(3.2, 1.8, cl) * smoothstep(0.2, 1.4, cf);
        float dz = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
        if (dz < k * 0.92) discard;
      }`);
  };
  m.customProgramCacheKey = () => 'cutaway1';
  return m;
}
