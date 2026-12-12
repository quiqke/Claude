import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Game } from './game';
import { Input } from './input';
import { UI } from './ui';
import { sfx } from './audio';
import { CG } from './sdk/crazygames';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const q = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const dpr = q.has('dpr') ? Number(q.get('dpr')) : Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2);
renderer.setPixelRatio(dpr); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07090b);
scene.fog = new THREE.Fog(0x07090b, 45, 95);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.3;
scene.add(new THREE.HemisphereLight(0x8aa0c4, 0x2a2420, 0.75));
const key = new THREE.DirectionalLight(0xbcd2ff, 0.6); key.position.set(-30, 60, -20); scene.add(key);

const startBtn = document.getElementById('start') as HTMLButtonElement; startBtn.disabled = true; startBtn.textContent = 'LOADING...';
CG.loadingStart();
const gl = new GLTFLoader();
const [marine, mutant, blob] = await Promise.all(['models/marine.glb', 'models/mutant.glb', 'models/zombie.glb'].map((u) => gl.loadAsync(u)));
CG.loadingStop(); startBtn.disabled = false; startBtn.textContent = 'START MISSION';
const game = new Game(scene, coarse, { marine, mutant, blob });
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 220);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.5, 0.9));
composer.addPass(new OutputPass());

const YAW = Math.PI / 4, PITCH = (55 * Math.PI) / 180;
const camDir = new THREE.Vector2(Math.sin(YAW), Math.cos(YAW));
let camDist = 15, cx = game.p.x, cz = game.p.z, menuT = 0;
function resize() {
  const w = innerWidth, h = innerHeight, a = w / h; renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h);
  camera.aspect = a; camera.fov = a < 0.8 ? 58 : a < 1.2 ? 48 : 42; camera.updateProjectionMatrix(); camDist = a < 0.8 ? 20 : 15;
}
addEventListener('resize', resize); resize();

let state: 'menu' | 'play' | 'pause' | 'end' = 'menu';
const pause = () => {
  if (state === 'play') { state = 'pause'; game.paused = true; document.getElementById('pause')!.classList.remove('hidden'); CG.gameplayStop(); }
  else if (state === 'pause') { state = 'play'; game.paused = false; document.getElementById('pause')!.classList.add('hidden'); CG.gameplayStart(); }
};
const input = new Input(game, camera, canvas, pause);
const ui = new UI(game, pause);
document.getElementById('resume')!.addEventListener('click', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });
game.onEnd = (win) => {
  state = 'end'; input.enabled = false; CG.gameplayStop(); if (win) CG.happyTime();
  ui.showEnd(win, !win); document.getElementById('hud')!.classList.add('hidden');
};
document.getElementById('bRestart')!.addEventListener('click', () => { location.hash = 'go'; location.reload(); });
document.getElementById('bRevive')!.addEventListener('click', async () => {
  const ok = await CG.showRewardedAd(() => sfx.setMuted(true), () => sfx.setMuted(false));
  if (!ok) return; game.revive(); document.getElementById('end')!.classList.add('hidden'); document.getElementById('hud')!.classList.remove('hidden'); state = 'play'; input.enabled = true; CG.gameplayStart();
});
function start() {
  if (state !== 'menu') return; state = 'play'; sfx.init(); input.enabled = true; CG.gameplayStart();
  document.getElementById('menu')!.classList.add('hidden'); document.getElementById('hud')!.classList.remove('hidden');
  game.onMsg('SUB-LEVEL 04 — FIND A WEAPON AND PUSH THROUGH', 'big');
}
document.getElementById('start')!.addEventListener('click', start);
if (location.hash === '#go') { history.replaceState(null, '', location.pathname + location.search); start(); }
void CG.init();

let last = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  input.update();
  if (state === 'play') game.update(dt); else if (state === 'end') game.update(dt * 0.4);
  // camera: iso follow with slight aim lead + shake
  const P = game.p; const lead = state === 'play' ? 2.2 : 0;
  const tx = P.x + Math.sin(P.aim) * lead, tz = P.z + Math.cos(P.aim) * lead;
  cx += (tx - cx) * Math.min(1, dt * 6); cz += (tz - cz) * Math.min(1, dt * 6);
  let yaw = YAW; if (state === 'menu') { menuT += dt; yaw = YAW + Math.sin(menuT * 0.25) * 0.5; }
  const sh = game.shake * 0.35;
  camera.position.set(cx + Math.sin(yaw) * Math.cos(PITCH) * camDist + (Math.random() - 0.5) * sh, Math.sin(PITCH) * camDist + (Math.random() - 0.5) * sh, cz + Math.cos(yaw) * Math.cos(PITCH) * camDist + (Math.random() - 0.5) * sh);
  camera.lookAt(cx, 0.8, cz);
  camDir.set(Math.sin(yaw), Math.cos(yaw));
  game.sync(dt, camDir);
  sfx.lx = P.x; sfx.lz = P.z;
  game.fx.setScale(renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)));
  if (state === 'play') ui.update(dt);
  composer.render();
}
requestAnimationFrame(frame);

(window as unknown as Record<string, unknown>).__ds = { game, input, start, setDist(d: number) { camDist = d; }, step(sec: number) { for (let t = 0; t < sec; t += 1 / 30) { game.update(1 / 30); game.sync(1 / 30, camDir); } } };
