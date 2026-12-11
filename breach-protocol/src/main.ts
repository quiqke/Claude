import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Game, Unit } from './game';
import { CamCtl } from './camera';
import { Markers } from './markers';
import { Input } from './input';
import { UI } from './ui';
import { sfx } from './audio';
import { CG } from './sdk/crazygames';
import { fogU } from './fog';

const q = new URLSearchParams(location.search);
const coarse = matchMedia('(pointer:coarse)').matches;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const dpr = q.has('dpr') ? Number(q.get('dpr')) : Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
renderer.setPixelRatio(dpr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.35;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1119);
scene.fog = new THREE.FogExp2(0x0d141c, 0.006);
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.5, 200);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.05).texture; scene.environmentIntensity = 0.35;
scene.add(new THREE.HemisphereLight(0x4a6485, 0x2a2622, 1.1));
const moon = new THREE.DirectionalLight(0x8cb3e8, 1.4);
moon.position.set(26, 52, 8); moon.target.position.set(42, 0, 29);
moon.castShadow = true; moon.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -55, right: 55, top: 45, bottom: -45, near: 1, far: 120 });
moon.shadow.radius = 4; moon.shadow.intensity = 0.75;
moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04;
scene.add(moon, moon.target);

const game = new Game(scene, coarse); game.camera = camera;
const cam = new CamCtl(camera);
const markers = new Markers(scene, game);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.55, 0.88); composer.addPass(bloom);
composer.addPass(new OutputPass());
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); cam.resize(w, h);
  if (cam.menu >= 1 && !cam.deploying) { cam.tDist = cam.dist = w / h < 0.8 ? 19 : 15; }
}
cam.dist = cam.tDist = innerWidth / innerHeight < 0.8 ? 19 : 15;
cam.tx = 8.5; cam.tz = 47;
addEventListener('resize', resize); resize();

const ctl = {
  togglePause() {
    if (state !== 'play') return;
    game.paused = !game.paused; sfx.radio(!game.paused);
    if (game.paused) CG.gameplayStop(); else CG.gameplayStart();
    ui.icons();
  },
  focusOp(u: Unit) { cam.focus(u.x, u.z); },
  retry() { location.hash = 'retry'; location.reload(); },
  async revive() {
    const ok = await CG.showRewardedAd(() => sfx.setMuted(true), () => sfx.setMuted(false));
    if (ok) { game.revive(); ui.hideEnd(); ended = false; game.paused = false; CG.gameplayStart(); }
  },
};
const input = new Input(game, cam, canvas, markers, ctl);
const ui = new UI(game, input, cam, ctl);
let state: 'menu' | 'play' = 'menu', ended = false;
game.onEnd = (win) => {
  if (ended) return; ended = true; CG.gameplayStop(); sfx.setMuted(sfx.muted);
  if (win) { CG.happyTime(); sfx.win(); } else sfx.lose();
  ui.showEnd(win, !win);
};

// ---- briefing / deploy ----
const BR = ['BRAVO-ACTUAL: Pier 14, cold cargo warehouse. Thirteen Consortium guns guard a ledger that names every name.', 'Breach clean, sweep the dark, secure the MANIFEST. Nobody walks out with that drive but us.'];
function typeLine(el: HTMLElement, s: string, delay: number) { let i = 0; setTimeout(() => { const id = setInterval(() => { el.textContent = s.slice(0, ++i); if (i >= s.length) clearInterval(id); }, 18); }, delay); }
typeLine(document.getElementById('b1')!, BR[0], 400); typeLine(document.getElementById('b2')!, BR[1], 400 + BR[0].length * 18 + 300);

function deploy() {
  if (state === 'play') return; state = 'play'; sfx.init(); sfx.radio(true);
  document.getElementById('menu')!.classList.add('out'); setTimeout(() => document.getElementById('menu')!.classList.add('hidden'), 950);
  document.getElementById('hud')!.classList.remove('hidden');
  cam.deploying = true; cam.tx = 8.5; cam.tz = 47; cam.tDist = innerWidth / innerHeight < 0.8 ? 19 : 15; input.enabled = true; game.paused = true;
  ui.toast(coarse ? 'PLAN: tap floor to move · drag from operator to aim · then EXECUTE' : 'PLAN: click floor to move · drag from operator to aim · then EXECUTE (Space)', 5200);
  game.radio('Squad deployed at Pier 14. Plan your breach.', 'info', 'CMD');
}
document.getElementById('deploy')!.addEventListener('click', deploy);
if (location.hash === '#retry') { history.replaceState(null, '', location.pathname + location.search); deploy(); cam.menu = 0.3; }
void CG.init();

// ---- loop ----
let last = performance.now(), tAcc = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - last) / 1000); last = now; tAcc += rdt;
  input.update(rdt); game.update(rdt);
  const lead = game.sel.find((u) => u.alive && u.moving); if (lead && state === 'play' && cam.menu <= 0) cam.follow(lead.x, lead.z, rdt);
  cam.update(rdt, game.shake);
  sfx.lx = cam.tx; sfx.lz = cam.tz; fogU.uLift.value = cam.menu * 0.5;
  markers.update(rdt, tAcc, input.pointer); ui.update(rdt);
  game.fx.setScale((renderer.domElement.height) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
  composer.render();
}
requestAnimationFrame(frame);

(window as unknown as Record<string, unknown>).__bp = {
  game, cam, input, ui, deploy,
  step(sec: number) { const was = game.paused; game.paused = false; for (let t = 0; t < sec; t += 1 / 30) game.update(1 / 30); game.paused = was; },
};
