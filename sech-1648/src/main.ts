import './style.css';
import * as THREE from 'three';
import { createStage, uTime, SUN_DIR } from './scene';
import { buildTerrain, buildWater, Forest, buildMines, Wheat, buildDecor, buildPalisade, placeProp, minimapImage } from './world';
import { Effects } from './effects';
import { Game } from './game';
import { Squad } from './entities';
import { formationSlots } from './formation';
import { UnitRenderer } from './unitrender';
import { Markers } from './markers';
import { CameraCtl, Input } from './input';
import { UI } from './ui';
import { EnemyAI } from './ai';
import { sfx } from './audio';
import { PLAYER_BASE, ENEMY_BASE, MINE_SPOTS, BRIDGES, roadDist, terrainY } from './map';
import type { BuildingKind, Team, UnitKind } from './config';
import type { Formation } from './entities';

const canvas = document.getElementById('c') as HTMLCanvasElement;
const { renderer, scene, camera, sun } = createStage(canvas);
const params = new URLSearchParams(location.search);

// ---------- раскладка баз ----------
const LAYOUT: { kind: BuildingKind; team: Team; x: number; z: number }[] = [
  { kind: 'townhall', team: 0, x: -22, z: 76 },
  { kind: 'barracks', team: 0, x: 2, z: 66 },
  { kind: 'mill', team: 0, x: -52, z: 70 },
  { kind: 'house', team: 0, x: -36, z: 62 },
  { kind: 'house', team: 0, x: -40, z: 88 },
  { kind: 'house', team: 0, x: -8, z: 92 },
  { kind: 'house', team: 0, x: -25, z: 96 },
  { kind: 'forge', team: 0, x: 12, z: 84 },
  { kind: 'tower', team: 0, x: 16, z: 54 },

  { kind: 'townhall', team: 1, x: 30, z: -78 },
  { kind: 'barracks', team: 1, x: 6, z: -66 },
  { kind: 'stable', team: 1, x: 56, z: -94 },
  { kind: 'artillery', team: 1, x: 6, z: -94 },
  { kind: 'mill', team: 1, x: 62, z: -62 },
  { kind: 'forge', team: 1, x: 46, z: -80 },
  { kind: 'house', team: 1, x: 40, z: -58 },
  { kind: 'house', team: 1, x: 24, z: -100 },
  { kind: 'house', team: 1, x: 40, z: -104 },
  { kind: 'house', team: 1, x: -8, z: -80 },
  { kind: 'tower', team: 1, x: 14, z: -48 },
  { kind: 'tower', team: 1, x: 46, z: -46 },
];
const PALISADES = [
  [{ x: -48, z: 104 }, { x: -26, z: 109 }, { x: -2, z: 107 }, { x: 18, z: 100 }, { x: 27, z: 86 }, { x: 28, z: 72 }],
  [{ x: -14, z: -58 }, { x: -18, z: -88 }, { x: -6, z: -110 }, { x: 22, z: -116 }, { x: 54, z: -113 }, { x: 76, z: -101 }, { x: 84, z: -80 }, { x: 82, z: -56 }],
];
function segD(px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}
const blockers = (x: number, z: number) => {
  if (Math.hypot(x - PLAYER_BASE.x, z - PLAYER_BASE.z) < 34) return true;
  if (Math.hypot(x - ENEMY_BASE.x, z - ENEMY_BASE.z) < 34) return true;
  for (const l of LAYOUT) if (Math.hypot(x - l.x, z - l.z) < (l.kind === 'mill' ? 12 : 9)) return true;
  for (const m of MINE_SPOTS) if (Math.hypot(x - m.x, z - m.z) < 8) return true;
  for (const b of BRIDGES) if (Math.abs(x - b.x) < 8 && Math.abs(z - b.z) < b.halfL + 8) return true;
  for (const p of PALISADES) for (let i = 0; i < p.length - 1; i++) if (segD(x, z, p[i], p[i + 1]) < 3) return true;
  if (roadDist(x, z) < 3.5) return true;
  // поле сражения перед лагерем — открытое
  if (Math.hypot(x + 20, z - 44) < 16) return true;
  return false;
};

