import * as THREE from 'three';

export const uTime = { value: 0 };
export const SUN_DIR = new THREE.Vector3(-0.78, 0.33, 0.42).normalize();
export const FOG_COLOR = new THREE.Color(0xe9c08e);

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG_COLOR, 110, 430);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 1, 1400);

  // Небо: градиент золотого часа с солнечным ореолом
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 uSun;
      void main(){
        float h = vDir.y;
        vec3 zen = vec3(0.32,0.46,0.70);
        vec3 mid = vec3(0.78,0.74,0.70);
        vec3 hor = vec3(0.99,0.78,0.52);
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.18, h));
        c = mix(c, zen, smoothstep(0.15, 0.7, h));
        c = mix(c, vec3(0.86,0.70,0.52), smoothstep(0.0,-0.2,h));
        float s = max(dot(normalize(vDir), uSun), 0.0);
        c += vec3(1.0,0.72,0.38) * pow(s, 8.0) * 0.55 + vec3(1.0,0.9,0.7) * pow(s, 400.0) * 3.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  sky.onBeforeRender = (_r, _s, cam) => sky.position.copy(cam.position);

  // Окружение для отражений и мягкого заполняющего света
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat.clone());
  (envSky.material as THREE.ShaderMaterial).fragmentShader = skyMat.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
  envScene.add(envSky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(100, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b6a3a }));
  ground.position.y = -2;
  envScene.add(ground);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.32;

  const hemi = new THREE.HemisphereLight(0xa9bde6, 0x5a4428, 0.42);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffb468, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 520;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(sun.target);

  return { renderer, scene, camera, sun };
}

/** Внедрить колыхание ветром в стандартный материал (для деревьев, пшеницы, флагов). */
export function addSway(mat: THREE.Material, amp: number, freq = 1.6, minY = 0.0) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(modelMatrix[3][0], 0.0, modelMatrix[3][2]);
      #endif
      float hh = max(transformed.y - ${minY.toFixed(2)}, 0.0);
      float sw = (sin(uTime * ${freq.toFixed(2)} + ip.x * 0.17 + ip.z * 0.13) + 0.4 * sin(uTime * ${(freq * 2.7).toFixed(2)} + ip.x * 0.5)) * ${amp.toFixed(4)} * hh * hh;
      transformed.x += sw; transformed.z += sw * 0.6;`,
    );
  };
}
