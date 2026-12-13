// story.js — «Ночная смена: 3 правила». Мир — чистая функция от времени t (секунды озвучки voice/narration.wav).
import * as RIG from './roblox_rig.js';
import { buildStore, buildOutside, buildRoom } from './sets.js';
import * as FX from './fx.js';
const { ease, progress: pr, lerp, clamp } = RIG;

export async function init({ THREE, scene, camera }) {
  // отладка: ?cam=x,y,z,lx,ly,lz — своя камера; ?light=store — принудительный свет
  const q = new URLSearchParams(location.search);
  const DBG = { cam: q.get('cam') ? q.get('cam').split(',').map(Number) : null, light: q.get('light') };
  const subs = await (await fetch('subs.json')).json();
  const asr = (await (await fetch('voice/asr.json')).json()).words;
  scene.fog = new THREE.Fog('#0b1022', 70, 260);
  const store = buildStore(scene), out = buildOutside(scene), room = buildRoom(scene);
  // атмосфера (fx.js): пыль в зале, конусы под лампами, дождь у фасада — управляет script.js в world(t)
  const atmo = {
    dust: FX.createDust(THREE, [-13.8, 13.8, 0.4, 8.8, -9.8, 9.8], 900, { size: 0.05 }),
    cones: FX.createLightCones(THREE, [[-9, 8.85, -5], [-1, 8.85, -5], [7, 8.85, -5], [-9, 8.85, 3], [-1, 8.85, 3], [7, 8.85, 3]], { opacity: 0.035 }),
    rain: FX.createRain(THREE, [-34, 34, 0, 16, 10.9, 48], 2600),
  };
  scene.add(atmo.dust, atmo.cones, atmo.rain);

  // ── Персонажи (ники не показываем — это хоррор)
  const hero = RIG.createR6Character({ skin: '#F5CD30', shirt: '#3A6FD8', pants: '#3B3F4A', face: 'smile', hat: 'hair', hatColor: '#5A3A22',
    vest: '#2FA24B', extras: ['headphones'], extrasColor: '#E8E8E8' });
  const manager = RIG.createR6Character({ skin: '#E8B98E', shirt: '#D9D9D9', pants: '#2F3542', face: 'tired', hat: 'hair', hatColor: '#3b3b3b', jacket: '#5A5F66' });
  const redcap = RIG.createR6Character({ skin: '#E3C9A8', shirt: '#3B3B3B', pants: '#1E1E24', face: 'stare', hat: 'cap', hatColor: '#E01E1E', height: 1.18 });
  const rain = RIG.createR6Character({ skin: '#D8DDE0', shirt: '#E9B81C', pants: '#3a3a2a', face: 'void', hat: 'hood', hatColor: '#E9B81C', coat: '#E9B81C', height: 1.12 });
  const friends = [0, 1, 2].map(i => RIG.createR6Character({ shirt: ['#E0322B', '#9B51E0', '#F2994A'][i], pants: '#333', face: 'happy', hat: i === 1 ? 'cap' : 'hair', hatColor: '#222' }));
  const cast = [hero, manager, redcap, rain, ...friends];
  for (const c of cast) { scene.add(c.group); c.group.visible = false; }
  // реквизит
  const mk = (geo, color, extra) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .5, ...extra })); m.castShadow = true; return m; };
  const heroPhone = mk(new THREE.BoxGeometry(0.5, 0.9, 0.08), '#111'); heroPhone.rotation.x = -Math.PI / 2; heroPhone.position.set(0, -0.15, 0.25);
  const heroCan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 18), store.flyingCan.material); heroCan.position.set(0, -0.2, 0.15); heroCan.castShadow = true;
  const camcorder = mk(new THREE.BoxGeometry(0.6, 0.6, 1.0), '#222'); camcorder.position.set(0, -0.1, 0.5);
  const money = mk(new THREE.BoxGeometry(0.9, 0.12, 0.45), '#6fa56a'); money.position.set(0, -0.2, 0.3);
  const vestItem = mk(new THREE.BoxGeometry(1.2, 1.4, 0.15), '#2FA24B'); vestItem.position.set(0, -0.4, 0.35);
  const sticky = mk(new THREE.BoxGeometry(0.7, 0.7, 0.03), '#FFE45C'); sticky.position.set(0, -0.15, 0.45);
  const keyRing = store.keys.clone(); keyRing.position.set(0, -0.2, 0.3);
  // башня молока (до 20 пакетов) — у красной кепки на руках
  const milkTower = new THREE.Group(); const towerBoxes = [];
  for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(store.milkGeo, store.milkM); m.castShadow = true; m.position.set(((i % 2) - 0.5) * 0.6, Math.floor(i / 2) * 1.0, 0); milkTower.add(m); towerBoxes.push(m); }
  scene.add(milkTower); milkTower.visible = false;
  // 20 пакетов на прилавке
  const milkPile = new THREE.Group(); const pileBoxes = [];
  for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(store.milkGeo, store.milkM); m.castShadow = true;
    m.position.set(-11.75 + (i % 4) * 0.6 + RIG.hash(i) * 0.08, 3.8 + Math.floor(i / 4) * 1.0, 2.3 + (RIG.hash(i + 3) - 0.5) * 0.4); m.rotation.y = (RIG.hash(i + 9) - 0.5) * 0.6; milkPile.add(m); pileBoxes.push(m); }
  scene.add(milkPile); milkPile.visible = false;
  // машина менеджера
  const car = RIG.createCar({ color: '#5E6B7A' }); scene.add(car);
  // пузырь «из-за двери» холодильной камеры
  const doorVoice = new THREE.Group(); doorVoice.position.set(8, 6.2, -9.2); scene.add(doorVoice);
  let doorBubble = null, doorBubbleText = null;
  const doorSay = (text) => {
    if (text === doorBubbleText) return; doorBubbleText = text;
    if (doorBubble) { doorVoice.remove(doorBubble); doorBubble = null; }
    if (text) { doorBubble = RIG.createChatBubble(text, { maxChars: 24 }); doorVoice.add(doorBubble); }
  };
  // пузырь телефона
  const phoneVoice = new THREE.Group(); phoneVoice.position.set(-7.5, 4.6, 2.2); scene.add(phoneVoice);
  let phBubble = null, phText = null;
  const phoneSay = (text) => {
    if (text === phText) return; phText = text;
    if (phBubble) { phoneVoice.remove(phBubble); phBubble = null; }
    if (text) { phBubble = RIG.createChatBubble(text, { maxChars: 22 }); phBubble.scale.multiplyScalar(0.7); phoneVoice.add(phBubble); }
  };

  // ── Свет: режимы сцены
  const hideLight = new THREE.PointLight('#8fa6ff', 0, 9, 1.4); hideLight.position.set(-8.2, 2.4, -1.8); scene.add(hideLight);
  const fogCol = new THREE.Color();
  function lightMode(mode, k = 1) {
    // по умолчанию всё выключено, включаем нужное
    store.setLights(0); out.moonLight.intensity = 0; out.lamp.setOn(0); out.signLight.intensity = 0; out.spill.intensity = 0;
    room.lampLight.intensity = 0; room.amb.intensity = 0; room.key.intensity = 0; hideLight.intensity = 0;
    out.moonLight.color.set('#9db4ff');
    if (mode === 'store') { store.setLights(k); out.moonLight.intensity = 0.25; scene.background = fogCol.set('#0b1022'); }
    if (mode === 'outside') {
      out.moonLight.intensity = 0.6; out.signLight.intensity = 30; out.spill.intensity = 140 * k; store.setLights(0.85 * k);
      scene.background = fogCol.set('#0b1022');
    }
    if (mode === 'room') { room.lampLight.intensity = 40; room.amb.intensity = 0.7; room.key.intensity = 0.5; scene.background = fogCol.set('#05070f'); }
    if (mode === 'dark') {
      // «читаемая темнота»: холодная заливка + лунный свет из витрины, тёплых ламп нет
      store.setLights(0); out.moonLight.intensity = 0.9; store.amb.intensity = 0.55 * k; store.amb.color.set('#7f95d6'); store.amb.groundColor.set('#1c2233');
      store.fill1.intensity = 6; store.fill1.color.set('#6f86d8'); scene.background = fogCol.set('#03050c'); hideLight.intensity = 9;
    } else { store.amb.color.set('#fffaf0'); store.amb.groundColor.set('#6b6457'); store.fill1.color.set('#fff4e0'); }
    if (mode === 'dawn') {
      store.setLights(0); store.amb.intensity = 0.7; out.moonLight.intensity = 2.2 * k; out.moonLight.color.set('#FFB36B');
      scene.background = fogCol.set('#F0A86A');
    }
    if (mode === 'day') { store.setLights(0.9); out.moonLight.intensity = 1.6; out.moonLight.color.set('#FFE2B8'); out.signLight.intensity = 0; scene.background = fogCol.set('#9cc7ea'); }
    scene.fog.color.copy(scene.background);
    // тени считаем только у тех источников, что реально светят (каждая карта теней — отдельный проход рендера)
    store.top.castShadow = store.top.intensity > 0.05; out.moonLight.castShadow = out.moonLight.intensity > 0.05 && mode !== 'store';
    room.key.castShadow = room.key.intensity > 0.05;
  }

  // ── Дорожки персонажей: сегменты [t0, t1) → fn(t). Вне сегментов персонаж скрыт.
  const tracks = new Map(cast.map(c => [c, []]));
  const seg = (c, t0, t1, fn) => tracks.get(c).push({ t0, t1, fn });
  const place = (c, x, y, z, ry = 0) => { c.group.position.set(x, y, z); c.group.rotation.y = ry; };

  // ── Камера: планы [t0, t1) с движением from → to (жёсткие склейки между планами)
  const shots = [];
  const shot = (t0, t1, from, to = from, o = {}) => shots.push({ t0, t1, from, to, ...o });
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

  // ── Слои
  const $ = (id) => document.getElementById(id);
  const ui = { subs: $('subs'), clock: $('clock'), clockV: document.querySelector('#clock .v'), rule: $('rule'), sticker: $('sticker'),
    stickerP: [...document.querySelectorAll('#sticker p')], phone: $('phone'), phoneScr: document.querySelector('#phone .scr'),
    title: $('title'), card: $('card'), cctv: $('cctv'), cctvCam: document.querySelector('#cctv .cam'), cctvTs: document.querySelector('#cctv .ts'), cctvRec: document.querySelector('#cctv .rec'), nosig: $('nosig'),
    map: $('map'), stamp: $('stamp'), stampB: document.querySelector('#stamp b'), stampTxt: document.querySelector('#stamp .txt'), stampSeal: document.querySelector('#stamp .seal'), flash: $('flash'), tint: $('tint'), red: $('redpulse'), grain: $('grain') };
  const cache = new Map();
  const setHTML = (el, html) => { if (cache.get(el) !== html) { el.innerHTML = html; cache.set(el, html); } };
  const show = (el, on) => { const c = on ? '' : 'hidden'; if (cache.get(el.id + ':v') !== c) { el.classList.toggle('hidden', !on); cache.set(el.id + ':v', c); } };

  const ctx = { THREE, scene, camera, store, out, room, hero, manager, redcap, rain, friends, car, milkTower, towerBoxes, milkPile, pileBoxes,
    atmo, FX, heroPhone, heroCan, camcorder, money, vestItem, sticky, keyRing, doorSay, phoneSay, lightMode, seg, place, shot, ui, setHTML, show, subs, asr, tracks, cast };
  const { buildStory } = await import('./script.js');
  const S = buildStory(ctx);       // { duration, sfx, world(t), overlay(t), noSubs:[[t0,t1]] }

  function update(t) {
    // флешбэк-вставки: мир/персонажи/камера берутся из другого момента (tw), слои и субтитры — из настоящего t
    const tw = S.remap ? S.remap(t) : t;
    // 1) мир по умолчанию (всё, что анимируется, сбрасываем каждый кадр)
    store.door.rotation.y = 0; store.bell.rotation.z = 0; store.coldDoor.position.set(0, 0, 0); store.coldDoor.rotation.y = 0;
    for (const d of store.fridgeDoors) d.rotation.y = 0;
    milkTower.visible = false; milkPile.visible = false; store.bills.visible = false; store.keys.visible = true;
    store.flyingCan.visible = false; store.sparks.update(t, -99); store.coatHung.visible = false; store.jacketHung.visible = false;
    store.rackPuddle.visible = false; for (const d of store.drips) d.visible = false;
    for (const p of store.puddles) p.visible = false;
    store.phoneScreenM.color.set('#05070a'); store.phoneLight.intensity = 0;
    store.scanGlass.material.color.set('#3a0a0a'); store.frost.material.opacity = 0;
    car.visible = false; doorSay(null); phoneSay(null);
    for (const c of cast) { c.say(null); c.hold(null, 'L'); c.hold(null, 'R'); }
    // 2) персонажи
    for (const [c, list] of tracks) {
      const s = list.find(s => tw >= s.t0 && tw < s.t1);
      c.group.visible = !!s;
      if (s) s.fn(tw);
    }
    // 3) сюжетный мир (свет, двери, реквизит)
    S.world(tw);
    if (DBG.light) lightMode(DBG.light);
    // 4) камера
    const sh = shots.find(s => tw >= s.t0 && tw < s.t1) || shots[shots.length - 1];
    const p = pr(tw, sh.t0, sh.t1, sh.ease || ease.inOut);
    v1.set(...sh.from.pos).lerp(v2.set(...sh.to.pos), p); camera.position.copy(v1);
    v1.set(...sh.from.look).lerp(v2.set(...sh.to.look), p);
    if (sh.shake) { const a = typeof sh.shake === "function" ? sh.shake(tw) : sh.shake; camera.position.x += Math.sin(t * 41) * a * 0.5; camera.position.y += Math.sin(t * 57 + 1) * a * 0.4; }
    camera.lookAt(v1);
    if (DBG.cam) { camera.position.set(DBG.cam[0], DBG.cam[1], DBG.cam[2]); camera.lookAt(DBG.cam[3], DBG.cam[4], DBG.cam[5]); }
    const cfx = S.camFx ? S.camFx(t) : null;   // «удар» зумом и тряска на пиках
    if (cfx && cfx.shake) { camera.position.x += Math.sin(t * 53) * cfx.shake * 0.5; camera.position.y += Math.sin(t * 71 + 2) * cfx.shake * 0.4; camera.lookAt(v1); }
    const fov = lerp(sh.from.fov || 40, sh.to.fov || sh.from.fov || 40, p) * (cfx && cfx.fov ? cfx.fov : 1);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    // 5) слои
    const cur = subs.find(s => t >= s.t0 && t < s.t1);
    const muted = S.noSubs.some(([a, b]) => t >= a && t < b);
    setHTML(ui.subs, cur && !muted ? (S.colorSubs ? S.colorSubs(cur.text) : cur.text) : '');
    ui.grain.style.backgroundPosition = `${(t * 997) % 300}px ${(t * 613) % 300}px, ${(t * 431) % 300}px ${(t * 271) % 300}px`;
    S.overlay(t);
  }
  const fx = (t) => ({ t, ...(S.fx ? S.fx(t) : {}) });
  return { duration: S.duration, sfx: S.sfx, update, fx };
}