buildTerrain(scene);
buildWater(scene);
const forest = new Forest(scene, blockers);
const mines = buildMines(scene);
const wheat = new Wheat(scene);
buildDecor(scene, blockers);
const fx = new Effects(scene);
const game = new Game(scene, forest, mines, wheat, fx);
for (const p of PALISADES) game.colliders.push(...buildPalisade(scene, p));
for (const l of LAYOUT) game.addBuilding(l.kind, l.team, l.x, l.z, true);
// декоративные поля и реквизит
wheat.addField(-78, 92, 0, 0, 7, (x, z) => !blockers(x, z) || Math.hypot(x + 78, z - 92) < 8);
wheat.addField(86, -66, 1, 0, 6, (x, z) => Math.hypot(x - 86, z + 66) < 9);
placeProp(scene, 'well', -10, 82);
placeProp(scene, 'hay', -64, 82); placeProp(scene, 'hay', -61, 86); placeProp(scene, 'hay', 70, -50);
placeProp(scene, 'cart', 14, 72, 0.6); placeProp(scene, 'cart', 22, -64, 2.2);
placeProp(scene, 'well', 18, -82);
placeProp(scene, 'hay', 66, -88); placeProp(scene, 'hay', 46, -90);
for (const p of PALISADES) {
  const ends = [p[0], p[p.length - 1]];
  void ends;
}

// ---------- стартовые войска ----------
function deploy(kind: UnitKind, n: number, team: Team, cx: number, cz: number, fx_: number, fz_: number, form: Formation = 'line') {
  const us = [];
  for (let i = 0; i < n; i++) us.push(game.spawnUnit(kind, team, cx + (Math.random() - 0.5) * 2, cz + (Math.random() - 0.5) * 2));
  const sq = new Squad(team);
  sq.formation = form;
  game.squads.push(sq);
  for (const s of formationSlots(us, cx, cz, fx_, fz_, form)) {
    const u = s.u;
    u.x = s.x; u.z = s.z; u.y = terrainY(u.x, u.z); u.rot = s.rot; u.faceRot = s.rot;
    u.guardX = s.x; u.guardZ = s.z; u.hasSlot = true; u.slotX = s.x; u.slotZ = s.z;
    if (kind !== 'villager') { u.squad = sq; sq.members.push(u); }
  }
  return us;
}
function workers(team: Team, n: number, kind: 'field' | 'tree' | 'mine', x: number, z: number) {
  const us = deploy('villager', n, team, x, z, 0, 1, 'loose');
  if (kind === 'field') {
    const mill = game.buildings.find((b) => b.team === team && b.field);
    if (mill?.field) game.commandGather(us, mill.field, 'field');
  } else if (kind === 'tree') {
    const t = forest.nearest(x, z, 40);
    if (t) game.commandGather(us, t, 'tree');
  } else {
    const m = game.mineAt(x, z) ?? mines.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    game.commandGather(us, m, 'mine');
  }
}
// Запорожцы
deploy('pike', 14, 0, -26, 37, 0, -1);
deploy('musket', 18, 0, -26, 42, 0, -1);
deploy('cavalry', 8, 0, 2, 44, 0, -1);
deploy('cannon', 2, 0, -46, 46, 0.2, -1);
workers(0, 4, 'field', -50, 76);
workers(0, 4, 'tree', -52, 96);
workers(0, 3, 'mine', 24, 56);
// Коронное войско
deploy('pike', 12, 1, 30, -44, 0, 1);
deploy('musket', 12, 1, 30, -49, 0, 1);
deploy('cavalry', 4, 1, 58, -54, 0, 1);
deploy('cannon', 1, 1, 18, -56, 0, 1);
workers(1, 4, 'field', 58, -70);
workers(1, 4, 'tree', -24, -94);
workers(1, 3, 'mine', -18, -62);

// демонстрационная схватка (для проверки зрелищности): ?demo
if (params.has('stress')) {
  deploy('musket', 60, 0, -20, 30, 0, -1); deploy('pike', 50, 0, -20, 24, 0, -1); deploy('cavalry', 20, 0, 20, 30, 0, -1);
  deploy('musket', 60, 1, -20, -30, 0, 1); deploy('pike', 50, 1, -20, -24, 0, 1); deploy('cavalry', 20, 1, 20, -26, 0, 1); deploy('cannon', 4, 1, 0, -40, 0, 1);
}
if (params.has('demo')) {
  deploy('musket', 24, 1, -22, 17, 0, 1);
  deploy('pike', 20, 1, -22, 12, 0, 1);
  deploy('cavalry', 10, 1, 8, 16, -0.3, 1);
  deploy('cannon', 2, 1, -40, 12, 0.3, 1);
}

const units = new UnitRenderer(scene);
const markers = new Markers(scene);
const cam = new CameraCtl(camera, -20, 62);
const input = new Input(game, cam, canvas, markers);
const ui = new UI(game, input, cam, fx, minimapImage(256, forest, mines));
const ai = new EnemyAI(game);

if (params.has('demo')) {
  cam.tx = -18; cam.tz = 46; cam.dist = cam.tDist = 64;
  const red = game.units.filter((u) => u.team === 1 && (u.st.military || u.kind === 'cannon') && u.z > 0);
  setTimeout(() => { game.commandMove(red.filter((u) => u.kind !== 'cannon'), -22, 36, true, { x: 0, z: 1 }); }, 4000);
}

