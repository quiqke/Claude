// story.js — «The Pinewood Hotel». Мир — чистая функция от t (секунды voice/narration.wav).
import * as RIG from './roblox_rig.js';
import { buildLobby, buildOffice, buildHall, buildOutside, buildRoadside } from './sets.js';
import * as FX from './fx.js';
const { ease, progress: pr, lerp } = RIG;

export async function init({ THREE, scene, camera, renderer, cine }) {
  // отладка: ?cam=x,y,z,lx,ly,lz — своя камера
  const q = new URLSearchParams(location.search);
  const DBG = { cam: q.get('cam') ? q.get('cam').split(',').map(Number) : null, lint: q.get('lint') === '1' };
  const subs = await (await fetch('subs.json')).json();
  scene.background = new THREE.Color('#05070d');
  const rig = FX.createMoodRig(THREE, scene, { shadowBox: 34, keyPos: [-16, 34, 22], mapSize: 2048 });
  const lobby = buildLobby(scene), office = buildOffice(scene), hall = buildHall(scene), out = buildOutside(scene), road = buildRoadside(scene);
  // атмосфера
  const atmo = {
    rain: FX.createRain(THREE, [-50, 50, 0, 30, 14.8, 95], 4200, { len: 1.1, speed: 30, wind: 4 }),
    rainRoad: FX.createRain(THREE, [-340, -260, 0, 24, 60, 100], 2200, { len: 1.1, speed: 30, wind: 4 }),
    dust: FX.createDust(THREE, [-17, 17, 0.5, 12.5, -9.5, 13.5], 900, { size: 0.045 }),
    motes: FX.createSparkles(THREE, { count: 70, scale: [30, 10, 20], size: 1.4, speed: 0.25, opacity: 0.35, color: '#ffe6b8', height: 1080 }),
    sunMotes: FX.createSparkles(THREE, { count: 50, scale: [7, 7, 5], size: 1.6, speed: 0.3, opacity: 0.5, color: '#ffd8a0', height: 1080, seed: 4 }),
  };
  atmo.motes.position.set(0, 6, 2); atmo.sunMotes.position.set(6, 4, -13.5);
  scene.add(atmo.rain, atmo.rainRoad, atmo.dust, atmo.motes, atmo.sunMotes);
  // «ключ на лицо»: мягкий источник со стороны камеры на объекте плана (как свет на площадке)
  const faceKey = new THREE.PointLight('#ffe6c8', 0, 14, 1.6); scene.add(faceKey);
  const back = FX.createBacklight(THREE, scene, { color: '#d8e6ff', intensity: 160, distance: 10 });

  // ── Персонажи (оригинальные блочные, без ников)
  const hero = RIG.createR6Character({ skin: '#F2C230', shirt: '#2f7fe0', pants: '#2b3d8f', face: 'neutral', hat: 'hair', hatColor: '#6a3a1c', jacket: '#e07a2a', height: 1.2 });
  const manager = RIG.createR6Character({ skin: '#E9B98C', shirt: '#f2f2f2', pants: '#2c3474', face: 'tired', hat: 'hair', hatColor: '#8a8f9a', coat: '#8c2a3e', height: 1.26 });
  const suit = RIG.createR6Character({ skin: '#F0D2B0', shirt: '#ffffff', pants: '#7d8794', face: 'neutral', hat: 'hair', hatColor: '#3a2a22', jacket: '#8e98a6', height: 1.25 });
  manager.group.userData.keyMul = 0.35; suit.group.userData.keyMul = 0.5;
  // яркий стиль: чистый стилизованный пластик (roughness 0.35–0.45, metalness 0.05) у всех персонажей
  for (const ch of [hero, manager, suit]) ch.group.traverse(o => { if (o.isMesh && o.material && o.material.roughness !== undefined && !o.material.map) {
    o.material = o.material.clone(); o.material.roughness = Math.min(0.45, Math.max(0.35, o.material.roughness)); o.material.metalness = 0.05; } });
  // Face Fill + Rim на каждом персонаже: свет всегда «в эфире» (смена числа источников = перекомпиляция шейдеров)
  const charLights = [hero, manager, suit].map(ch => {
    const fill = new THREE.PointLight('#ffe2bf', 0, 11, 1.5), rim = new THREE.PointLight('#cfe0ff', 0, 12, 1.4);
    scene.add(fill, rim); return { ch, fill, rim };
  });
  // мокрый костюм: глянец
  suit.group.traverse(o => { if (o.isMesh && o.material && o.material.clearcoat !== undefined && o !== suit.head) { o.material = o.material.clone(); o.material.clearcoat = 0.8; o.material.clearcoatRoughness = 0.12; o.material.roughness = 0.35; } });
  // «оно» в лифте: бесконечно длинные чёрные ноги + сгорбленный силуэт
  const creature = new THREE.Group(); scene.add(creature);
  const blackM = new THREE.MeshPhysicalMaterial({ color: '#050507', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const legs = [];
  for (const x of [-0.45, 0.45]) {
    const hip = new THREE.Group(); hip.position.set(x, 11.5, 0); creature.add(hip);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 6, 0.34), blackM); thigh.position.y = -3; thigh.castShadow = true; hip.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -6; hip.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.5, 0.28), blackM); shin.position.y = -2.75; shin.castShadow = true; knee.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 1.1), blackM); foot.position.set(0, -5.5, 0.35); knee.add(foot);
    legs.push({ hip, knee });
  }
  const cTorso = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.2, 0.8), blackM); cTorso.position.set(0, 13, 0.6); cTorso.rotation.x = 0.9; cTorso.castShadow = true; creature.add(cTorso);
  const cArms = [];
  for (const x of [-0.9, 0.9]) { const a = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.5, 0.22), blackM); a.position.set(x, 9.2, 1.4); a.rotation.x = 0.15; a.castShadow = true; creature.add(a); cArms.push(a); }
  creature.visible = false;
  creature.walk = (t, k) => { for (let i = 0; i < 2; i++) { const ph = Math.sin(t * 2.2 + i * Math.PI) * k; legs[i].hip.rotation.x = ph * 0.25; legs[i].knee.rotation.x = Math.max(0, -ph) * 0.4; } };
  const cast = [hero, manager, suit];
  for (const c of cast) { scene.add(c.group); c.group.visible = false; }
  // реквизит в руках
  const mk = (geo, color, extra) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .5, ...extra })); m.castShadow = true; return m; };
  const heroPhone = mk(new THREE.BoxGeometry(0.5, 0.9, 0.08), '#111'); heroPhone.rotation.x = -Math.PI / 2; heroPhone.position.set(0, -0.15, 0.25);
  const heroPhoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.8), new THREE.MeshBasicMaterial({ color: '#7fb0ff', toneMapped: false })); heroPhoneScr.position.z = 0.045; heroPhone.add(heroPhoneScr);
  const binderHand = mk(new THREE.BoxGeometry(1.3, 1.7, 0.2), '#B3262A'); binderHand.position.set(0, -0.2, 0.4);
  const keysHand = lobby.keyRing.clone(); keysHand.position.set(0, -0.2, 0.3); keysHand.rotation.x = Math.PI / 2;
  const receiverHand = lobby.receiver.clone(); receiverHand.position.set(0, -0.1, 0.3); receiverHand.rotation.set(0, Math.PI / 2, Math.PI / 2);
  const coffee = new THREE.Group(); { const cup = mk(new THREE.CylinderGeometry(0.28, 0.22, 0.75, 14), '#f2efe8'); coffee.add(cup); const lid = mk(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 14), '#3a2a20'); lid.position.y = 0.4; coffee.add(lid); }
  coffee.position.set(0, -0.15, 0.3);
  const envelope = mk(new THREE.BoxGeometry(1.1, 0.6, 0.08), '#e9dfc4'); envelope.position.set(0, -0.2, 0.35);
  for (let i = 0; i < 3; i++) { const b = mk(new THREE.BoxGeometry(0.92, 0.3, 0.02), '#8fbf86'); b.position.set(-0.04 + i * 0.04, 0.3 + i * 0.03, -0.02 + i * 0.02); b.rotation.z = (i - 1) * 0.06; envelope.add(b); }
  const bill100 = mk(new THREE.BoxGeometry(1.0, 0.45, 0.03), '#8fbf86'); bill100.position.set(0, -0.15, 0.3); bill100.rotation.x = Math.PI / 2;
  const key404 = new THREE.Group(); { const tag = mk(new THREE.BoxGeometry(0.5, 0.75, 0.07), '#C9A24A', { metalness: 0.9, roughness: 0.3 }); key404.add(tag);
    const lbl = RIG.createLabel({ w: 0.42, h: 0.3, bg: '#C9A24A', color: '#2a1a0c', font: 'bold 160px Oswald', text: '404' }); lbl.position.z = 0.04; key404.add(lbl);
    const lbl2 = lbl.clone(); lbl2.position.z = -0.04; lbl2.rotation.y = Math.PI; key404.add(lbl2);
    const blade = mk(new THREE.BoxGeometry(0.1, 0.6, 0.05), '#C9A24A', { metalness: 0.9, roughness: 0.3 }); blade.position.y = -0.65; key404.add(blade); }
  key404.position.set(0, -0.25, 0.35);
  const key404Big = key404.clone(); key404Big.scale.setScalar(2.6); scene.add(key404Big); key404Big.visible = false;   // ключ у окна в финале
  const key404Desk = key404.clone(); key404Desk.rotation.x = -Math.PI / 2; scene.add(key404Desk); key404Desk.visible = false;
  // машины
  const heroCar = RIG.createCar({ color: '#7a2f2a' }); scene.add(heroCar);
  const mgrCar = RIG.createCar({ color: '#4a5560' }); scene.add(mgrCar);
  const brokenCar = RIG.createCar({ color: '#7a2f2a', lights: false }); scene.add(brokenCar);
  brokenCar.position.set(-300 + 1, 0, 77.5); brokenCar.rotation.y = Math.PI / 2 + 0.08;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 2.6), new THREE.MeshPhysicalMaterial({ color: '#7a2f2a', clearcoat: 1, roughness: 0.35 }));
  hood.position.set(0, 2.05, 2.7); hood.rotation.x = -0.9; hood.position.z = 2.2; hood.position.y = 2.9; brokenCar.add(hood);

  // ── Дорожки персонажей
  const tracks = new Map(cast.map(c => [c, []]));
  const seg = (c, t0, t1, fn) => tracks.get(c).push({ t0, t1, fn });
  const place = (c, x, y, z, ry = 0) => { c.group.position.set(x, y, z); c.group.rotation.y = ry; };
  // ── Камера: планы [t0, t1) from → to. o: { ease, sway, focus:[x,y,z]|char, dof, fovTo, cctv }
  const shots = [];
  const shot = (t0, t1, from, to = from, o = {}) => shots.push({ t0, t1, from, to, ...o });
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), tmp = new THREE.Vector3();

  // ── Слои
  const $ = (id) => document.getElementById(id);
  const ui = { subs: $('subs'), clock: $('clock'), clockV: document.querySelector('#clock .v'), rule: $('rule'), binder: $('binder'),
    binderP: [...document.querySelectorAll('#binder p')], phone: $('phone'), phoneScr: document.querySelector('#phone .scr'),
    title: $('title'), card: $('card'), cctv: $('cctv'), cctvCam: document.querySelector('#cctv .cam'), cctvTs: document.querySelector('#cctv .ts'), cctvRec: document.querySelector('#cctv .rec'), nosig: $('nosig'),
    stamp: $('stamp'), stampB: document.querySelector('#stamp b'), stampTxt: document.querySelector('#stamp .txt'), stampSeal: document.querySelector('#stamp .seal'), flash: $('flash'), tint: $('tint'), red: $('redpulse') };
  const cache = new Map();
  const setHTML = (el, html) => { if (cache.get(el) !== html) { el.innerHTML = html; cache.set(el, html); } };
  const show = (el, on) => { const c = on ? '' : 'hidden'; if (cache.get(el.id + ':v') !== c) { el.classList.toggle('hidden', !on); cache.set(el.id + ':v', c); } };

  // яркий стиль: сочнее все материалы, без чистого чёрного (глубокие цветные тени вместо провалов)
  { const seen = new Set(), hsl = {};
    scene.traverse(o => { const ms = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { if (!m || seen.has(m) || !m.color || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) continue; seen.add(m);
        m.color.getHSL(hsl); if (hsl.s > 0.05) hsl.s = Math.min(1, hsl.s * 1.12 + 0.03); if (hsl.l < 0.09) hsl.l = 0.09; if (hsl.l > 0.86) hsl.l = 0.86; m.color.setHSL(hsl.h, hsl.s, hsl.l); } }); }
  const ctx = { THREE, scene, camera, renderer, rig, back, lobby, office, hall, out, road, atmo, hero, manager, suit, creature, cArms, cTorso, cast,
    heroPhone, heroPhoneScr, binderHand, keysHand, receiverHand, coffee, envelope, bill100, key404, key404Big, key404Desk, heroCar, mgrCar, brokenCar,
    FX, seg, place, shot, shots, ui, setHTML, show, subs, tracks };
  const { buildStory } = await import('./script.js');
  const S = buildStory(ctx);
  if (DBG.lint) console.log(FX.lintShots(shots).join('\n'));

  let focus = 10, curShot = null;
  function update(t) {
    const tw = S.remap ? S.remap(t) : t;
    for (const c of cast) { c.say(null); c.hold(null, 'L'); c.hold(null, 'R'); }
    for (const [c, list] of tracks) {
      const s = list.find(s => tw >= s.t0 && tw < s.t1);
      c.group.visible = !!s;
      if (s) s.fn(tw);
    }
    // камера
    const sh = shots.find(s => tw >= s.t0 && tw < s.t1) || shots[shots.length - 1];
    curShot = sh;
    const p = pr(tw, sh.t0, sh.t1, sh.ease || ease.inOut);
    v1.set(...sh.from.pos).lerp(v2.set(...sh.to.pos), p); camera.position.copy(v1);
    const look = tmp.set(...sh.from.look).lerp(v2.set(...sh.to.look), p).clone();
    if (sh.track) { const w = new THREE.Vector3(); sh.track.getWorldPosition(w);
      if (sh.trackLocal) { const q = new THREE.Quaternion(); sh.track.getWorldQuaternion(q); camera.position.applyQuaternion(q); look.applyQuaternion(q); }
      camera.position.add(w); look.add(w); }
    // крупный план персонажа: не ближе, чем «голова + плечи» (высота кадра ≈ 3.8 studs)
    if (sh.pull && sh.focus && sh.focus.group) {
      const fov0 = lerp(sh.from.fov || 40, sh.to.fov || sh.from.fov || 40, p);
      const dmin = (sh.frame || 1.9) / Math.tan(fov0 * Math.PI / 360), d = camera.position.distanceTo(look);
      if (d < dmin) camera.position.sub(look).multiplyScalar(dmin / d).add(look);
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    if (sh.roll) camera.rotation.z += typeof sh.roll === 'function' ? sh.roll(tw) : sh.roll;
    if (DBG.cam) { camera.position.set(DBG.cam[0], DBG.cam[1], DBG.cam[2]); camera.lookAt(DBG.cam[3], DBG.cam[4], DBG.cam[5]); }
    const cfx = S.camFx ? S.camFx(t, sh) : {};
    FX.applyCameraFx(camera, t, { sway: sh.cctv ? 0 : (sh.sway ?? 0.7), hits: cfx.hits || [], shake: cfx.shakeOpt || {} });
    const fov = lerp(sh.from.fov || 40, sh.to.fov || sh.from.fov || 40, p) * (cfx.fov || 1);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    // фокус DOF: точка/персонаж плана, иначе точка взгляда
    const f = sh.focus;
    if (f && f.group) { f.group.getWorldPosition(tmp); tmp.y += 4.6 * (f.group.scale.y || 1); focus = camera.position.distanceTo(tmp); }
    else if (Array.isArray(f)) focus = FX.focusDistance(camera, f);
    else focus = camera.position.distanceTo(look);
    // мир (свет, двери, реквизит, настроение)
    S.world(tw, { camera, look });
    if (sh.hide) for (const h of sh.hide) (h.group || h).visible = false;
    { const cp = camera.position, hp = new THREE.Vector3(), d = new THREE.Vector3();
      const ls = S.charLight ? S.charLight(tw, sh) : { fill: 7, rim: 14, fillColor: '#ffe2bf', rimColor: '#cfe0ff' };
      for (const { ch, fill, rim } of charLights) {
        const on = ch.group.visible && !(sh.cctv);
        ch.group.getWorldPosition(hp); hp.y += 4.6 * ch.group.scale.y;
        d.set(cp.x - hp.x, 0, cp.z - hp.z); const dist = d.length(); d.normalize();
        const near = dist < 40 ? 1 : 0;   // далеко от камеры — не нужен
        fill.position.set(hp.x + d.x * 3.2 - d.z * 1.2, hp.y + 1.0, hp.z + d.z * 3.2 + d.x * 1.2);
        rim.position.set(hp.x - d.x * 2.6 + d.z * 1.4, hp.y + 2.4, hp.z - d.z * 2.6 - d.x * 1.4);
        fill.intensity = on ? ls.fill * near : 0; rim.intensity = on ? ls.rim * near : 0;
        fill.color.set(ls.fillColor); rim.color.set(ls.rimColor);
      } }
    // ключевой на объекте плана: точка фокуса (голова персонажа / точка / взгляд), сбоку-сверху от камеры
    const fk = S.faceKey ? S.faceKey(tw, sh) : null;
    if (fk && fk.k > 0) {
      const fp = new THREE.Vector3();
      if (f && f.group) { f.group.getWorldPosition(fp); fp.y += 4.6 * (f.group.scale.y || 1); } else if (Array.isArray(f)) fp.set(...f); else fp.copy(look);
      if (sh.track) sh.track.getWorldPosition(fp);
      const dir = camera.position.clone().sub(fp); const d = dir.length(); dir.normalize();
      const side = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
      faceKey.position.copy(fp).addScaledVector(dir, Math.min(4.5, d * 0.65)).addScaledVector(side, 2.2).add(new THREE.Vector3(0, 2.2, 0));
      faceKey.intensity = 0.45 * fk.k * Math.min(1, sh.fk ?? 1) * ((f && f.group && f.group.userData.keyMul) || 1); faceKey.color.set(fk.color || '#ffe6c8'); faceKey.visible = true;
    } else faceKey.visible = false;
    // слои
    const cur = subs.find(s => t >= s.t0 && t < s.t1);
    const muted = S.noSubs.some(([a, b]) => t >= a && t < b);
    setHTML(ui.subs, cur && !muted ? (S.colorSubs ? S.colorSubs(cur.text) : cur.text) : '');
    S.overlay(t);
  }
  const fx = (t) => { const o = { t, focus, dof: curShot && curShot.dof != null ? curShot.dof : 0.55, ...(S.fx ? S.fx(t, curShot) : {}) }; if (curShot && curShot.exp && curShot.exp < 1) o.exposure = (o.exposure || 1) * curShot.exp;   // подсветка «тёмных» шотов больше не нужна
    // яркий сочный стиль: экспозиция 1.45, HueSaturation +0.18, BrightnessContrast 0.05/0.08, слабые виньетка/AO, bloom без «мыла»
    o.exposure = (o.exposure ?? 1) * 1.45;
    o.sat = 1.18 * Math.max(1, o.sat ?? 1);
    o.temp = Math.max(-0.15, Math.min(0.3, o.temp ?? 0));
    o.brightness = 0.05; o.contrast = 0.08;
    o.vignette = Math.min(o.vignette ?? 0.15, 0.15);
    o.ao = 0.45; o.bloom = 0.3;
    o.lift = [0.008, 0.009, 0.018];
    o.dof = Math.min(o.dof ?? 0, 0.35);
    return o; };
  return { duration: S.duration, sfx: S.sfx, update, fx };
}