// ---------- экраны ----------
let running = params.has('auto') || params.has('demo') || params.has('stress');
const screen = document.getElementById('screen')!;
if (running) screen.style.display = 'none';
document.getElementById('start')!.addEventListener('click', () => {
  sfx.init();
  sfx.drum();
  running = true;
  screen.classList.add('hide');
  setTimeout(() => (screen.style.display = 'none'), 700);
  ui.message('Казаки, к бою! Враг стоит лагерем за рекой.', 'info');
  ui.message('Победа — сжечь вражескую Ратушу и казармы.', 'info');
});
document.getElementById('again')?.addEventListener('click', () => location.reload());

function showEnd(win: boolean) {
  const el = document.getElementById('end')!;
  el.style.display = 'flex';
  el.querySelector('h1')!.textContent = win ? 'Победа!' : 'Поражение';
  el.querySelector('.sub')!.textContent = win
    ? 'Коронное войско разбито, лагерь за рекой пылает. Слава Войску Запорожскому!'
    : 'Курень пал. Но казацкий род не переведётся — соберите силы снова.';
  const t = Math.floor(game.time);
  el.querySelector('.st')!.innerHTML = `
    <div><span>Время битвы</span><b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b></div>
    <div><span>Сражено врагов</span><b>${game.stats.kills[0]}</b></div>
    <div><span>Наши потери</span><b>${game.stats.lost[0]}</b></div>
    <div><span>Обучено воинов</span><b>${game.stats.trained[0]}</b></div>`;
  el.classList.add(win ? 'win' : 'lose');
  if (win) sfx.bell(); else sfx.horn();
}

// ---------- цикл ----------
window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});
camera.aspect = window.innerWidth / window.innerHeight;
camera.updateProjectionMatrix();

let last = performance.now();
let mmT = 0;
let ended = false;
let fpsAcc = 0, fpsN = 0, simMs = 0;
const fpsEl = document.getElementById('fps');
const shadowCam = sun.shadow.camera;
let menuT = 0;

function frame(now: number) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  const rdt = Math.min(0.05, raw);
  last = now;
  fpsAcc += raw; fpsN++;
  if (fpsAcc > 0.5) { if (fpsEl) fpsEl.textContent = `${Math.round(fpsN / fpsAcc)} FPS · ${game.units.filter((u) => !u.dead).length} юнитов · сим ${simMs.toFixed(1)} мс`; fpsAcc = 0; fpsN = 0; }
  const live = running && !input.paused && !game.over;
  const dt = live ? rdt : 0;
  if (live) {
    const t0 = performance.now();
    game.update(dt);
    ai.update(dt);
    forest.update(dt);
    simMs = simMs * 0.9 + (performance.now() - t0) * 0.1;
  }
  fx.update(dt);
  uTime.value += rdt;
  if (!running) {
    // медленный облёт в меню
    menuT += rdt;
    cam.tx = -18 + Math.sin(menuT * 0.05) * 12;
    cam.tz = 58 + Math.cos(menuT * 0.04) * 4;
  }
  cam.update(rdt);
  // тень следует за камерой
  const ext = cam.dist * 0.95 + 30;
  const tex = (ext * 2) / 4096;
  const sx = Math.round(cam.tx / tex) * tex, sz = Math.round((cam.tz - cam.dist * 0.15) / tex) * tex;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx + SUN_DIR.x * 220, SUN_DIR.y * 220, sz + SUN_DIR.z * 220);
  if (shadowCam.right !== ext) {
    shadowCam.left = -ext; shadowCam.right = ext; shadowCam.top = ext; shadowCam.bottom = -ext;
    shadowCam.updateProjectionMatrix();
  }
  input.update();
  units.update(game.units, game.squads, camera, uTime.value);
  markers.update(rdt, camera, input.sel.units, input.sel.building, game.units, game.buildings, game.time);
  for (const b of game.buildings) if (b.blades && !running) b.blades.rotation.z -= rdt * 0.9;
  ui.update(rdt);
  mmT -= rdt;
  if (mmT <= 0) { mmT = 0.1; ui.drawMinimap(); }
  sfx.listenX = cam.tx; sfx.listenZ = cam.tz - 10; sfx.zoom = cam.dist;
  sfx.flush();
  renderer.render(scene, camera);
  if (game.over && !ended) { ended = true; setTimeout(() => showEnd(game.over === 'win'), 1200); }
}
requestAnimationFrame(frame);

// отладка
/** Прогнать симуляцию вперёд (для тестов в медленном headless-рендере). */
function step(seconds: number, dt = 1 / 30) {
  for (let t = 0; t < seconds; t += dt) { game.update(dt); ai.update(dt); forest.update(dt); fx.update(dt); }
}
(window as unknown as Record<string, unknown>).__game = { game, cam, input, ai, fx, step, sfx, units, markers, camera, THREE };
