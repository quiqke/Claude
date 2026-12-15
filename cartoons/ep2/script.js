// script.js — режиссура «The Pinewood Hotel». t — секунды озвучки voice/narration.wav (652 с).
// Персонаж — сегменты seg(char, t0, t1, fn); камера — планы shot(t0, t1, from, to, o); мир — world(t); слои — overlay(t).
import * as RIG from './roblox_rig.js';
const { ease, progress: pr, lerp, clamp, poseOf, applyPose } = RIG;

export function buildStory(c) {
  const { THREE, seg, place, shot, shots, hero, manager, suit, creature, lobby, office, hall, out, road, atmo, rig, back, ui, setHTML, show, FX } = c;
  const sfx = [];
  const S = (t, type, gain = 1, extra = {}) => sfx.push({ t: +t.toFixed(3), type, gain, ...extra });
  const BED = (name, t0, t1, gain = 1) => sfx.push({ type: 'bed', name, t0, t1, gain });
  const END = 652;
  const inR = (t, a, b) => t >= a && t < b;
  const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

  // ── движение по ключам [[t, x, z, ry?], …]
  function path(ch, t, keys, { anim = 'walk', speed = 1, idle = 'idle', ry = null, y = 0, back = false } = {}) {
    let i = keys.findIndex(k => k[0] > t);
    if (i === -1) i = keys.length;
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i)];
    if (a === b || t < keys[0][0]) {
      const k = t < keys[0][0] ? keys[0] : a;
      ch.group.position.set(k[1], y, k[2]);
      if (k[3] != null) ch.group.rotation.y = k[3]; else if (ry != null) ch.group.rotation.y = ry;
      ch.animate(idle, t); return false;
    }
    const p = clamp((t - a[0]) / (b[0] - a[0]));
    const moving = Math.hypot(b[1] - a[1], b[2] - a[2]) > 0.01;
    ch.group.position.set(lerp(a[1], b[1], p), y, lerp(a[2], b[2], p));
    if (moving) { ch.group.rotation.y = angTo(a[1], a[2], b[1], b[2]) + (back ? Math.PI : 0); ch.animate(anim, t, { speed }); }
    else { if (a[3] != null) ch.group.rotation.y = a[3]; else if (ry != null) ch.group.rotation.y = ry; ch.animate(idle, t); }
    return moving;
  }
  /** машина по ключам [[t, x, z], …]: позиция, курс по касательной, колёса */
  function drive(car, t, keys) {
    let i = keys.findIndex(k => k[0] > t); if (i === -1) i = keys.length;
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i)];
    const p = a === b ? 0 : ease.inOut(clamp((t - a[0]) / (b[0] - a[0])));
    car.position.set(lerp(a[1], b[1], p), 0, lerp(a[2], b[2], p));
    if (a !== b && Math.hypot(b[1] - a[1], b[2] - a[2]) > 0.1) car.rotation.y = angTo(a[1], a[2], b[1], b[2]);
    else if (a[3] != null) car.rotation.y = a[3];
    car.update((car.position.x + car.position.z) * 1.0);
  }
  const blink = (ch, t, base, ph = 0) => ch.setFace(RIG.blinkAt(t, 3.7, ph) ? 'blink' : base);
  const tremble = (ch, t, a = 1) => { ch.root.rotation.z += Math.sin(t * 47) * 0.012 * a; ch.root.position.x += Math.sin(t * 61) * 0.02 * a; };
  // сидит на стуле за стойкой
  const SEAT = [0, -5.0];
  function sitDesk(ch, t, { anim = 'sit', lookY = 0, lookX = 0, jolt = 0 } = {}) {
    place(ch, SEAT[0], 0.75 + jolt, SEAT[1], 0);
    if (anim === 'sit') ch.animate('sit', t); else { const P = poseOf('sit', t); const Q = poseOf(anim, t); for (const k of ['shL', 'shR', 'neck']) P[k] = Q[k]; applyPose(ch, P); RIG.breathe(ch, t); }
    if (lookY || lookX) ch.look(lookY, lookX);
  }
  // руки на краю стойки (вцепился)
  function gripPose(ch, t, k = 1) {
    const P = poseOf('sit', t);
    P.shL = [-1.35 * k, 0, 0.12]; P.shR = [-1.35 * k, 0, -0.12]; P.neck = [0.45, 0, 0];
    applyPose(ch, P); RIG.breathe(ch, t, 2);
  }

  // ── опорные точки
  const DOOR_OUT = [0, 17.5], DOOR_IN = [0, 11.5];
  const GUEST = [0, -0.55];            // гость у стойки (лицом к −z)
  const RACK = [-4.6, -8.3];
  const OFF_DOOR = [6, -10.1];
  const WALL_SPOT = [8.8, -11.3];       // в комнате охраны спиной к двери
  const HCAR = [-10, 42], MCAR = [10, 40];

  // ═══════════════════════════ ГЕРОЙ ═══════════════════════════
  // обочина: сломанная машина, телефон
  seg(hero, 29.2, 48, t => {
    const R = road.X;
    if (t < 31) { place(hero, R + 1.2, 0, 81.4, 0.5); hero.animate('facepalm', t); hero.setFace('sad'); }
    else { place(hero, R + 2.4, 0, 81.8, 0.35); hero.animate('phone', t); hero.hold(c.heroPhone, 'R'); blink(hero, t, t < 34.4 ? 'sad' : t < 45 ? 'neutral' : 'surprised'); }
  });
  // мечта: «сидеть в кресле и смотреть видео»
  seg(hero, 48, 53.1, t => { sitDesk(hero, t, { anim: 'phone' }); hero.hold(c.heroPhone, 'R'); hero.setFace(t < 49.4 ? 'cool' : 'happy'); });
  // под дождём от машины ко входу
  seg(hero, 59.5, 69.5, t => {
    path(hero, t, [[59.5, HCAR[0] + 2.6, HCAR[1] - 1], [64.3, HCAR[0] + 2.6, HCAR[1] - 1, Math.PI], [67.8, DOOR_OUT[0] + 0.5, DOOR_OUT[1]], [69.5, 0.3, 10.5]],
      { anim: 'run', speed: 1.1, ry: Math.PI });
    hero.setFace(t < 64.3 ? 'tired' : 'scared');
    if (t < 64.3) hero.look(0, -0.35);
  });
  // лобби: осматривается, менеджер
  seg(hero, 69.5, 114.2, t => {
    path(hero, t, [[69.5, 0.3, 10.5], [72.8, 0.3, 6.2, Math.PI], [78.1, 0.3, 6.2, Math.PI], [80.3, 0.6, 3.2, Math.PI], [110, 0.6, 3.2, Math.PI], [112, 0.6, 3.2, 0.3]],
      { idle: t < 78.1 ? 'lookAround' : 'idle', speed: 0.8, ry: Math.PI });
    if (inR(t, 91.8, 108.3)) hero.group.rotation.y = angTo(0.6, 3.2, manager.group.position.x, manager.group.position.z);
    if (inR(t, 102.5, 104.6)) hero.animate('reach', t);
    hero.setFace(t < 78.1 ? (RIG.blinkAt(t) ? 'blink' : 'surprised') : t < 102.5 ? (RIG.blinkAt(t, 3.7, 1) ? 'blink' : 'neutral') : t < 108.3 ? 'surprised' : 'sad');
    if (inR(t, 110, 114.2)) hero.look(-0.4, -0.15);
  });
  // за стойку, открывает папку, читает
  seg(hero, 114.2, 124.5, t => {
    if (t < 118.4) path(hero, t, [[114.2, 0.6, 3.2], [115.4, 8.6, 1.6], [116.9, 8.6, -4.6], [118.4, 0.6, -4.7, 0]], { speed: 1.3 });
    else { place(hero, 0.6, 0, -4.7, 0); hero.animate(t < 119.6 ? 'reach' : 'idle', t); hero.look(0, 0.55); }
    blink(hero, t, 'neutral');
  });
  seg(hero, 124.5, 158, t => { sitDesk(hero, t, { lookX: 0.5 }); blink(hero, t, t < 148.3 ? 'neutral' : 'scared'); });
  // смеётся; папку в сторону; подкаст; блаженство
  seg(hero, 158, 189.8, t => {
    if (t < 165.1) { sitDesk(hero, t, { anim: 'cheer' }); hero.setFace('happy'); hero.root.rotation.x = -0.12 + Math.sin(t * 11) * 0.04; }
    else if (t < 172.2) { sitDesk(hero, t); blink(hero, t, 'smirk'); hero.look(0.55, -0.3); }
    else if (t < 177.7) { sitDesk(hero, t, { anim: t < 174.3 ? 'throw' : 'phone' }); if (t >= 174.3) hero.hold(c.heroPhone, 'R'); blink(hero, t, 'cool'); }
    else { place(hero, SEAT[0], 0.75, SEAT[1], 0); applyPose(hero, poseOf('relax', t)); RIG.breathe(hero, t, 0.6); hero.setFace(RIG.blinkAt(t) ? 'blink' : 'cool'); }
  });
  // 208: звонок, трубка, шаги
  seg(hero, 189.8, 277.6, t => {
    const jolt = t < 192.5 ? Math.max(0, Math.sin(clamp((t - 189.95) / 0.5) * Math.PI)) * 0.9 : 0;
    if (t < 222.6) {
      sitDesk(hero, t, { anim: t < 196.8 ? 'phone' : 'sit', jolt, lookY: t > 194.6 ? -0.55 : 0, lookX: t > 194.6 ? 0.35 : 0 });
      if (t < 196.8) hero.hold(c.heroPhone, 'R');
      hero.setFace(t < 192.5 ? 'surprised' : t < 204.9 ? 'scared' : RIG.blinkAt(t, 2.1) ? 'blink' : 'terrified');
      if (t > 204.9) tremble(hero, t, 0.6);
    } else if (t < 255.1) {
      sitDesk(hero, t, { anim: 'phone' }); hero.hold(c.receiverHand, 'R');
      hero.setFace(t < 243 ? 'terrified' : t < 248.6 ? 'surprised' : t < 250.8 ? 'closed' : 'scared'); tremble(hero, t, 0.8);
      if (t > 238) hero.look(0, 0.15);
    } else {
      const up = inR(t, 263.4, 273.5) ? pr(t, 263.4, 264.6) * (1 - pr(t, 272.3, 273.5)) : 0;
      sitDesk(hero, t, { anim: t < 256 ? 'throw' : 'sit', lookX: -0.75 * up });
      hero.setFace(t < 258.5 ? 'scared' : up > 0.3 ? 'terrified' : RIG.blinkAt(t, 2.4) ? 'blink' : 'scared'); tremble(hero, t, 0.5);
    }
  });
  // 2:00 — лифт
  seg(hero, 277.6, 397.7, t => {
    if (t < 316.1) {
      const toClock = inR(t, 285.8, 293.6), toElev = inR(t, 298, 316.1);
      sitDesk(hero, t, { anim: t < 279.7 ? 'reach' : 'sit', lookY: toClock ? 0.35 : toElev ? 0.9 * pr(t, 298, 299.5) : 0, lookX: toClock ? 0.35 : 0 });
      hero.setFace(t < 293.5 ? (RIG.blinkAt(t, 2.6) ? 'blink' : 'scared') : 'terrified'); tremble(hero, t, 0.5);
    } else if (t < 372.2) {
      // глаза в папку; на «heart broke» голова начинает подниматься, на «reflection» — снова вниз
      const up = inR(t, 349.8, 354) ? pr(t, 349.8, 353.6) : 0;
      sitDesk(hero, t, { lookX: 0.6 - 0.75 * up });
      hero.setFace(t < 346.4 ? (RIG.blinkAt(t, 2.2) ? 'blink' : 'terrified') : t < 354 ? 'sad' : 'terrified'); tremble(hero, t, 0.7);
    } else if (t < 394.2) { gripPose(hero, t, 1); place(hero, SEAT[0], 0.75, SEAT[1] + 0.15, 0); hero.setFace('closed'); tremble(hero, t, inR(t, 380.5, 387) ? 1.6 : 0.9); }
    else { sitDesk(hero, t, { lookX: 0.3 }); hero.setFace(t < 395.6 ? 'closed' : 'tired'); tremble(hero, t, 0.4); }
  });
  // 3:30 — уходит, двери, человек в сером, ключ 404
  seg(hero, 397.7, 500.3, t => {
    if (t < 400) { sitDesk(hero, t); hero.setFace('tired'); }
    else if (t < 410.7) {
      path(hero, t, [[400, 0, -5.0, 0], [402.4, 0, -4.8, 0], [403.2, 8.6, -4.6], [404.6, 8.6, 1.8], [406.2, 3.0, 6.5, Math.PI], [410.7, 3.0, 6.5, Math.PI]], { speed: 1.2, ry: Math.PI });
      if (inR(t, 400.5, 402.4)) hero.animate('reach', t);
      hero.group.rotation.y = t > 406.2 ? Math.PI : hero.group.rotation.y;
      hero.setFace(t < 405.3 ? 'tired' : 'surprised');
    } else if (t < 433) {
      path(hero, t, [[410.7, 3.0, 6.5, Math.PI - 0.2], [427.3, 3.0, 6.5, Math.PI], [428.6, 8.6, 1.8], [430.4, 8.6, -4.6], [432.4, 0.4, -4.6, 0]], { speed: 1.2, ry: angTo(3, 6.5, 0, 10) });
      if (t < 427.3) hero.group.rotation.y = angTo(3, 6.5, suit.group.position.x, suit.group.position.z);
      hero.setFace(t < 424.6 ? 'scared' : 'tired');
    } else if (t < 449.3) { place(hero, 0.4, 0, -4.6, 0); hero.animate('idle', t); hero.setFace(RIG.blinkAt(t, 5) ? 'blink' : 'tired'); hero.look(0, 0.1); }
    else if (t < 458.1) {
      // монитор → назад к стойке с ключами
      if (t < 452.3) { place(hero, 0.4, 0, -4.6, -0.35); hero.animate('reach', t); hero.setFace('neutral'); }
      else { path(hero, t, [[452.3, 0.4, -4.6, 0], [453.6, RACK[0], RACK[1], Math.PI], [456.4, RACK[0], RACK[1], Math.PI], [457.8, 0.4, -4.6, 0]], { ry: Math.PI, idle: 'reach', speed: 1.3 });
        if (t > 455.6) hero.hold(c.key404, 'R'); hero.setFace('tired'); }
    } else if (t < 461) { place(hero, 0.4, 0, -4.6, 0); hero.animate(t < 459.6 ? 'give' : 'idle', t); if (t < 459.2) hero.hold(c.key404, 'R'); hero.setFace('tired'); }
    else {
      place(hero, 0.4, 0, -4.6, 0); hero.animate('idle', t);
      const lookDown = inR(t, 477.4, 483.8);
      if (lookDown) hero.look(0, 0.35);
      hero.setFace(t < 471.1 ? 'tired' : t < 483.8 ? 'scared' : 'terrified');
      if (t > 483.8) { tremble(hero, t, 1); if (t > 488.9) hero.group.position.z -= 0.6 * pr(t, 488.9, 490.5); }
    }
  });
  // красный свет: бросок папки, бегство в комнату охраны
  seg(hero, 500.3, 576.6, t => {
    if (t < 514.8) { place(hero, 0.8, 0, -5.6, 0); hero.animate('idle', t); hero.setFace('terrified'); tremble(hero, t, 1.4); hero.root.rotation.x = -0.1; }
    else if (t < 517.8) { place(hero, 0.8, 0, -5.8, -0.6); hero.animate('throw', t); if (t < 515.5) hero.hold(c.binderHand, 'R'); hero.setFace('angry'); }
    else if (t < 519.6) path(hero, t, [[517.8, 0.8, -5.8], [518.9, OFF_DOOR[0], -8.8], [519.6, OFF_DOOR[0], -12.4]], { anim: 'run', speed: 1.4 });
    else if (t < 528.1) {
      // держит дверь, засов; удар отбрасывает
      const k = pr(t, 524.6, 525.4);
      place(hero, lerp(OFF_DOOR[0] + 0.6, OFF_DOOR[0] + 1.2, k), 0, lerp(-11.4, -13.2, k), 0); hero.animate(t < 524.6 ? 'reach' : 'fall', t - (t < 524.6 ? 0 : 524.6));
      hero.setFace(t < 524.6 ? 'angry' : 'terrified');
    } else {
      const sitIn = pr(t, 528.1, 529.4);
      place(hero, lerp(OFF_DOOR[0] + 1.2, WALL_SPOT[0], sitIn), 0, lerp(-13.2, WALL_SPOT[1], sitIn), Math.PI);
      if (t > 571.7) { const P = poseOf('crouch', t, { tremble: 0.3 }); applyPose(hero, P); }
      else { applyPose(hero, poseOf('crouch', t, { tremble: t > 556 ? 0.5 : 1.1 })); }
      hero.look(0, -0.8);
      hero.setFace(t < 556 ? (RIG.blinkAt(t, 2.2) ? 'blink' : 'terrified') : t < 562.5 ? (Math.sin(t * 2) > 0.6 ? 'closed' : 'tired') : 'tired');
    }
  });
  seg(hero, 571.7, 611, t => {
    if (t < 576.6) { path(hero, t, [[571.7, WALL_SPOT[0], WALL_SPOT[1]], [573.4, OFF_DOOR[0] + 0.8, -11.2, 0], [576.6, OFF_DOOR[0] + 0.8, -11.2, 0]], { idle: 'reach', speed: 0.6 }); hero.setFace('tired'); }
    else if (t < 587.1) { path(hero, t, [[576.6, OFF_DOOR[0], -11], [578.4, OFF_DOOR[0], -7.6], [580, 8.6, -4.6], [582, 8.6, 1.6], [583.6, 3.2, 3.6, Math.PI * 0.75]], { idle: 'lookAround', speed: 0.7 }); hero.setFace(RIG.blinkAt(t) ? 'blink' : 'surprised'); }
    else if (t < 608) {
      place(hero, 3.2, 0, 3.6, angTo(3.2, 3.6, manager.group.position.x, manager.group.position.z));
      hero.animate(inR(t, 606.8, 607.8) ? 'reach' : 'idle', t);
      if (t > 607.2) hero.hold(c.envelope, 'R');
      hero.setFace(t < 599 ? 'tired' : 'stare');
    } else { path(hero, t, [[608, 3.2, 3.6], [609.3, 1, 15.5], [611, HCAR[0] + 2.4, HCAR[1] - 1]], { anim: 'run', speed: 1.4 }); hero.hold(c.envelope, 'R'); hero.setFace('scared'); }
  });

  // ═══════════════════════════ МЕНЕДЖЕР ═══════════════════════════
  seg(manager, 78.1, 106, t => {
    if (t < 91.8) {
      place(manager, 3.4, 0, -0.4, angTo(3.4, -0.4, 0.6, 3.2));
      if (inR(t, 86.4, 88.4)) { manager.animate('throw', t - 86.4); manager.group.rotation.y = -Math.PI / 2 - 0.3; }
      else manager.animate('idle', t);
      if (t < 86.6) { manager.hold(c.binderHand, 'L'); }
      manager.setFace(RIG.blinkAt(t, 2.2) ? 'blink' : 'tired');
      if (inR(t, 86.4, 89)) manager.look(0, 0.2);
    } else if (t < 102.5) {
      path(manager, t, [[91.8, 3.4, -0.4], [102.5, 2.6, 9.6]], { back: true, speed: 0.5 });
      manager.setFace(RIG.blinkAt(t, 2.2) ? 'blink' : 'tired');
    } else {
      path(manager, t, [[102.5, 2.6, 9.6], [103.2, 2.6, 9.6, 0], [104.4, 1.2, 15.5], [105.7, MCAR[0] - 2.5, MCAR[1] - 2]], { anim: 'run', speed: 1.5 });
      manager.setFace('scared');
    }
  });
  seg(manager, 587.1, 610, t => {
    if (t < 591.7) path(manager, t, [[587.1, 0, 15.5], [588.2, 0, 11.4], [591.4, 1.0, 1.0], [591.7, 1.0, 1.0, angTo(1, 1, 3.2, 3.6)]], { speed: 0.7 });
    else { place(manager, 1.0, 0, 1.0, angTo(1, 1, 3.2, 3.6)); manager.animate(inR(t, 594.5, 599.5) ? 'give' : 'idle', t); }
    manager.hold(c.coffee, 'L');
    if (t < 607.2) manager.hold(c.envelope, 'R');
    manager.setFace(t < 599 ? 'neutral' : t < 605.4 ? 'smile' : 'neutral');
  });
  seg(manager, 630, 645, t => { path(manager, t, [[630, MCAR[0] - 2.5, MCAR[1] - 3], [642.5, 0.4, 15.2], [645, 0.4, 12]], { speed: 0.6 }); manager.hold(c.coffee, 'L'); manager.setFace('smile'); });

  // ═══════════════════════════ ЧЕЛОВЕК В СЕРОМ ═══════════════════════════
  seg(suit, 405.3, 500.3, t => {
    if (t < 413.5) { path(suit, t, [[405.3, 0, 24], [408.2, 0, 24], [410.7, 0, 16.5], [413.5, 0, 10.2, Math.PI]], { speed: 0.6 }); suit.setFace('tired'); tremble(suit, t, 1.2); }
    else if (t < 427.3) { place(suit, 0, 0, 10.2, Math.PI - 0.15); suit.animate('idle', t); suit.setFace(RIG.blinkAt(t, 3.1) ? 'blink' : 'tired'); tremble(suit, t, 1.3); }
    else if (t < 465.7) {
      path(suit, t, [[427.3, 0, 10.2], [429.6, GUEST[0], GUEST[1], Math.PI]], { speed: 0.6, ry: Math.PI });
      if (inR(t, 429.6, 432)) suit.animate('give', t);
      if (inR(t, 428.9, 431.5)) suit.hold(c.bill100, 'R');
      if (t > 463.8) { suit.animate('reach', t); suit.hold(c.key404, 'R'); }
      suit.setFace(RIG.blinkAt(t, 3.1) ? 'blink' : 'tired'); tremble(suit, t, 1.1);
    } else if (t < 488.9) {
      place(suit, GUEST[0], 0, GUEST[1], Math.PI);
      const P = poseOf('idle', t); P.shR = [-1.0 - 0.25 * pr(t, 475.5, 477.2), 0, 0.15]; applyPose(suit, P); suit.hold(c.key404, 'R');
      if (t > 468.8) suit.look(0, 0.45 * pr(t, 468.8, 470) * (1 - pr(t, 476, 477.4)));
      suit.setFace(t < 471.1 ? 'neutral' : 'grin');
    } else {
      place(suit, GUEST[0], 0, GUEST[1] - 0.6 * pr(t, 488.9, 490.3), Math.PI); suit.animate('lean', t); suit.hold(c.key404, 'R');
      suit.setFace(t < 490.5 ? 'grin' : 'blackeyes');
    }
  });
  seg(suit, 500.3, 562.5, t => {
    if (t < 510.8) { place(suit, GUEST[0], 0, GUEST[1] - 0.6, Math.PI); suit.animate('lean', t); suit.setFace('blackeyes'); }
    else if (t < 514.8) {
      // прыжок через стойку
      const k = pr(t, 510.8, 512.6, ease.inOut);
      const y = Math.sin(k * Math.PI) * 4.4;
      place(suit, lerp(GUEST[0], -1.4, k), y, lerp(GUEST[1] - 0.6, -4.4, k), Math.PI); suit.animate(k < 1 ? 'air' : 'idle', t); suit.setFace('blackeyes');
    } else if (t < 517.8) { place(suit, -1.4, 0, -4.4, Math.PI * 0.75); suit.animate('fall', t - 514.95); suit.setFace('angry'); }
    else if (t < 519.6) { path(suit, t, [[517.8, -1.4, -4.4], [519.6, OFF_DOOR[0] - 0.2, -8.6]], { anim: 'run', speed: 1.3 }); suit.setFace('blackeyes'); }
    else {
      place(suit, OFF_DOOR[0] - 0.2, 0, -8.75, Math.PI);
      const P = poseOf('idle', t); P.shL = [-1.2, 0, -0.2]; applyPose(suit, P); suit.look(0, -0.6);
      if (inR(t, 524.4, 525)) suit.root.position.z -= 0.4;
      suit.setFace(inR(t, 544.2, 562.5) || t < 532 ? 'grin' : 'blackeyes');
      if (t > 544.2) suit.setFace('blackeyes');
    }
  });
  // окно 4-го этажа
  seg(suit, 625.9, 652, t => {
    const W = out.lastWin;
    place(suit, W.x, W.y - 4.4, 13.2, 0);
    const P = poseOf('idle', t);
    if (t > 635.2) { P.shR = [-0.4 * pr(t, 635.2, 637.5) - 0.6, 0, 0.2]; }
    P.shL = [-2.6, 0, -0.35];
    applyPose(suit, P); suit.look(0, t > 636 ? 0.5 * pr(t, 636, 638) : 0);
    suit.setFace(t < 636 ? 'grin' : 'blackeyes');
  });

  // ═══════════════════════════ КАМЕРА ═══════════════════════════
  const P3 = (pos, look, fov = 40) => ({ pos, look, fov });
  const sh = (t0, t1, a, b = a, o = {}) => shot(t0, t1, a, b, o);
  const Lb = { set: 'lobby' }, Ex = { set: 'out' }, Of = { set: 'office' }, Hl = { set: 'hall' }, Rd = { set: 'road' };
  const E = (o, more) => ({ ...o, ...more });
  const HEAD = (x, z, h = 5.5) => [x, h, z];
  // ─ Хук (0–13.3): отель под дождём, «проваливай»
  sh(0, 3.9, P3([-34, 3.5, 96], [4, 16, 14], 38), P3([-22, 9, 74], [3, 17, 14], 40), E(Ex, { ease: ease.linear, dof: 0.2 }));
  sh(3.9, 7.2, P3([14, 15.5, 84], [14, 15.4, 66], 34), P3([10, 15, 74], [14, 15.2, 66], 30), E(Ex, { dof: 0.3 }));
  sh(7.2, 8.1, P3([0, 6.4, 34], [0, 6, 14], 32), P3([0, 6.4, 30], [0, 6, 14], 26), E(Ex, { dof: 0.2 }));
  sh(8.1, 13.3, P3([0, 7, 26], [0, 7, 14], 40), P3([0, 6, 21], [0, 6, 10], 44), E(Ex, { ease: ease.linear, dof: 0.9 }));
  // ─ флешфорвард (через remap: 13.3–27.2 → офис в 3:30): планы в «мировом» времени 530–557 ниже
  // ─ 27.2 «шестью часами раньше» → обочина
  sh(27.2, 29.2, P3([-300 - 20, 22, 120], [-300, 2, 78], 40), P3([-300 - 12, 14, 106], [-300, 2, 78], 40), E(Rd, { dof: 0.2 }));
  sh(29.2, 31, P3([-300 + 8, 3.2, 92], [-300 + 0.5, 2.6, 78], 42), P3([-300 + 6, 3.4, 89], [-300 + 0.5, 2.6, 78], 40), E(Rd, { focus: hero }));
  sh(31, 34.4, P3([-300 + 4.5, 5.8, 86.8], [-300 + 2.4, 4.6, 81.8], 34), P3([-300 + 4, 5.6, 85.6], [-300 + 2.4, 4.5, 81.8], 32), E(Rd, { focus: hero }));
  sh(34.4, 48, P3([-300 + 0.3, 6.4, 85.5], [-300 + 4, 2, 75], 42), P3([-300 + 1.4, 6.0, 84], [-300 + 4, 2, 75], 40), E(Rd, { ease: ease.linear, dof: 0.9 }));
  // мечта
  sh(48, 50.6, P3([3.5, 6.2, 2.5], [0, 4.8, -5], 36), P3([2.6, 5.9, 0.2], [0, 4.8, -5], 34), E(Lb, { focus: hero }));
  sh(50.6, 53.1, P3([-2.6, 5.6, 0], [0, 4.6, -5], 30), P3([-1.8, 5.4, -1.2], [0, 4.6, -5], 28), E(Lb, { focus: hero }));
  // ─ приезд
  sh(53.1, 56.3, P3([-70, 4, 92], [-40, 2, 80], 40), P3([-30, 5, 96], [-12, 2, 62], 42), E(Ex, { ease: ease.linear }));
  sh(56.3, 59.1, P3([-30, 4, 72], [0, 18, 14], 46), P3([-20, 6, 62], [0, 20, 14], 46), E(Ex, { dof: 0.15 }));
  sh(59.1, 64.3, P3([20, 11, 76], [14, 15, 66], 34), P3([18, 13.5, 73.5], [14, 15, 66], 30), E(Ex, { dof: 0.25 }));
  sh(64.3, 67.2, P3([-3, 3.2, 46], [-8, 3.5, 38], 44), P3([-2, 3.6, 34], [-2, 4.2, 24], 46), E(Ex, { focus: hero }));
  sh(67.2, 69.5, P3([0, 5.5, 30], [0, 5, 15], 40), P3([0, 6, 22], [0, 5, 12], 44), E(Ex, { focus: hero }));
  // ─ лобби
  sh(69.5, 72.2, P3([-5, 7.4, 12.8], [0, 5, 0], 50), P3([-4.4, 7.2, 12.2], [0, 6, 0], 52), E(Lb, { focus: [0, 5, 2], dof: 0.3 }));
  sh(72.2, 75.1, P3([4, 3, 8], [0, 11, 3], 46), P3([3, 4.5, 7.5], [0, 11.5, 3], 44), E(Lb, { focus: [0, 11.5, 3], dof: 0.25 }));
  sh(75.1, 78.1, P3([-4, 5, 7], [-17.6, 5, -1], 40), P3([-7, 5, 6], [-17.6, 5.4, -1], 36), E(Lb, { focus: [-17.6, 5, -1], dof: 0.3 }));
  sh(78.1, 81.3, P3([-2.5, 6.2, 9.5], [2.5, 4.4, -1], 40), P3([-1.8, 6, 8.2], [2.8, 4.6, -0.5], 38), E(Lb, { focus: manager }));
  sh(81.3, 84.8, P3([1.4, 5.8, 3.4], HEAD(3.4, -0.4, 5.7), 32), P3([1.8, 5.8, 2.6], HEAD(3.4, -0.4, 5.7), 30), E(Lb, { focus: manager }));
  sh(84.8, 86.4, P3([3.0, 5.6, -0.6], HEAD(0.6, 3.2), 32), P3([3.0, 5.6, -0.2], HEAD(0.6, 3.2), 30), E(Lb, { focus: hero }));
  sh(86.4, 90, P3([6.5, 7.2, 1.6], [2, 3.5, -3], 34), P3([5.6, 6.5, 0.4], [1.5, 3.5, -3], 32), E(Lb, { focus: [1, 3.6, -3] }));
  sh(90, 93.6, P3([1.6, 5.8, 3.6], HEAD(3.3, 0.5, 5.7), 32), P3([1.2, 6, 5.2], HEAD(3.2, 2.5, 5.7), 32), E(Lb, { focus: manager }));
  sh(93.6, 97.9, P3([-5, 5, 2], HEAD(3, 4.5, 5.5), 36), P3([-5, 5.2, 4], HEAD(2.8, 7, 5.5), 36), E(Lb, { focus: manager }));
  sh(97.9, 102.5, P3([7, 6.2, 2], HEAD(2.7, 8, 5.6), 36), P3([6.6, 6.2, 2.6], HEAD(2.6, 9.5, 5.6), 34), E(Lb, { focus: manager, sway: 1.1 }));
  sh(102.5, 104.1, P3([0.2, 5.8, 0.4], HEAD(0.6, 3.2), 34), P3([0.2, 5.8, 1.0], HEAD(0.6, 3.2), 30), E(Lb, { focus: hero }));
  sh(104.1, 105.7, P3([-4, 6, 4], [1, 5, 16], 44), P3([-3, 6, 5], [4, 4, 22], 44), E(Lb, { dof: 0.3 }));
  sh(105.7, 108.3, P3([-6, 4, 26], [10, 2, 40], 40), P3([-4, 4, 28], [20, 2, 62], 40), E(Ex, { ease: ease.linear }));
  sh(108.3, 114.2, P3([-9, 4.5, 12.6], [0, 5, 0], 46), P3([-12.5, 5.5, 12.2], [0, 5, 2], 46), E(Lb, { focus: hero, ease: ease.linear }));
  sh(114.2, 118.4, P3([14, 7, 9], [3, 4, -2], 44), P3([12, 7.2, 4], [1, 4, -4], 44), E(Lb, { focus: hero }));
  sh(118.4, 121, P3([0.4, 7.2, -6.2], [0.6, 3.5, -2.9], 34), P3([0.5, 6.4, -5.2], [0.6, 3.5, -2.9], 30), E(Lb, { focus: [0.6, 3.6, -2.9] }));
  // правила (оверлей папки), иллюстрации между ними
  sh(121, 128.8, P3([0.2, 6.2, -1.2], HEAD(0, -5), 38), P3([0.4, 6.0, -1.8], HEAD(0, -5), 36), E(Lb, { focus: hero, dof: 0.8 }));
  sh(128.8, 135.7, P3([-3.4, 4.9, -5.6], [-4.6, 3.8, -3.5], 30), P3([-3.0, 4.6, -5.0], [-4.6, 3.8, -3.5], 24), E(Lb, { focus: [-4.6, 3.8, -3.5] }));
  sh(135.7, 140.5, P3([0.2, 6.2, -1.6], HEAD(0, -5), 36), P3([0.2, 6.0, -1.9], HEAD(0, -5), 34), E(Lb, { focus: hero, dof: 0.8 }));
  sh(140.5, 144.7, P3([-10, 7, -1], [-17.6, 9.5, -1], 32), P3([-11, 6, -1], [-17.6, 9.8, -1], 26), E(Lb, { focus: [-17.6, 10, -1] }));
  sh(144.7, 148.3, P3([-8, 4.2, 5], [-17.6, 4.2, -1], 34), P3([-10, 4.2, 3], [-17.6, 4.2, -1], 30), E(Lb, { focus: [-17.6, 4, -1], exp: 1.5 }));
  sh(148.3, 151.3, P3([0.2, 6.2, -1.6], HEAD(0, -5), 36), P3([0.2, 6.0, -1.9], HEAD(0, -5), 34), E(Lb, { focus: hero, dof: 0.8 }));
  sh(151.3, 154.8, P3([-3.4, 6.4, -6.2], [-5, 6, -9.9], 36), P3([-4.2, 6.6, -7.4], [-5, 6.3, -9.9], 26), E(Lb, { focus: [-5, 6, -9.9], exp: 1.6 }));
  sh(154.8, 158, P3([10, 4, 6], [14, 12, -4], 44), P3([12, 4, 3], [15.8, 13, -5], 40), E(Lb, { focus: [15.8, 12, -4.5], dof: 0.3, exp: 1.5 }));
  // смех, «камеры», подкаст, блаженство
  sh(158, 160.9, P3([0.3, 5.4, -1.3], HEAD(0, -5), 34), P3([0.3, 5.2, -2.0], HEAD(0, -5), 30), E(Lb, { focus: hero }));
  sh(160.9, 165.1, P3([-4, 6.2, 1.6], HEAD(0, -5), 34), P3([-3, 6.0, 0.6], HEAD(0, -5), 32), E(Lb, { focus: hero }));
  sh(165.1, 168.9, P3([16.6, 11.0, 12.6], [0, 3.5, -4], 52), P3([16.6, 11.0, 12.6], [0.5, 3.5, -4.5], 50), E(Lb, { cctv: true, dof: 0 }));
  sh(168.9, 172.2, P3([2.4, 6, -1.4], HEAD(0, -5), 34), P3([1.6, 5.8, -1.8], HEAD(0, -5), 32), E(Lb, { focus: hero }));
  sh(172.2, 177.7, P3([5.5, 6.6, -0.2], [0, 4, -4], 38), P3([4.5, 6.2, -1.2], [0, 4, -4], 36), E(Lb, { focus: hero }));
  sh(177.7, 182, P3([10, 9, 10], [0, 4, -4], 42), P3([4, 9.5, 11], [0, 4, -4], 42), E(Lb, { ease: ease.linear, focus: hero, dof: 0.3 }));
  sh(182, 184, P3([4.2, 5.3, -1.8], [5, 4.6, -3.4], 30), P3([3.6, 5.1, -1.6], [5, 4.6, -3.4], 28), E(Lb, { focus: [5, 4.6, -3.4] }));
  sh(184, 187.3, P3([-6, 7.5, 6], [0, 4, -4], 40), P3([-3, 7, 8], [0, 4, -4], 40), E(Lb, { focus: hero, ease: ease.linear }));
  sh(187.3, 189.8, P3([2.2, 4.7, -5.2], [2.2, 3.9, -3.3], 26), P3([2.2, 4.55, -4.7], [2.2, 3.9, -3.3], 22), E(Lb, { focus: [2.2, 3.9, -3.3] }));
  // 208
  sh(189.8, 192.5, P3([-3.8, 4.5, -5.2], [-4.6, 3.9, -3.5], 26), P3([-3.6, 4.4, -4.9], [-4.6, 3.9, -3.5], 22), E(Lb, { focus: [-4.6, 3.9, -3.5] }));
  sh(192.5, 194.6, P3([2.2, 6, -0.6], HEAD(0, -5), 38), P3([1.6, 6, -1.2], HEAD(0, -5), 34), E(Lb, { focus: hero }));
  sh(194.6, 198.8, P3([1.6, 6.4, -7.6], [-4.6, 3.8, -3.5], 40), P3([0.8, 6.2, -7.4], [-4.6, 3.8, -3.5], 36), E(Lb, { focus: [-4.6, 3.8, -3.5], dof: 0.7 }));
  sh(198.8, 203, P3([-3.6, 5.8, -6.25], [-4.42, 4.12, -3.98], 26), P3([-3.84, 5.44, -5.9], [-4.42, 4.12, -3.98], 20), E(Lb, { focus: [-4.42, 4.12, -3.98] }));
  sh(203, 204.9, P3([-3.84, 5.44, -5.9], [-4.42, 4.12, -3.98], 13), P3([-3.86, 5.41, -5.85], [-4.42, 4.12, -3.98], 11), E(Lb, { focus: [-4.42, 4.12, -3.98] }));
  sh(204.9, 206.8, P3([0.3, 5.5, -1.6], HEAD(0, -5), 30), P3([0.3, 5.5, -2.3], HEAD(0, -5), 26), E(Lb, { focus: hero }));
  sh(206.8, 208.7, P3([200, 6, 19], [200, 4.5, -10], 44), P3([200, 5.6, 15], [200, 4.5, -12], 44), E(Hl, { dof: 0.2 }));
  sh(208.7, 211.9, P3([198.5, 2.2, -4], [196.6, 1, -13], 40), P3([198.5, 2.0, -7], [196.6, 1, -13], 36), E(Hl, { focus: [196.7, 1, -13] }));
  sh(211.9, 214, P3([-3.8, 4.6, -5.2], [-4.6, 3.9, -3.5], 28), P3([-3.7, 4.5, -5.0], [-4.6, 3.9, -3.5], 26), E(Lb, { focus: [-4.6, 3.9, -3.5] }));
  sh(214, 215.4, P3([-2.2, 5.5, -1.8], HEAD(0, -5), 32), P3([-2.0, 5.5, -2.2], HEAD(0, -5), 30), E(Lb, { focus: hero }));
  sh(215.4, 222.6, P3([1.8, 6.6, -1.2], HEAD(0, -5), 36), P3([1.4, 6.4, -1.8], HEAD(0, -5), 34), E(Lb, { focus: hero, dof: 0.9 }));
  sh(222.6, 225.9, P3([-2.4, 5.4, -3.2], [-1.2, 4.6, -5], 34), P3([-2, 5.4, -3.6], [-0.8, 5.2, -5], 30), E(Lb, { focus: hero }));
  sh(225.9, 238, P3([2.6, 5.6, -2.6], HEAD(0.2, -5, 5.4), 30), P3([1.6, 5.5, -3.6], HEAD(0.3, -5, 5.4), 22), E(Lb, { focus: hero, ease: ease.linear }));
  sh(238, 243, P3([198.2, 4, -6], [196.6, 3.5, -13], 30), P3([198, 3.6, -9], [196.6, 3.2, -13], 24), E(Hl, { focus: [196.7, 3.5, -13] }));
  sh(243, 250.8, P3([0.3, 5.5, -1.7], HEAD(0, -5, 5.4), 28), P3([0.3, 5.5, -2.6], HEAD(0, -5, 5.4), 24), E(Lb, { focus: hero, ease: ease.linear }));
  sh(250.8, 255.1, P3([-2.5, 5.2, -2], HEAD(0, -5, 5.3), 30), P3([-2, 5.2, -2.4], HEAD(0, -5, 5.3), 28), E(Lb, { focus: hero }));
  sh(255.1, 258.5, P3([-3.4, 4.8, -1.3], [-4.4, 3.7, -3.4], 30), P3([-3.6, 4.9, -1.6], [-4.4, 3.7, -3.4], 34), E(Lb, { focus: [-4.6, 3.8, -3.5] }));
  sh(258.5, 263.4, P3([12, 10, 12], [0, 3, -4], 42), P3([11, 9.5, 11], [0, 3, -4], 40), E(Lb, { focus: hero, sway: 0.3, dof: 0.3 }));
  sh(263.4, 265.9, P3([0.8, 4.8, -3.6], [0.5, 13, 0], 50), P3([0.6, 4.6, -3.9], [0.5, 13, 1.5], 46), E(Lb, { dof: 0.2 }));
  sh(265.9, 269.6, P3([200, 1.4, -26], [200, 1.4, 20], 56), P3([200, 1.8, 8], [200, 1.6, 30], 60), E(Hl, { ease: ease.linear, sway: 2.2, dof: 0.2 }));
  sh(269.6, 271.3, P3([10, 6, 8], [15.8, 12.8, -5], 36), P3([10.5, 6.2, 7.5], [15.8, 12.6, -4.5], 32), E(Lb, { focus: [15.8, 12.5, -4.5], dof: 0.3 }));
  sh(271.3, 274.6, P3([12.5, 4, 9.5], [15.8, 12.5, -4.5], 36), P3([12.3, 4.2, 9.0], [15.8, 12.5, -4.5], 33), E(Lb, { focus: [15.8, 12.5, -4.5], sway: 0.3, dof: 0.3 }));
  sh(274.6, 277.6, P3([0.4, 5.4, -1.8], HEAD(0, -5), 32), P3([0.4, 5.4, -2.2], HEAD(0, -5), 30), E(Lb, { focus: hero }));
  // 2:00 — лифт
  sh(277.6, 281.8, P3([3.4, 6.4, -1.4], [0, 4, -4], 36), P3([2.6, 6.2, -2.0], [0, 4, -4], 34), E(Lb, { focus: hero }));
  sh(281.8, 285.8, P3([-15, 9, 12], [0, 4, -4], 44), P3([-13, 8, 11], [0, 4, -4], 40), E(Lb, { focus: hero, dof: 0.3, ease: ease.linear }));
  sh(285.8, 293.5, P3([2.2, 4.7, -5.2], [2.2, 3.9, -3.3], 26), P3([2.2, 4.5, -4.6], [2.2, 3.9, -3.3], 20), E(Lb, { focus: [2.2, 3.9, -3.3], ease: ease.linear }));
  sh(293.5, 295.4, P3([2.2, 4.55, -4.7], [2.2, 3.9, -3.3], 18), P3([2.2, 4.55, -4.65], [2.2, 3.9, -3.3], 16), E(Lb, { focus: [2.2, 3.9, -3.3] }));
  sh(295.4, 298, P3([2, 1.5, 6], [0, 11.6, 3], 52), P3([1.5, 2, 5], [0, 11.6, 3], 48), E(Lb, { focus: [0, 11.6, 3], dof: 0.2 }));
  sh(298, 302.5, P3([2.4, 6.1, -7.4], [-17.6, 4.5, -1], 40), P3([1.6, 6.0, -7.2], [-17.6, 4.5, -1], 34), E(Lb, { focus: [-17.6, 4.5, -1], dof: 0.4 }));
  sh(302.5, 314.1, P3([-11.5, 8.6, -1.2], [-17.6, 10, -1], 28), P3([-13.4, 9.4, -1.1], [-17.6, 10, -1], 22), E(Lb, { focus: [-17.6, 10, -1], ease: ease.linear }));
  sh(314.1, 316.1, P3([-8, 5, 3.6], [-17.6, 5, -1], 36), P3([-8.6, 5, 3.4], [-17.6, 5, -1], 32), E(Lb, { focus: [-17.6, 5, -1] }));
  sh(316.1, 318.2, P3([0.3, 5.5, -1.7], HEAD(0, -5, 5.3), 30), P3([0.3, 5.4, -2.2], HEAD(0, -5, 5.3), 28), E(Lb, { focus: hero }));
  sh(318.2, 320.2, P3([0.4, 6.6, -4.2], [0.6, 3.5, -2.9], 32), P3([0.5, 6.0, -4.0], [0.6, 3.5, -2.9], 28), E(Lb, { focus: [0.6, 3.6, -2.9] }));
  // «не смотри»: лифт за героем — всегда в расфокусе
  sh(320.2, 329.7, P3([1.6, 6.0, -8.2], [-6, 4.8, -2.4], 42), P3([1.3, 5.9, -7.6], [-6, 4.8, -2.4], 38), E(Lb, { focus: hero, dof: 1.4, ease: ease.linear }));
  sh(329.7, 334.5, P3([-11.5, 0.7, 2.5], [-17, 0.6, -1], 40), P3([-12.5, 0.6, 1.6], [-17, 0.6, -1], 34), E(Lb, { focus: [-16, 0.6, -0.6], dof: 0.6 }));
  sh(334.5, 340.7, P3([0.2, 5.4, -1.5], HEAD(0, -5, 5.3), 28), P3([0.2, 5.4, -2.4], HEAD(0, -5, 5.3), 24), E(Lb, { focus: hero, ease: ease.linear }));
  sh(340.7, 346.4, P3([-1.6, 5.7, -8.6], [-12, 3.5, -1], 40), P3([-1.2, 5.6, -8.2], [-12, 3.5, -1], 36), E(Lb, { focus: hero, dof: 1.4 }));
  sh(346.4, 354, P3([-0.6, 5.4, -1.5], HEAD(0, -5, 5.3), 30), P3([-0.3, 5.6, -1.9], HEAD(0, -5, 5.5), 26), E(Lb, { focus: hero, ease: ease.linear }));
  sh(354, 363.7, P3([-3.0, 3.92, -3.1], [-6.2, 3.48, -2.6], 32), P3([-3.2, 3.85, -3.05], [-6.4, 3.48, -2.6], 26), E(Lb, { focus: [-4.6, 3.5, -2.8], dof: 0.4, refl: true, ease: ease.linear }));
  sh(363.7, 365.6, P3([-3.25, 3.85, -3.05], [-6.4, 3.48, -2.6], 22), P3([-3.25, 3.85, -3.05], [-6.4, 3.48, -2.6], 20), E(Lb, { focus: [-4.6, 3.5, -2.8], dof: 0.4, refl: true }));
  sh(365.6, 369.8, P3([-13.2, 0.4, 3.2], [-17.2, 1.2, -1], 38), P3([-13.2, 0.6, 3.2], [-17.6, 7.8, -1], 46), E(Lb, { focus: [-17.4, 2, -1], dof: 0.5 }));
  sh(369.8, 372.2, P3([-12, 0.3, 4.5], [-17.4, 7, -1], 60), P3([-12.6, 0.3, 4.2], [-17.4, 8, -1], 62), E(Lb, { dof: 0.3 }));
  sh(372.2, 374.5, P3([0.2, 5.2, -1.6], HEAD(0, -4.85, 5.2), 30), P3([0.2, 5.2, -2.0], HEAD(0, -4.85, 5.2), 26), E(Lb, { focus: hero }));
  sh(374.5, 378, P3([1.6, 4.4, -1.6], [0, 3.5, -2.2], 30), P3([1.2, 4.2, -1.8], [0, 3.5, -2.3], 26), E(Lb, { focus: [0, 3.6, -2.4] }));
  sh(378, 380.5, P3([2.4, 6.2, -8.6], [-8, 6, -1], 42), P3([2.2, 6.2, -8.2], [-8, 6, -1], 38), E(Lb, { focus: hero, dof: 1.2 }));
  sh(380.5, 384.9, P3([-6, 1.2, 4], [-9, 11, -2], 54), P3([-5.4, 1.4, 3.6], [-9, 11, -2.4], 50), E(Lb, { dof: 0.3 }));
  sh(384.9, 387.3, P3([-1.8, 6.6, 0.8], [-0.3, 5.4, -5], 40), P3([-1.4, 6.4, 0.2], [-0.3, 5.4, -5], 34), E(Lb, { focus: hero }));
  sh(387.3, 392.7, P3([0.2, 5.2, -1.6], HEAD(0, -4.85, 5.2), 26), P3([0.2, 5.2, -2.3], HEAD(0, -4.85, 5.2), 22), E(Lb, { focus: hero, ease: ease.linear }));
  sh(392.7, 397.7, P3([-7, 5, 4.5], [-17.6, 5, -1], 40), P3([-6, 5, 5], [-17.6, 5.5, -1], 40), E(Lb, { focus: [-17.6, 5, -1], dof: 0.3 }));
  // 3:30 — человек в сером
  sh(397.7, 400, P3([2.2, 4.7, -5.2], [2.2, 3.9, -3.3], 24), P3([2.2, 4.6, -4.8], [2.2, 3.9, -3.3], 20), E(Lb, { focus: [2.2, 3.9, -3.3] }));
  sh(400, 405.3, P3([12, 6.5, 10], [4, 4, -2], 42), P3([8, 6, 12], [3, 4.5, 5], 44), E(Lb, { focus: hero }));
  sh(405.3, 410.7, P3([3.4, 6, 2.6], [0.5, 5, 14], 44), P3([3.6, 5.9, 3.4], [0.5, 5, 14], 40), E(Lb, { focus: [0, 4.5, 14], dof: 0.4 }));
  sh(410.7, 413.5, P3([1.5, 5.6, 4], [0, 5, 14], 38), P3([1.2, 5.5, 4.8], [0, 5, 12], 34), E(Lb, { focus: suit, backlight: true }));
  sh(413.5, 415.9, P3([2.6, 5.6, 5.8], HEAD(0, 10.2, 5.8), 32), P3([2.3, 5.6, 6.4], HEAD(0, 10.2, 5.8), 30), E(Lb, { focus: suit, backlight: true }));
  sh(415.9, 422.3, P3([0.6, 6.2, 6.6], HEAD(0, 10.2, 5.8), 34), P3([0.6, 3.0, 6.9], [0, 2.4, 10.2], 36), E(Lb, { focus: suit, backlight: true }));
  sh(422.3, 427.3, P3([1.0, 5.7, 7.2], HEAD(0, 10.2, 5.9), 28), P3([0.8, 5.7, 7.8], HEAD(0, 10.2, 5.9), 24), E(Lb, { focus: suit, backlight: true }));
  sh(427.3, 428.9, P3([6, 6, 4], [1, 4.5, 2], 40), P3([5, 6, 2], [0.5, 4.5, 0], 40), E(Lb, { focus: suit }));
  sh(428.9, 433.6, P3([-1.2, 4.6, -1.0], [-0.6, 3.5, -2.3], 28), P3([-1.0, 4.4, -1.3], [-0.6, 3.5, -2.3], 24), E(Lb, { focus: [-0.6, 3.55, -2.3] }));
  sh(433.6, 438.7, P3([0.6, 6.0, -4.2], HEAD(0, -0.55, 5.8), 30), P3([0.5, 6.0, -3.8], HEAD(0, -0.55, 5.8), 26), E(Lb, { focus: suit }));
  sh(438.7, 449.3, P3([0.5, 5.6, -1.6], HEAD(0.4, -4.6, 5.5), 30), P3([0.5, 5.6, -2.5], HEAD(0.4, -4.6, 5.5), 24), E(Lb, { focus: hero, ease: ease.linear }));
  sh(449.3, 452.3, P3([-3.9, 5.0, -5.6], [-2.9, 4.2, -3.85], 30), P3([-3.8, 4.8, -5.2], [-2.9, 4.2, -3.85], 24), E(Lb, { focus: [-2.9, 4.2, -3.85] }));
  sh(452.3, 458.1, P3([-2.8, 6.4, -6.0], [-4.8, 6, -9.9], 40), P3([-3.4, 6.6, -6.8], [-4.8, 6, -9.9], 32), E(Lb, { focus: [-5, 6.4, -9.8], exp: 1.6, fk: 10 }));
  sh(458.1, 460.1, P3([1.6, 4.3, -1.6], [0.2, 3.5, -2.6], 32), P3([1.4, 4.2, -1.9], [0.2, 3.5, -2.6], 28), E(Lb, { focus: [0.2, 3.6, -2.5] }));
  sh(460.1, 463.8, P3([-0.6, 5.5, -1.6], HEAD(0.4, -4.6, 5.5), 30), P3([-0.4, 5.5, -2.0], HEAD(0.4, -4.6, 5.5), 28), E(Lb, { focus: hero }));
  sh(463.8, 468.8, P3([2.4, 5.6, -4.4], HEAD(0, -0.55, 5.8), 32), P3([2.0, 5.6, -4.0], HEAD(0, -0.55, 5.8), 30), E(Lb, { focus: suit }));
  sh(468.8, 477.4, P3([0.4, 6.0, -3.6], HEAD(0, -0.55, 5.9), 30), P3([0.2, 5.9, -2.6], HEAD(0, -0.55, 5.9), 20), E(Lb, { focus: suit, ease: ease.linear }));
  sh(477.4, 482.2, P3([1.6, 5.4, -2.8], [0.6, 3.6, -0.9], 30), P3([1.2, 4.8, -2.4], [0.6, 3.6, -0.9], 24), E(Lb, { focus: [0.6, 3.6, -0.9] }));
  sh(482.2, 483.8, P3([1.0, 4.3, -1.9], [0.6, 3.6, -0.9], 18), P3([0.9, 4.2, -1.7], [0.6, 3.6, -0.9], 14), E(Lb, { focus: [0.6, 3.6, -0.9] }));
  sh(483.8, 488.9, P3([0.4, 5.6, -1.6], HEAD(0.4, -4.6, 5.5), 28), P3([0.4, 5.6, -2.6], HEAD(0.4, -4.6, 5.5), 20), E(Lb, { focus: hero, ease: ease.linear }));
  sh(488.9, 490.5, P3([3.4, 3.8, -4.6], HEAD(0, -1.1, 5.4), 44), P3([3.0, 3.8, -4.4], HEAD(0, -1.1, 5.4), 40), E(Lb, { focus: suit }));
  sh(490.5, 494.2, P3([0.3, 5.6, -3.6], HEAD(0, -1.1, 5.6), 24), P3([0.3, 5.6, -3.3], HEAD(0, -1.1, 5.6), 18), E(Lb, { focus: suit }));
  sh(494.2, 500.3, P3([0.2, 5.6, -3.4], HEAD(0, -1.1, 5.6), 16), P3([0.2, 5.6, -3.1], HEAD(0, -1.1, 5.6), 12), E(Lb, { focus: suit, ease: ease.linear }));
  // 500 — свет взрывается, красный
  sh(500.3, 504.8, P3([4, 2, 7], [0, 11.6, 3], 56), P3([3.5, 2.4, 6.5], [0, 11.2, 3], 54), E(Lb, { dof: 0.2 }));
  sh(504.8, 508.7, P3([12, 9, 11], [0, 3.5, -3], 44), P3([11, 8.5, 10], [0, 3.5, -3], 42), E(Lb, { dof: 0.3 }));
  sh(508.7, 510.8, P3([-14, 5, 3], [-17.6, 5, -1], 34), P3([-12, 5, 4], [0, 5, -2], 40), E(Lb, { dof: 0.3 }));
  sh(510.8, 514.8, P3([4.5, 5.5, -7.4], [0.2, 5, -1], 46), P3([3.6, 5.4, -7.6], [0.3, 4.5, -3], 52), E(Lb, { focus: suit }));
  sh(514.8, 517.8, P3([-3.2, 5.5, -1.4], [0.4, 5, -4.6], 40), P3([-3, 5.5, -1.8], [0.4, 5, -4.6], 38), E(Lb, { focus: hero }));
  sh(517.8, 519.6, P3([2, 6, -3], [6, 4.5, -9.5], 50), P3([3.4, 6, -5], [6, 4.5, -10], 46), E(Lb, { dof: 0.3 }));
  sh(519.6, 523.2, P3([9.6, 6.2, -16.2], [6, 4, -10.4], 44), P3([9.4, 6.0, -15.6], [6, 4, -10.4], 40), E(Of, { focus: [6.6, 4.4, -10.6] }));
  sh(523.2, 524.6, P3([8.2, 4.8, -12.2], [7.2, 4.4, -10.35], 28), P3([8, 4.7, -12], [7.2, 4.4, -10.35], 24), E(Of, { focus: [7.2, 4.4, -10.4] }));
  sh(524.6, 528.1, P3([5.2, 6.6, -16.4], [6.6, 3.6, -10.8], 46), P3([5, 6.4, -16], [6.8, 3.4, -11], 44), E(Of, { dof: 0.3 }));
  sh(528.1, 532.7, P3([5, 5.4, -15.2], [8.8, 3, -11.3], 40), P3([5.4, 5.6, -15.6], [8.6, 3, -11.3], 38), E(Of, { focus: hero }));
  sh(532.7, 536.2, P3([16.6, 11.0, 12.6], [0, 3.5, -4], 52), P3([16.6, 11.0, 12.6], [-0.5, 3.5, -4.5], 52), E(Lb, { cctv: true, dof: 0 }));
  sh(536.2, 539.7, P3([202.6, 8.4, 18], [199, 2, -6], 56), P3([202.6, 8.4, 18], [199.3, 2, -7], 56), E(Hl, { cctv: true, dof: 0 }));
  sh(539.7, 544.2, P3([6, 7.7, -9.1], [5.9, 3.5, -7.3], 70), P3([6, 7.7, -9.1], [5.9, 3.5, -7.4], 70), E(Lb, { cctv: true, dof: 0 }));
  sh(544.2, 552.8, P3([6, 7.7, -9.1], [5.9, 5.4, -8.6], 70), P3([6, 7.7, -9.1], [5.9, 5.4, -8.65], 64), E(Lb, { cctv: true, dof: 0 }));
  sh(552.8, 556, P3([6.3, 4.3, -12.6], [7.1, 3.6, -10.4], 30), P3([6.4, 4.2, -12.2], [7.1, 3.6, -10.4], 24), E(Of, { focus: [7.1, 3.6, -10.4] }));
  sh(556, 559.5, P3([4.4, 4.4, -16.4], [8.4, 3.6, -11.2], 46), P3([4.7, 4.3, -16.2], [8.4, 3.6, -11.2], 42), E(Of, { focus: hero, sway: 0.3 }));
  sh(559.5, 562.5, P3([6.3, 4.3, -12.6], [7.1, 3.6, -10.4], 24), P3([6.3, 4.3, -12.6], [7.1, 3.6, -10.4], 22), E(Of, { focus: [7.1, 3.6, -10.4] }));
  // рассвет
  sh(562.5, 566.2, P3([6.4, 4.2, -12.3], [7.1, 3.6, -10.4], 24), P3([6.4, 4.2, -12.3], [7.1, 3.6, -10.4], 22), E(Of, { focus: [7.1, 3.6, -10.4], sway: 0.3 }));
  sh(566.2, 571.7, P3([3.2, 4, -15.5], [10.8, 7, -13.2], 46), P3([3.6, 3.6, -15.2], [9, 4, -12.4], 44), E(Of, { focus: hero, dof: 0.4 }));
  sh(571.7, 576.6, P3([4, 6, -16.2], [7, 4, -10.6], 42), P3([4.4, 5.8, -15.6], [6.6, 4, -10.6], 40), E(Of, { focus: hero }));
  sh(576.6, 580.9, P3([9, 6.5, 6], [3, 4, -6], 46), P3([7, 7, 8], [2, 4, -2], 46), E(Lb, { focus: hero, dof: 0.3 }));
  sh(580.9, 583, P3([2, 2, 6], [0, 11.6, 3], 50), P3([1.5, 2.4, 5], [0, 11.6, 3], 48), E(Lb, { dof: 0.2 }));
  sh(583, 585, P3([-6, 2.2, 8], [-4, 0, 0], 44), P3([-4, 2.2, 8.5], [-2, 0, 0], 44), E(Lb, { dof: 0.3 }));
  sh(585, 587.1, P3([0.4, 6.8, -1.6], [0.6, 3.5, -3], 36), P3([0.5, 6.4, -1.8], [0.6, 3.5, -3], 32), E(Lb, { focus: [0.6, 3.5, -3] }));
  sh(587.1, 591.7, P3([3.6, 5.8, -0.6], [0.5, 5, 13], 40), P3([3.4, 5.8, 0.2], [0.8, 5, 6], 40), E(Lb, { focus: manager }));
  sh(591.7, 594.5, P3([2.6, 5.8, 2.4], HEAD(1, 1, 5.9), 30), P3([2.4, 5.8, 2.6], HEAD(1, 1, 5.9), 28), E(Lb, { focus: manager }));
  sh(594.5, 599, P3([-1, 5, 4.6], [2.1, 3.6, 2.3], 36), P3([-0.6, 4.8, 4.4], [2.1, 3.6, 2.3], 32), E(Lb, { focus: [2.1, 3.8, 2.3] }));
  sh(599, 605.4, P3([2.7, 5.8, 2.6], HEAD(1, 1, 5.9), 28), P3([2.5, 5.8, 2.9], HEAD(1, 1, 5.9), 24), E(Lb, { focus: manager, ease: ease.linear }));
  sh(605.4, 606.8, P3([1.2, 5.6, 1.6], HEAD(3.2, 3.6, 5.5), 30), P3([1.3, 5.6, 1.8], HEAD(3.2, 3.6, 5.5), 28), E(Lb, { focus: hero }));
  sh(606.8, 608, P3([0, 5, 6], [2.2, 3.8, 2.4], 36), P3([0.3, 5, 6.2], [2.2, 3.8, 2.4], 34), E(Lb, { focus: [2.2, 3.8, 2.4] }));
  sh(608, 610.6, P3([6, 3.5, 30], [0, 3, 16], 44), P3([2, 3.5, 34], [-8, 3, 42], 46), E(Ex, { focus: hero }));
  sh(610.6, 613.4, P3([-30, 4, 92], [-10, 2, 78], 40), P3([-6, 4, 94], [14, 2, 80], 40), E(Ex, { ease: ease.linear }));
  sh(613.4, 616.9, P3([30, 4.2, 81.5], [6, 20, 14], 40), P3([42, 4.2, 81.5], [10, 30, 14], 30), E(Ex, { ease: ease.linear, dof: 0.2 }));
  sh(616.9, 620.7, P3([20, 30, 60], [-30, 33, 14], 34), P3([24, 30, 60], [10, 33, 14], 34), E(Ex, { ease: ease.linear, dof: 0.2 }));
  sh(620.7, 622.5, P3([24, 30, 60], [10, 33, 14], 34), P3([26, 30, 58], [26, 33, 14], 30), E(Ex, { dof: 0.2 }));
  sh(622.5, 628.7, P3([34, 32, 46], [34, 33, 14.7], 26), P3([34, 32.5, 36], [34, 33, 14.7], 22), E(Ex, { focus: [34, 33, 14.7], ease: ease.linear }));
  sh(628.7, 635.2, P3([34, 32.5, 34], [34, 32.6, 14.7], 22), P3([34, 32.6, 28], [34, 33.2, 14.7], 18), E(Ex, { focus: [34, 33, 14.7], ease: ease.linear }));
  sh(635.2, 639.4, P3([34, 32.6, 28], [34, 33.2, 14.7], 18), P3([28, 26, 40], [12, 10, 16], 30), E(Ex, { dof: 0.2 }));
  sh(639.4, 643, P3([22, 14, 44], [2, 3, 16], 30), P3([20, 13, 42], [1, 3, 14], 26), E(Ex, { focus: manager }));
  sh(643, 645.2, P3([60, 2.4, 92], [80, 2, 80], 40), P3([96, 2.4, 92], [140, 2, 80], 44), E(Ex, { ease: ease.linear, sway: 1.2 }));
  sh(645.2, END + 1, P3([-28, 4, 96], [4, 16, 14], 38), P3([-22, 8, 80], [3, 18, 14], 40), E(Ex, { ease: ease.linear, dof: 0.2 }));

  // ── Крупные планы: камера от лица персонажа (направление взгляда face + сдвиг ang), чтобы второй не перекрывал
  const re = (t0, t1, a, b, o) => { for (let i = shots.length - 1; i >= 0; i--) if (Math.abs(shots[i].t0 - t0) < 1e-6) shots.splice(i, 1); sh(t0, t1, a, b, o); };
  const CU = (x, z, face, h, { ang = 0.4, dist = 6.5, fov = 30, dy = 0.3, push = 0.7, ly = 0 } = {}) => {
    const a = face + ang, dx = Math.sin(a), dz = Math.cos(a), look = [x, h + ly, z]; push = Math.min(push, dist - 5.2);
    return [P3([x + dx * dist, h + dy, z + dz * dist], look, fov), P3([x + dx * (dist - push), h + dy, z + dz * (dist - push)], look, fov)];
  };
  const HS = (o) => CU(0, -5.0, 0, 5.1, o);               // герой сидит за стойкой
  const HD = (o) => CU(0.4, -4.6, 0, 5.55, o);            // герой стоит за стойкой
  const GU = (o) => CU(0, -0.55, Math.PI, 5.78, o);       // гость у стойки
  const fH = { focus: hero }, fM = { focus: manager }, fS = { focus: suit };
  re(81.3, 84.8, ...CU(3.4, -0.4, -0.66, 5.82, { ang: 0.45 }), E(Lb, fM));
  re(84.8, 86.4, ...CU(0.6, 3.2, 2.48, 5.55, { ang: -0.45 }), E(Lb, fH));
  re(90, 93.6, P3([-3.5, 6.3, -3.5], [3.3, 5.4, 0.5], 34), P3([-3.2, 6.3, -3.0], [3.2, 5.4, 2], 34), E(Lb, fM));
  re(93.6, 97.9, P3([-4, 6, 8], [3, 5.4, 4.5], 36), P3([-4, 6, 10], [2.8, 5.4, 7], 36), E(Lb, fM));
  re(102.5, 104.1, ...CU(0.6, 3.2, 0.3, 5.55, { ang: 0.4, push: 0.5 }), E(Lb, fH));
  re(121, 128.8, ...HS({ ang: 0.35, dist: 7, push: 1 }), E(Lb, { focus: hero, dof: 0.9 }));
  re(135.7, 140.5, ...HS({ ang: -0.35, dist: 7, push: 0.8 }), E(Lb, { focus: hero, dof: 0.9 }));
  re(148.3, 151.3, ...HS({ ang: 0.25, dist: 6, push: 0.8 }), E(Lb, { focus: hero, dof: 0.9 }));
  re(158, 160.9, ...HS({ ang: 0.2, dist: 5.5 }), E(Lb, fH));
  re(160.9, 165.1, ...HS({ ang: -0.5, dist: 6.5 }), E(Lb, fH));
  re(168.9, 172.2, ...HS({ ang: 0.6, dist: 6 }), E(Lb, fH));
  re(192.5, 194.6, ...HS({ ang: 0.3, dist: 6.5, push: 1.2 }), E(Lb, fH));
  re(204.9, 206.8, ...HS({ ang: 0, dist: 5.5, push: 1 }), E(Lb, fH));
  re(214, 215.4, ...HS({ ang: -0.4, dist: 5.5 }), E(Lb, fH));
  re(215.4, 222.6, ...HS({ ang: 0.45, dist: 7, push: 1 }), E(Lb, { focus: hero, dof: 0.9 }));
  re(222.6, 225.9, ...HS({ ang: -0.75, dist: 5.5, push: 0.6 }), E(Lb, fH));
  re(225.9, 238, ...HS({ ang: 0.6, dist: 6.5, push: 2.6, fov: 26 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(243, 250.8, ...HS({ ang: 0, dist: 5.6, push: 1.6, fov: 26 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(250.8, 255.1, ...HS({ ang: -0.45, dist: 5.5, push: 0.5 }), E(Lb, fH));
  re(274.6, 277.6, ...HS({ ang: 0.3, dist: 6 }), E(Lb, fH));
  re(277.6, 281.8, ...CU(0, -5, 0, 4.6, { ang: 0.5, dist: 7.5, push: 1 }), E(Lb, fH));
  re(316.1, 318.2, ...HS({ ang: 0.1, dist: 5.6, dy: 0.8 }), E(Lb, fH));
  re(334.5, 340.7, ...HS({ ang: -0.2, dist: 6, push: 1.8, fov: 26 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(346.4, 354, ...HS({ ang: 0.35, dist: 6, push: 1.8, fov: 26 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(372.2, 374.5, ...CU(0, -4.85, 0, 4.9, { ang: 0.2, dist: 5.2, push: 0.6 }), E(Lb, fH));
  re(384.9, 387.3, ...CU(0, -4.85, 0, 4.9, { ang: -0.35, dist: 6, dy: 1.6, push: 0.8 }), E(Lb, fH));
  re(387.3, 392.7, ...CU(0, -4.85, 0, 4.9, { ang: 0.1, dist: 5.6, push: 1.6, fov: 24 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(413.5, 415.9, ...CU(0, 10.2, Math.PI - 0.15, 5.78, { ang: 0.5, dist: 7 }), E(Lb, { focus: suit, backlight: true }));
  re(415.9, 422.3, P3([-2.6, 6.1, 4.6], [0, 5.8, 10.2], 32), P3([-2.6, 3.6, 4.9], [0, 2.6, 10.2], 34), E(Lb, { focus: suit, backlight: true }));
  re(422.3, 427.3, ...CU(0, 10.2, Math.PI - 0.15, 5.78, { ang: 0.35, dist: 5.6, push: 1.2, fov: 28 }), E(Lb, { focus: suit, backlight: true }));
  re(433.6, 438.7, ...GU({ ang: 0.55, dist: 6.8 }), E(Lb, fS));
  re(438.7, 449.3, ...HD({ ang: -0.55, dist: 6.5, push: 2 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(460.1, 463.8, ...HD({ ang: 0.55, dist: 6.2 }), E(Lb, fH));
  re(463.8, 468.8, ...GU({ ang: -0.55, dist: 7 }), E(Lb, fS));
  re(468.8, 477.4, ...GU({ ang: 0.5, dist: 7.6, push: 1.6, fov: 26 }), E(Lb, { focus: suit, ease: ease.linear }));
  re(483.8, 488.9, ...HD({ ang: -0.5, dist: 6.5, push: 2.2, fov: 26 }), E(Lb, { focus: hero, ease: ease.linear }));
  re(488.9, 490.5, ...GU({ ang: 0.6, dist: 6, dy: -2, push: 0.4, fov: 40 }), E(Lb, fS));
  re(490.5, 494.2, ...GU({ ang: -0.45, dist: 7.5, push: 0.8, fov: 26 }), E(Lb, fS));
  re(494.2, 500.3, ...GU({ ang: 0.4, dist: 8, push: 1.6, fov: 22 }), E(Lb, { focus: suit, ease: ease.linear }));
  re(514.8, 517.8, P3([4.5, 5.6, -7.6], [-0.4, 5, -4.8], 40), P3([4.3, 5.6, -7.8], [-0.4, 5, -4.8], 38), E(Lb, fH));
  re(591.7, 594.5, ...CU(1, 1, 0.70, 5.82, { ang: 0.45 }), E(Lb, fM));
  re(599, 605.4, ...CU(1, 1, 0.70, 5.82, { ang: 0.35, dist: 6, push: 1.4, fov: 26 }), E(Lb, { focus: manager, ease: ease.linear }));
  re(605.4, 606.8, ...CU(3.2, 3.6, 3.84, 5.55, { ang: -0.45 }), E(Lb, fH));
  // коридор: 208 — справа (x = 203.45)
  re(208.7, 211.9, P3([201.5, 2.2, -4], [203.4, 1, -13], 40), P3([201.5, 2.0, -7], [203.4, 1, -13], 36), E(Hl, { focus: [203.3, 1, -13] }));
  re(238, 243, P3([201.8, 4, -6], [203.4, 3.6, -13], 30), P3([202, 3.8, -9], [203.4, 3.4, -13], 24), E(Hl, { focus: [203.4, 3.5, -13] }));
  // отражение в столешнице: камера у переднего края стойки, взгляд вдоль неё к лифту
  re(354, 363.7, P3([-0.4, 3.84, -2.45], [-7, 3.5, -2.4], 28), P3([-1.2, 3.8, -2.45], [-7, 3.5, -2.35], 24), E(Lb, { focus: [-4.5, 3.5, -2], dof: 0.4, refl: true, ease: ease.linear }));
  re(363.7, 365.6, P3([-1.3, 3.8, -2.45], [-7, 3.5, -2.35], 18), P3([-1.4, 3.8, -2.45], [-7, 3.5, -2.35], 16), E(Lb, { focus: [-4.5, 3.5, -2], dof: 0.4, refl: true }));
  // ключ 404 в руке: камера привязана к ключу
  re(477.4, 482.2, P3([0.2, 5.6, -4.8], [-1.3, 4.0, -2.5], 24), P3([-0.4, 5.2, -4.6], [-1.3, 4.0, -2.5], 18), E(Lb, { focus: [-1.3, 4.0, -2.5], hide: [hero], fk: 0.6, exp: 1.4, dof: 0.5, ease: ease.linear }));
  re(482.2, 483.8, P3([-1.2, 4.6, -4.3], [-1.3, 4.0, -2.5], 18), P3([-1.4, 4.5, -4.2], [-1.3, 4.0, -2.5], 14), E(Lb, { focus: [-1.3, 4.0, -2.5], hide: [hero], fk: 0.6, exp: 1.4, dof: 0.6 }));
  // вставки: часы, купюра, кулаки, пустая стойка, конверт
  re(285.8, 293.5, P3([1.72, 4.15, -4.83], [2.2, 3.86, -3.3], 30), P3([1.85, 4.05, -4.45], [2.2, 3.86, -3.3], 24), E(Lb, { focus: [2.2, 3.86, -3.3], hide: [hero], ease: ease.linear }));
  re(374.5, 378, ...HS({ ang: 0.55, dist: 5.6, dy: -0.6, ly: -0.9, push: 0.4 }), E(Lb, fH));
  re(428.9, 433.6, P3([-4.2, 5.0, -2.6], [-0.6, 3.55, -2.3], 32), P3([-3.6, 4.7, -2.5], [-0.6, 3.55, -2.3], 28), E(Lb, { focus: [-0.6, 3.55, -2.3], fk: 0.5 }));
  re(585, 587.1, P3([0.6, 9.5, 0.5], [0.3, 3.5, -3], 40), P3([0.6, 9, 0], [0.3, 3.5, -3], 36), E(Lb, { focus: [0.3, 3.5, -3], hide: [hero] }));
  re(594.5, 599, P3([0.4, 0.8, 5.2], [0, 0.3, 0], 34), P3([0.3, 0.6, 4.0], [0, 0.2, 0], 30), E(Lb, { track: c.envelope, trackLocal: true, hide: [hero], dof: 0.6, fk: 0.3 }));
  re(606.8, 608, P3([-5.4, 6.2, 8.6], [2.1, 4.0, 2.3], 40), P3([-4.6, 6.0, 7.9], [2.1, 4.0, 2.3], 34), E(Lb, { focus: [2.1, 4.0, 2.3] }));
  re(635.2, 637.7, P3([34, 33, 29], [34, 33, 14.7], 20), P3([34, 33, 31], [34, 32.6, 14.7], 22), E(Ex, { focus: [34, 33, 14.7], ease: ease.linear }));
  re(637.7, 639.4, P3([34, 33, 31], [34, 32.4, 14.7], 22), P3([30, 24, 46], [14, 8, 18], 32), E(Ex, { dof: 0.2 }));
  re(628.7, 635.2, P3([0, 0.5, 14], [0, -0.2, 0], 22), P3([0, 0.4, 9], [0, -0.3, 0], 20), E(Ex, { track: c.key404Big, dof: 0.3, ease: ease.linear }));
  shots.sort((a, b) => a.t0 - b.t0);

  // ═══════════════════════════ ВРЕМЯ НА ЧАСАХ ═══════════════════════════
  const CLK = [[0, 210], [27.2, -370], [53.1, -10], [110, -4], [160, 9], [172.2, 18], [177.7, 22], [187.3, 70], [277.6, 112], [288.6, 118], [291.1, 119], [293.5, 120],
    [396, 124], [397.7, 210], [500, 226], [528, 228], [556, 234], [562.5, 360], [580, 370], [610, 381], [END, 384]];
  const minutesAt = (t) => { let i = 0; while (i + 1 < CLK.length && t >= CLK[i + 1][0]) i++; const a = CLK[i], b = CLK[Math.min(i + 1, CLK.length - 1)];
    if (a === b || a[0] < 53.1) return a[1];
    const steps = [[288.6], [291.1], [293.5]]; void steps;
    // часы «тикают» минутами: на 277.6–293.5 — ровно по ключам
    if (a[0] >= 277.6 && a[0] < 293.5) return a[1];
    return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
  const pad = (n) => String(n).padStart(2, '0');
  const hm = (m) => { m = Math.floor(m); const h = Math.floor((((m % 1440) + 1440) % 1440) / 60), mm = ((m % 60) + 60) % 60; return { h12: h % 12 || 12, mm: pad(mm), ap: h >= 12 ? 'PM' : 'AM' }; };
  const fmt = (m) => { const x = hm(m); return `${x.h12}:${x.mm} ${x.ap}`; };
  let deskClockVal = null;

  // ═══════════════════════════ МИР ═══════════════════════════
  const MOOD = [[0, 'tension'], [13.3, 'dark'], [27.2, 'tension'], [48, 'calm'], [53.1, 'tension'], [69.5, 'calm'], [189.8, 'tension'], [293.5, 'climax'],
    [397.7, 'tension'], [483.8, 'climax'], [500.3, 'dark'], [562.5, 'dawn']];
  const lightsOf = (g) => { const a = []; g.traverse(o => { if (o.isLight) a.push(o); }); return a; };
  const outLights = lightsOf(out.group);
  const keepOutInLobby = new Set([out.canopyLight]);
  out.moonLight.visible = false;
  const lobbyLights = lightsOf(lobby.group);
  const keepLobbyOutside = new Set();   // снаружи лобби видно сквозь окна — светят «светящиеся» материалы, без источников
  lobby.chandSpot.castShadow = true;
  let lastStage = null;
  function stage(name) {
    if (name === lastStage) return; lastStage = name;
    const L = name === 'lobby' || name === 'out' || name === 'office', O = name === 'out' || name === 'lobby';
    lobby.group.visible = L; office.group.visible = name === 'office' || name === 'lobby';
    hall.group.visible = name === 'hall'; out.group.visible = O; road.group.visible = name === 'road';
    road.lampLight.visible = name === 'road'; road.smoke.visible = name === 'road';
    for (const l of outLights) l.visible = name === 'out' ? l !== out.moonLight : keepOutInLobby.has(l);
    for (const l of lobbyLights) l.visible = name === 'out' ? keepLobbyOutside.has(l) : true;
    for (const l of lightsOf(office.group)) l.visible = name === 'office';
    atmo.rain.visible = O; atmo.rainRoad.visible = name === 'road';
  }
  const fogC = new THREE.Color();
  // взрыв ламп: искры
  const BOOM = 500.3;
  const shotAt = (t) => shots.find(s => t >= s.t0 && t < s.t1) || shots[shots.length - 1];

  function world(t, { camera, look }) {
    const sh = shotAt(t);
    const set = sh.set || 'lobby';
    stage(set);
    // ── настроение → rig + туман
    const M = FX.moodAt(t, MOOD, { fade: 2.5 });
    const indoor = set === 'lobby' || set === 'office' || set === 'hall';
    const L = { ...M.light };
    if (indoor) { L.key = 0; L.hemi = Math.max(0.2, L.hemi * 0.85); L.fogDensity *= 0.35; }
    if (set === 'out' && t > 562) { L.key = 2.4; }
    rig.apply(L, { t, target: [look.x, look.y, look.z], camera });
    if (set === 'out' && t > 562) { rig.key.position.set(look.x + 60, look.y + 26, look.z + 70); }
    scene_bg(set, t);
    // ── погода
    const raining = t < 562 && !inR(t, 48, 53.1);
    atmo.rain.update(t, raining && (set === 'out' || set === 'lobby') ? 0.55 : 0);
    atmo.rainRoad.update(t, set === 'road' ? 0.55 : 0);
    atmo.dust.update(t, set === 'lobby' ? (t > 562 ? 0.5 : 0.3) : 0);
    atmo.motes.update(t, set === 'lobby' && t < 500 ? 0.8 : set === 'lobby' && t > 562 ? 1 : 0);
    atmo.sunMotes.update(t, set === 'office' && t > 566 ? pr(t, 566.2, 568) : 0);
    road.smoke.update(t, set === 'road' ? 1 : 0);
    // ── лобби: свет
    let chand = 1, lamp = 0, emergency = 0, win = 0.25, amb = 0;
    if (inR(t, 48, 53.1)) { chand = 1.25; lamp = 1; win = 0; }
    else if (t < 114.2) { chand = 1; lamp = 0; }
    else if (t < 189.8) { chand = 0.85; lamp = 1; }
    else if (t < 293.5) { chand = 0.6; lamp = 1; }
    else if (t < 394.2) { chand = lerp(0.6, 0.16, pr(t, 295.4, 297.4)) * (inR(t, 295.4, 297.4) ? FX.flicker(t, 0.9, 3) : FX.flicker(t, 0.15, 5)); lamp = 0.9 * FX.flicker(t, 0.1, 9); }
    else if (t < BOOM) { chand = lerp(0.16, 0.6, pr(t, 394.2, 396.5)); lamp = 1; if (t > 483.8) chand *= FX.flicker(t, 0.35, 2); }
    else if (t < 562.5) { chand = 0; lamp = 0; emergency = t < 504.8 ? 0 : (0.85 + 0.15 * FX.flicker(t, 0.3, 4)); win = 0.1; }
    else { chand = 0; lamp = 0; win = 0; amb = 0.55; }
    if (inR(t, BOOM - 0.05, BOOM + 0.25)) chand = 3;     // вспышка перед взрывом
    lobby.setLights({ chand, sconce: chand, lamp, emergency, win, amb });
    // рассвет: тёплый свет сквозь фасадные окна
    if (t > 562.5 && set === 'lobby') { rig.key.visible = true; rig.key.intensity = 2.6; rig.key.color.set('#ffc27a'); rig.key.position.set(look.x - 8, look.y + 14, look.z + 40); }
    // ── ЯРКИЙ СТИЛЬ: холодная насыщенная база (синий/фиолетовый) + тёплый золотой ключ на персонажах и стойке
    { const danger = inR(t, BOOM, 562.5), dawn = t > 562.5, night = !dawn;
      rig.hemi.visible = true; rig.hemi.intensity = danger ? 1.15 : (dawn && (set === 'out' || set === 'road')) ? 0.85 : 1.3;
      rig.hemi.color.set(danger ? '#a070ff' : dawn ? '#9cc4ff' : '#6ea8ff'); rig.hemi.groundColor.set(danger ? '#6a2a40' : '#5c4033');
      if (!(dawn && (set === 'lobby' || set === 'out'))) {
        rig.key.visible = true; rig.key.intensity = danger ? 1.3 : 1.5; rig.key.color.set(danger ? '#ffb48a' : '#fff0d6');
        rig.key.position.set(look.x + 9, look.y + 24, look.z + 16);
      } else rig.key.intensity = Math.min(rig.key.intensity, 2.0);
      rig.fill.intensity = 0.7; rig.fill.color.set(danger ? '#ff4d8a' : night ? '#6a5cff' : '#a8c0ff');
      rig.rim.intensity = 1.4; rig.rim.color.set(danger ? '#ff9ab0' : '#c8dcff');
      if (c.scene.fog) { c.scene.fog.density *= 0.25; c.scene.fog.color.lerp(c.scene.background, 0.7); } }
    lobby.floorRefl.visible = set === 'lobby';
    lobby.deskRefl.visible = !!sh.refl;
    out.puddles.visible = set === 'out';
    // искры
    for (const s of lobby.sparks) s.update(t, BOOM);
    // ── стойка: папка, ключи, телефон, часы, монитор
    lobby.binder.visible = (t >= 86.6 && t < 514.8 && !(t >= 562.5)) || inR(t, 48, 53.1) === false && false;
    lobby.binder.position.set(0.6, 3.5, 0.1); lobby.binder.rotation.set(0, 0, 0); lobby.binderPage.rotation.z = 0;
    if (t < 114.2) { lobby.binder.position.set(2.2, 3.5, 0.6); lobby.binder.rotation.y = 0.5; }
    else if (t < 118.6) { lobby.binder.position.set(2.2, 3.5, 0.6); lobby.binder.rotation.y = 0.5; }
    else if (t < 172.2) { lobby.binderPage.rotation.z = -Math.PI * 0.95 * pr(t, 118.6, 119.4); }
    else if (t < 277.6) { const k = pr(t, 172.2, 172.8, ease.out); lobby.binder.position.set(lerp(0.6, -2.6, k), 3.5, lerp(0.1, 0.5, k)); lobby.binder.rotation.y = 0.7 * k; }
    else { const k = pr(t, 279, 279.8); lobby.binder.position.set(lerp(-2.6, 0.2, k), 3.5, lerp(0.5, -0.1, k)); lobby.binder.rotation.y = lerp(0.7, 0, k); lobby.binderPage.rotation.z = -Math.PI * 0.95 * pr(t, 279.8, 280.4); }
    if (inR(t, 500.3, 514.8)) { lobby.binder.position.set(0.2, 3.5, -0.1); lobby.binderPage.rotation.z = -Math.PI * 0.95; }
    lobby.keyRing.visible = t >= 86.6 && t < 562.5;
    lobby.heroPhoneOnDesk.visible = inR(t, 174.3, 189.8) || inR(t, 196.8, 397.7);
    lobby.podcastGlow.visible = inR(t, 174.3, 194.6);
    lobby.receiver.visible = !inR(t, 222.6, 255.1);
    lobby.receiver.position.set(0, 0.55 + (inR(t, 189.8, 222.6) && Math.floor((t - 189.8) % 2.15 * 10) < 8 ? Math.abs(Math.sin(t * 60)) * 0.06 : 0), -0.05);
    const callerOn = inR(t, 189.8, 255.1);
    lobby.setCallerID(callerOn ? 'ROOM 208' : '', callerOn ? 1 : 0);
    const mins = minutesAt(t); const dc = (() => { const x = hm(mins); return `${x.h12}:${x.mm}`; })();
    if (dc !== deskClockVal) { lobby.setClock(dc); deskClockVal = dc; }
    lobby.setMonitor(t >= BOOM && t < 562.5 ? 'off' : inR(t, 449.3, 500.3) ? 'frozen' : 'on');
    lobby.bill.visible = inR(t, 431.2, 562.5);
    c.key404Desk.visible = inR(t, 459.2, 463.8) || inR(t, 477.4, 483.8);
    if (t < 470) { c.key404Desk.position.set(0.6, 3.55, -0.9); c.key404Desk.rotation.set(-Math.PI / 2, 0, 0); c.key404.visible = true; }
    else { c.key404Desk.position.set(-1.3, 4.0, -2.5); c.key404Desk.rotation.set(0, 0, 0); c.key404Desk.lookAt(-0.8, 5.0, -4.5); c.key404.visible = !inR(t, 477.4, 483.8); }
    lobby.toy.visible = inR(t, 329.7, 394.2);
    // ключ на стойке: верхний левый крючок пустеет
    lobby.rackKeys[0].visible = !(t > 455.6 && t < 562.5);
    // ── лифт
    let doorOpen = 0, cab = 0, floorF = 5;
    if (inR(t, 302.5, 314.1)) {
      const D = [[302.5, 5.9], [307.9, 5], [309.2, 4], [310.2, 3], [310.9, 2], [312.2, 1.15], [314.1, 1]];
      let i = 0; while (i + 1 < D.length && t >= D[i + 1][0]) i++;
      const a = D[i], b = D[Math.min(i + 1, D.length - 1)];
      floorF = a === b ? a[1] : lerp(a[1], b[1], ease.inOut(clamp((t - a[0]) / (b[0] - a[0]))));
    } else if (inR(t, 314.1, 394.2)) floorF = 1;
    else if (inR(t, 394.2, 400)) floorF = lerp(1, 5, pr(t, 394.2, 399));
    lobby.setDial(floorF);
    if (inR(t, 320.2, 394.2)) doorOpen = pr(t, 320.2, 322.4) * (1 - pr(t, 394.2, 396));
    else if (inR(t, 394.2, 396)) doorOpen = 1 - pr(t, 394.2, 396);
    lobby.doorL.position.x = -1.05 - 2.05 * doorOpen; lobby.doorR.position.x = 1.05 + 2.05 * doorOpen;
    cab = doorOpen;
    lobby.cabLight.intensity = 40 * cab * FX.flicker(t, 0.5, 7);
    // «оно»: в дверях лифта, потом шаг к стойке
    const cr = inR(t, 322, 394.2) && doorOpen > 0.3;
    creature.visible = cr;
    if (cr) {
      const k = pr(t, 376, 384.5);
      creature.position.set(lerp(-19.6, -9.6, k), 0, lerp(-1, -2.2, k)); creature.rotation.y = Math.PI / 2 + 0.15 * k;
      creature.walk(t, inR(t, 376, 384.5) ? 1 : 0);
      creature.scale.y = 0.95;
      c.cTorso.rotation.x = 0.9 + 0.5 * pr(t, 384.9, 386.5); c.cTorso.position.y = 12.2 - 1.4 * pr(t, 384.9, 386.5);
      if (t > 392.7) creature.position.set(-21.5, 0, -1);
    }
    // холодный пар из лифта
    // ── двери входа: распахиваются сами в 405.3; ветер
    const din = inR(t, 405.3, 412.5) ? pr(t, 405.3, 406.6, ease.out) * (1 - pr(t, 411.5, 412.5)) :
      inR(t, 64.3, 70) ? pr(t, 67.6, 68.2) * (1 - pr(t, 69.2, 69.9)) : inR(t, 103.5, 105) ? pr(t, 103.6, 104) * (1 - pr(t, 104.5, 105)) :
      inR(t, 587, 589) ? pr(t, 587.1, 587.5) * (1 - pr(t, 588.4, 589)) : inR(t, 608.5, 610) ? pr(t, 608.6, 608.9) * (1 - pr(t, 609.6, 610)) : 0;
    lobby.doors[0].rotation.y = -1.4 * din; lobby.doors[1].rotation.y = 1.4 * din;
    // ── дверь охраны: открыта когда вбегает; ручка крутится
    const od = inR(t, 517.8, 519.6) ? pr(t, 518.2, 518.9) * (1 - pr(t, 519.2, 519.6, ease.in)) : inR(t, 574.1, 579) ? pr(t, 575.6, 576.6) * (1 - pr(t, 578.2, 579)) : 0;
    lobby.officeDoor.rotation.y = 1.3 * od;
    lobby.officeDoor.position.z = -10.1 + (inR(t, 524.6, 525.2) ? Math.sin((t - 524.6) * 60) * 0.06 : 0);
    const knob = inR(t, 539.7, 562.5) || inR(t, 13.3, 27.2) ? Math.sin(t * 1.6) * 0.9 : 0;
    lobby.knobOut.rotation.z = knob; lobby.knobIn.rotation.z = -knob;
    office.bolt.position.x = 7.2 + (inR(t, 523.2, 574.6) ? -0.55 * pr(t, 523.2, 523.5) : 0) + (t >= 574.1 && t < 574.6 ? 0.55 * pr(t, 574.1, 574.5) : 0);
    // ── комната охраны: свет
    if (t < 562.5) office.setLights({ tube: 0, screens: 0.45, sun: 0, red: 1 * (0.85 + 0.15 * FX.flicker(t, 0.3, 6)) });
    else office.setLights({ tube: 0, screens: 0.3, sun: pr(t, 566.2, 568.5), red: 0 });
    for (let i = 0; i < 3; i++) office.drawScreen(i, t, t >= 562.5 ? 'off' : (i === 2 && t > 539.7 ? 'man' : 'on'));
    // ── коридор 208
    const hallK = inR(t, 265.9, 269.6) ? 0.3 * FX.flicker(t, 0.9, 11) : 0.22;
    hall.setLights(t > 530 ? 0.8 : hallK * 3.2, { underDoor: inR(t, 206, 245) ? 1.3 : 0 });
    // ── пыль с потолка
    lobby.ceilDust.visible = inR(t, 263.4, 274.6); if (lobby.ceilDust.visible) lobby.ceilDust.update(t, 1);
    lobby.chand.rotation.z = inR(t, 263.4, 275) ? Math.sin(t * 3.1) * 0.03 * (1 - pr(t, 271, 275)) : 0;
    // ── улица
    const night = t < 562;
    out.neonLight.intensity = night ? 40 * (0.8 + 0.2 * FX.flicker(t, 0.4, 12)) : 0;
    out.neonNoVac.material.color.setScalar(night ? 1.6 * FX.flicker(t, 0.35, 12) : 0.25);
    out.neonPine.material.color.setScalar(night ? 1.6 : 0.3);
    out.canopyLight.intensity = night ? 40 : 0; for (const b of out.canopyBulbs) b.material.color.set('#ffd9a0').multiplyScalar(night ? 2.5 : 0.4);
    out.spill.intensity = night ? (t < BOOM ? 160 : 0) : 0;
    out.sky.intensity = night ? 0.25 : 0.9; out.sky.color.set(night ? '#2a3a66' : '#ffd0a0');
    for (const p of out.posts) p.setOn(night ? 1 : 0);
    out.roomLight.intensity = inR(t, 625.9, 652) ? 18 : 0;
    const cur = inR(t, 625.9, 652) ? pr(t, 625.9, 628.4) : 0;
    out.curtainL.position.x = out.lastWin.x - 0.9 - 1.5 * cur; out.curtainR.position.x = out.lastWin.x + 0.9 + 0.5 * cur;
    out.curtainL.scale.x = 1 - 0.6 * cur;
    c.key404Big.visible = inR(t, 628.7, 652); c.key404Big.position.set(out.lastWin.x - 0.9, out.lastWin.y + 0.4, 14.4);
    // ── обочина
    road.lampLight.intensity = 260 * FX.flicker(t, 0.12, 2); road.sky.intensity = 0.6;
    // ── машины
    c.heroCar.visible = c.mgrCar.visible = c.brokenCar.visible = false;
    c.brokenCar.visible = set === 'road';
    if (set === 'out' || set === 'lobby') {
      if (t >= 53.1 && t < 59.5) { c.heroCar.visible = true; drive(c.heroCar, t, [[53.1, -70, 80], [55.6, -30, 80], [57.4, -12, 62], [59.5, HCAR[0], HCAR[1], Math.PI]]); }
      else if (t >= 59.5 && t < 610.6) { c.heroCar.visible = true; drive(c.heroCar, t, [[59.5, HCAR[0], HCAR[1], Math.PI]]); }
      else if (t >= 610.6) { c.heroCar.visible = true; drive(c.heroCar, t, [[610.6, HCAR[0], HCAR[1], Math.PI], [612.4, -4, 66], [614.5, 20, 80], [620, 140, 80], [643, 160, 80], [646, 260, 80]]); }
      if (t >= 53.1 && t < 105.7) { c.mgrCar.visible = true; drive(c.mgrCar, t, [[53.1, MCAR[0], MCAR[1], Math.PI]]); }
      else if (t >= 105.7 && t < 112) { c.mgrCar.visible = true; drive(c.mgrCar, t, [[105.7, MCAR[0], MCAR[1], Math.PI], [106.8, 12, 58], [108.6, 40, 80], [112, 140, 80]]); }
      else if (t >= 580) { c.mgrCar.visible = true; drive(c.mgrCar, t, [[580, MCAR[0], MCAR[1], Math.PI]]); }
      if (t < 53.1) { c.heroCar.visible = false; c.mgrCar.visible = true; drive(c.mgrCar, t, [[0, MCAR[0], MCAR[1], Math.PI]]); }
      for (const car of [c.heroCar, c.mgrCar]) for (const l of car.userData.lights) l.intensity = night ? 70 : 0;
    }
    // ── контровой на «госте»
    back.update(suit.group, camera, sh.backlight && suit.group.visible ? 1 : (inR(t, 500.3, 562.5) && suit.group.visible ? 0.6 : 0));
  }
  function scene_bg(set, t) {
    const bg = c.scene.background;
    if (set === 'out' || set === 'road') bg.set(t > 562 ? '#ffc896' : '#2a3f8f'); else bg.set(inR(t, BOOM, 562.5) ? '#3a1a4a' : '#1e2a6a');
    if (c.scene.fog && (set === 'out' || set === 'road') && t > 562) { c.scene.fog.color.set('#e0b48a'); c.scene.fog.density = 0.004; }
  }

  // ═══════════════════════════ СЛОИ (HUD) ═══════════════════════════
  const RULES = ['1/3 · ROOM 208 → “Fresh towels are on the way.”', '2/3 · 2:00 AM → don’t look in the elevator', '3/3 · Never give out Room 404'];
  const RULE_WIN = [[128.8, 135.7, 0], [140.5, 148.3, 1], [151.3, 158, 2], [189.8, 258.5, 0], [293.5, 394.2, 1], [449.3, 486.1, 2]];
  const BINDER = [[121, 128.8, 0], [135.7, 140.5, 1], [148.3, 151.3, 2], [215.4, 221.2, 0], [318.2, 320.2, 1]];
  const STAMPS = [[255.6, 259.2, 0, 'ok'], [394.6, 397.6, 1, 'ok'], [486.1, 488.8, 2, 'bad']];
  const RULE_TXT = ['Room 208 calls → “Fresh towels are on the way.” Never ask who it is.', 'At 2:00 AM the elevator comes down. Do not look inside.', 'Never let anyone check into Room 404.'];
  const CCTV = [[21.2, 24.2, 'CAM 03 · SECURITY DOOR'], [165.1, 168.9, 'CAM 01 · LOBBY'], [532.7, 536.2, 'CAM 01 · LOBBY'], [536.2, 539.7, 'CAM 02 · FLOOR 2 HALL'], [539.7, 552.8, 'CAM 03 · SECURITY DOOR']];
  const POST = (hi) => `<div class="post"><span class="tag">URGENT</span><h3>Night desk clerk needed — tonight only</h3>
    ${[['Shift', 'Midnight – 6 AM', 40.6], ['Hotel', 'Closed for renovations', 42.2], ['Guests', '0', 44.0], ['Pay', '$1,000 cash at sunrise', 45.1]].map(r => `<div class="row${hi >= r[2] && hi < r[2] + 2.9 ? ' on' : ''}"><span>${r[0]}</span><span>${r[1]}</span></div>`).join('')}
    <div class="pay">$1,000</div></div>`;
  function phoneHTML(t) {
    if (inR(t, 8.1, 13.3)) { const y = -((t - 8.1) * 46); return `<div class="bar">Local Jobs<small>Pinewood County · 24 new</small></div><div style="transform:translateY(${y}vh)">${'<div class="msg"><b>Warehouse loader</b>Day shift · $16/h</div><div class="msg"><b>Dog walker</b>Weekends · $12/h</div>'.repeat(1)}${POST(0)}<div class="msg"><b>Barista</b>Mornings · $14/h</div><div class="msg"><b>Delivery driver</b>Own car · $18/h</div><div class="msg"><b>Cashier</b>Evenings · $15/h</div></div>`; }
    if (inR(t, 31, 34.4)) return `<div class="bar">Lock screen<small>Thursday · 5:54 PM</small></div><div class="notif"><b>LANDLORD · now</b>Rent is due in 3 days. $950. No more extensions.</div><div class="notif"><b>AUTO REPAIR</b>Estimate: $1,240 (transmission)</div>`;
    if (inR(t, 34.4, 48)) return `<div class="bar">Local Jobs<small>posted 12 min ago</small></div>${POST(t)}`;
    if (inR(t, 50.6, 53.1)) return `<div class="pod" style="padding-top:22%"><div class="art" style="background:linear-gradient(135deg,#ff3d3d,#ffb03d)"></div>▶ Funny cats compilation #47<div class="bar2"><i style="width:${(t - 50.6) * 30}%"></i></div></div>`;
    if (inR(t, 174.3, 177.7) || inR(t, 194.6, 196.8)) { const paused = t >= 194.6; return `<div class="pod"><div class="art"></div>${paused ? '❚❚ Paused' : '▶ Late Night Talk · ep. 112'}<div class="bar2"><i style="width:${paused ? 38 : 30 + (t - 174.3) * 2}%"></i></div></div>`; }
    return '';
  }
  const SPR = (t, t0) => FX.spring(t, t0, { damping: 12, stiffness: 180 });
  const flashRed = (t, a, b) => inR(t, a, b) ? 0.5 + 0.5 * Math.sin((t - a) * 9) : 0;
  function overlay(t) {
    // часы
    const clockOn = inR(t, 53.1, 645) && !CCTV.some(x => inR(t, x[0], x[1])) && !inR(t, 121, 128.8) && !BINDER.some(x => inR(t, x[0], x[1]));
    show(ui.clock, clockOn);
    if (clockOn) { setHTML(ui.clockV, fmt(minutesAt(t))); ui.clock.classList.toggle('red', inR(t, 285.8, 397.7) || inR(t, 483.8, 562.5)); }
    // правило n/3
    const rw = RULE_WIN.find(x => inR(t, x[0], x[1]));
    show(ui.rule, !!rw && !CCTV.some(x => inR(t, x[0], x[1])));
    if (rw) setHTML(ui.rule, `<b>RULE</b>${RULES[rw[2]]}`);
    // папка
    const bd = BINDER.find(x => inR(t, x[0], x[1]));
    show(ui.binder, !!bd);
    if (bd) {
      const a = SPR(t, bd[0]), z = pr(t, bd[1] - 0.25, bd[1]);
      ui.binder.style.transform = `translateY(${(1 - a) * 60 + z * 80}%) rotate(${(1 - a) * -6 - 1}deg)`;
      ui.binder.style.opacity = 1 - z;
      ui.binderP.forEach((p, i) => { p.classList.toggle('hl', i === bd[2] && bd[0] >= 124 || (bd[0] < 124 && t >= 124.5 && i === 0)); p.classList.toggle('dim', bd[0] >= 124 ? i !== bd[2] : false); });
    }
    // телефон
    const ph = phoneHTML(t);
    show(ui.phone, !!ph);
    if (ph) { setHTML(ui.phoneScr, ph); const a = SPR(t, [8.1, 31, 34.4, 50.6, 174.3, 194.6].filter(x => x <= t).pop() || 0); ui.phone.style.transform = `translateY(${(1 - a) * 30}%)`; }
    // заголовки
    let title = '', card = '';
    if (inR(t, 0.4, 7.2)) title = `<span class="y">$1,000</span><small>for one night at an empty hotel</small>`;
    if (inR(t, 7.2, 8.1)) title = `<span class="r">WALK AWAY.</span>`;
    if (inR(t, 27.2, 29.2)) card = '6 HOURS EARLIER';
    if (inR(t, 389.4, 392.7)) card = `<span style="font-family:'JetBrains Mono';color:#ff5a4d">00:${t < 391 ? pad(Math.min(10, Math.floor(t - 379.4))) : pad(Math.min(20, 10 + Math.floor((t - 391) * 6)))}</span>`;
    if (inR(t, 556, 562.5)) card = `<span style="font-family:'JetBrains Mono';font-size:.7em">${fmt(minutesAt(t))}</span>`;
    if (inR(t, 645.2, END)) title = `KEEP<br><span class="r">SCROLLING.</span><small>if you ever see this job listing</small>`;
    show(ui.title, !!title); if (title) { setHTML(ui.title, title); const a = SPR(t, inR(t, 7.2, 8.1) ? 7.2 : inR(t, 645.2, END) ? 645.2 : 0.4); ui.title.style.transform = `translateY(-50%) scale(${0.6 + 0.4 * a})`; ui.title.style.opacity = Math.min(1, a * 1.5) * (inR(t, 0.4, 7.2) ? 1 - pr(t, 6.8, 7.2) : 1); }
    show(ui.card, !!card); if (card) setHTML(ui.card, card);
    // CCTV
    const cam = CCTV.find(x => inR(t, x[0], x[1]));
    show(ui.cctv, !!cam);
    if (cam) { setHTML(ui.cctvCam, cam[2]); const x = hm(minutesAt(t > 500 || t < 30 ? t : t)); setHTML(ui.cctvTs, `${x.h12}:${x.mm}:${pad(Math.floor((t * 7) % 60))} ${x.ap}<small>PINEWOOD · NIGHT</small>`); ui.cctvRec.style.visibility = Math.floor(t * 1.6) % 2 ? 'hidden' : 'visible'; }
    show(ui.nosig, false);
    // штамп
    const sp = STAMPS.find(x => inR(t, x[0], x[1]));
    show(ui.stamp, !!sp);
    if (sp) {
      setHTML(ui.stampB, `RULE ${sp[2] + 1}/3`); setHTML(ui.stampTxt, RULE_TXT[sp[2]]);
      setHTML(ui.stampSeal, sp[3] === 'ok' ? 'SURVIVED ✓' : 'BROKEN ✗');
      ui.stampSeal.classList.toggle('ok', sp[3] === 'ok'); ui.stampSeal.classList.toggle('bad', sp[3] !== 'ok');
      const a = pr(t, sp[0], sp[0] + 0.35, ease.out), z = pr(t, sp[1] - 0.3, sp[1]);
      ui.stamp.style.transform = `translateX(${(1 - a) * 120 + z * 120}%) rotate(2deg)`;
      const sl = pr(t, sp[0] + 0.55, sp[0] + 0.75, ease.in);
      ui.stampSeal.style.opacity = sl > 0 ? 1 : 0; ui.stampSeal.style.transform = `rotate(-12deg) scale(${lerp(2.4, 1, sl)})`;
    }
    // вспышки и затемнения
    let flash = 0, tint = 0, red = 0;
    flash = Math.max(FX.pulse(t, BOOM, 0.35, { attack: 0.02, release: 0.8 }), 0.5 * FX.pulse(t, 255.1, 0.2), 0.6 * FX.pulse(t, 519.6, 0.15));
    if (inR(t, 27.2, 27.6)) tint = 1 - pr(t, 27.2, 27.6);
    if (inR(t, 13.1, 13.4)) tint = 1;
    if (inR(t, 651, END)) tint = pr(t, 651, END);
    red = Math.max(0.6 * flashRed(t, 380.5, 387.3), inR(t, 490.5, 500.3) ? 0.35 + 0.25 * Math.sin(t * 5) : 0, inR(t, 504.8, 528) ? 0.25 : 0, inR(t, 13.3, 27.2) ? 0.3 : 0);
    ui.flash.style.opacity = flash; ui.tint.style.opacity = tint; ui.red.style.opacity = red;
  }

  // ═══════════════════════════ ПОСТ-ЭФФЕКТЫ ═══════════════════════════
  const GLITCH = [[13.2, 0.4, 1], [21.2, 0.3, 0.7], [27.1, 0.4, 0.8], [203, 0.35, 0.6], [240.4, 0.4, 0.6], [255.1, 0.3, 0.6], [314.1, 0.3, 0.5], [363.7, 0.4, 0.8],
    [380.5, 0.6, 1], [384.9, 0.5, 0.9], [482.2, 0.35, 0.7], [490.5, 0.6, 1], [500.3, 0.8, 1], [524.6, 0.3, 0.6], [539.7, 0.4, 0.6], [544.2, 0.5, 0.9], [625.9, 0.3, 0.4], [645.2, 0.4, 0.6]];
  const WHIPS = [[27.2, 1], [53.1, -1], [69.5, 1], [189.8, -1], [277.6, 1], [397.7, -1], [562.5, 1], [610.6, -1]];
  const PUNCH = [7.2, 203, 255.1, 293.5, 314.1, 363.7, 384.9, 482.2, 490.5, 500.3, 519.6, 524.6, 544.2, 635.2];
  const HITS = [[189.8, 0.6], [255.1, 1], [500.3, 1.4], [510.8, 1], [519.6, 1.2], [524.6, 1.4]];
  // флешфорвард и вспышки-воспоминания: [t0, t1, мир-откуда, стиль]
  const FLASH = [[13.3, 18.8, 556.4, null], [18.8, 21.2, 530.2, null], [21.2, 24.2, 545.5, null], [24.2, 27.2, 553.2, null],
    [439.4, 440.3, 367, 'bw'], [440.3, 441.0, 370.5, 'bw'], [483.9, 484.6, 152, 'sepia']];
  const remap = (t) => { const f = FLASH.find(f => inR(t, f[0], f[1])); return f ? f[2] + (t - f[0]) : t; };
  const camFx = (t) => {
    let e = 0; for (const p0 of PUNCH) if (t >= p0 && t < p0 + 0.7) e = Math.max(e, Math.min(1, (t - p0) / 0.05) * Math.pow(1 - (t - p0) / 0.7, 2));
    return { fov: 1 - 0.12 * e, hits: HITS, shakeOpt: { dur: 0.6, amp: 0.28 } };
  };
  function fx(t, sh) {
    const tw = remap(t);
    const M = FX.moodAt(tw, MOOD, { fade: 2.5 });
    const o = { grain: 0.04, ...M.post };
    if (sh && sh.set === 'out' && tw > 562) Object.assign(o, FX.MOODS.dawn.post);
    if (CCTV.some(x => inR(t, x[0], x[1]))) { o.cctv = 1; o.vignette = 0.5; }
    let g = 0; for (const [a, d, amp] of GLITCH) g = Math.max(g, amp * FX.pulse(t, a, d, { attack: 0.03, release: 0.6 }));
    const fl = FLASH.find(f => inR(t, f[0], f[1]));
    for (const f of FLASH) if (f[3]) g = Math.max(g, 0.5 * (FX.pulse(t, f[0] - 0.06, 0.14) + FX.pulse(t, f[1] - 0.08, 0.14)));
    if (fl && fl[3]) { o[fl[3]] = 1; o.vignette = 0.75; o.grain = 0.08; }
    if (inR(t, 225.9, 238)) g = Math.max(g, 0.12 + 0.08 * Math.sin(t * 13));
    o.glitch = g;
    for (const [w, dir] of WHIPS) { const d = Math.abs(t - w); if (d < 0.2) o.whip = dir * (1 - d / 0.2); }
    if (inR(t, 48, 53.1)) { o.sat = 1.3; o.temp = 0.35; o.bloom = 1.2; o.vignette = 0.7; }       // мечта — тёплая и «сладкая»
    if (inR(tw, 500.3, 562.5)) { o.temp = 0.25; o.sat = 0.9; }
    if (inR(t, 500.3, 500.9)) o.exposure = 1.8;
    return o;
  }

  // ═══════════════════════════ ЗВУК ═══════════════════════════
  BED('wind', 0, 13.3, 1.2); BED('rain', 0, 13.3, 1.4); BED('tense', 0, 13.3, 0.8);
  BED('hum', 13.3, 27.2, 1); BED('heart', 13.3, 27.2, 0.8);
  BED('rain', 27.2, 48, 1.2); BED('wind', 27.2, 48, 0.8); BED('pad', 48, 53.1, 0.9);
  BED('rain', 53.1, 69.5, 1.6); BED('buzz', 59.1, 64.3, 1.2);
  BED('rain', 69.5, 189.8, 0.45); BED('room', 69.5, 189.8, 0.8); BED('pad', 177.7, 189.8, 0.6);
  BED('rain', 189.8, 562.5, 0.4); BED('tense', 189.8, 293.5, 0.8); BED('breath', 229.7, 238, 1.3);
  BED('elevator', 298, 320.2, 1.2); BED('heart', 302.5, 314.1, 1); BED('tense', 314.1, 397.7, 1.1); BED('cold', 323.5, 394.2, 1);
  BED('tense', 397.7, 500.3, 0.7); BED('heart', 483.8, 500.3, 1.2); BED('alarm', 504.8, 562.5, 0.7); BED('heart', 528, 556, 0.9); BED('hum', 528.1, 562.5, 1);
  BED('morning', 562.5, 610.6, 1); BED('room', 576.6, 608, 0.6); BED('wind', 608, 652, 0.6); BED('pad', 622.5, 645.2, 0.8); BED('tense', 625.9, 645.2, 0.9); BED('pad', 645.2, END, 1);
  S(7.2, 'hit', 0.9); S(13.2, 'glitch', 0.8); S(21.2, 'cctv', 0.8);
  for (let k = 0; k < 6; k++) S(14 + k * 2.1, 'knob', 0.5);
  S(27.1, 'rewind', 0.8); S(29.4, 'thud', 0.6); S(31.1, 'phone_ping', 0.9); S(34.6, 'swipe', 0.6); for (const tt of [40.6, 42.2, 44, 45.1]) S(tt, 'ping', 0.4);
  S(48, 'whoosh', 0.5); S(53.1, 'car_arrive', 1); S(59.4, 'door', 0.7); for (let k = 0; k < 12; k++) S(64.6 + k * 0.38, 'squelch', 0.5);
  S(67.8, 'door', 0.8); S(69.4, 'door', 0.5); S(72.2, 'riser', 0.3);
  S(86.6, 'thud', 0.8); S(87, 'rattle', 0.6); S(103.6, 'door', 0.8); for (let k = 0; k < 6; k++) S(104 + k * 0.28, 'squelch', 0.5); S(105.6, 'door', 0.7); S(105.9, 'car_go', 1);
  for (let k = 0; k < 8; k++) S(114.3 + k * 0.48, 'step_in', 0.5);
  S(119, 'paper', 0.8); S(124.5, 'stick', 0.4); S(135.7, 'stick', 0.4); S(148.3, 'stick', 0.4); S(154.8, 'stinger', 0.5);
  S(165.1, 'cctv', 0.6); S(172.3, 'paper', 0.7); S(174.4, 'pop', 0.6); S(187.3, 'tick', 0.6);
  for (const tt of [189.8, 192.0, 211.9, 214.0]) S(tt, 'ring', 1);
  S(194.6, 'beep', 0.6); S(203, 'stinger', 0.8); S(222.7, 'receiver', 0.9); S(225.9, 'static', 0.9); S(238.2, 'whisper', 0.5); S(240.4, 'stinger', 0.5);
  S(255.1, 'slam', 1.2); S(255.2, 'rattle', 0.7); sfx.push({ t: 258.5, type: 'silence', dur: 3.6 });
  for (let k = 0; k < 11; k++) S(265.9 + k * 0.34, 'run_upstairs', 0.9); S(271.3, 'silence', 1, { dur: 2.5 });
  S(277.7, 'beep', 0.5); S(279.2, 'paper', 0.6); S(281.9, 'creak', 0.6); S(284.2, 'creak', 0.5);
  for (const tt of [288.6, 291.1]) S(tt, 'tick', 0.7); S(293.5, 'hit', 0.9); S(295.4, 'flicker', 0.9); S(296.6, 'flicker', 0.7);
  for (const tt of [302.5, 307.9, 309.2, 310.2, 310.9, 312.2]) S(tt, 'tick', 0.8);
  S(314.1, 'ding', 1.1); S(320.2, 'elev_door', 1); S(323.5, 'whoosh', 0.8); S(329.7, 'drag', 1); S(334.5, 'riser', 0.4);
  S(363.7, 'stinger', 1); S(365.6, 'hit', 0.7); S(380.5, 'growl', 1.1); S(384.9, 'hit', 1);
  for (let k = 0; k < 4; k++) S(376.2 + k * 2.1, 'thud', 0.5);
  S(392.7, 'ding', 1.1); S(394.2, 'elev_door', 0.9); S(394.8, 'stamp', 0.8);
  S(397.7, 'rewind', 0.5); S(405.3, 'door_slow', 1); S(405.4, 'whoosh', 0.8); for (let k = 0; k < 6; k++) S(410.8 + k * 0.5, 'squelch', 0.5); for (let k = 0; k < 8; k++) S(416 + k * 0.7, 'drip', 0.3);
  for (let k = 0; k < 4; k++) S(427.4 + k * 0.5, 'squelch', 0.4); S(430.6, 'paper', 0.4); S(439.4, 'glitch', 0.5); S(449.4, 'beep', 0.5); S(455.8, 'rattle', 0.5); S(458.3, 'stick', 0.5);
  S(471.1, 'riser', 0.5); S(482.2, 'stinger', 1); S(484, 'glitch', 0.5); S(486.3, 'stamp', 1); S(490.5, 'hit', 1); S(494.2, 'whisper', 0.6);
  S(500.3, 'shatter', 1.3); S(500.35, 'zap', 1); S(501.2, 'shatter', 0.8); S(504.8, 'flicker', 0.8); S(505, 'thud', 0.7);
  S(510.8, 'whoosh', 1); S(512.6, 'crash', 1); S(515.3, 'hit', 0.8); for (let k = 0; k < 4; k++) S(517.9 + k * 0.35, 'step_in', 0.7);
  S(519.6, 'slam', 1.3); S(523.2, 'deadbolt', 1.1); S(524.6, 'slam', 1.5); S(524.7, 'rattle', 1);
  S(532.7, 'cctv', 0.6); S(536.2, 'cctv', 0.6); S(539.7, 'cctv', 0.6); S(544.2, 'stinger', 0.9);
  for (let k = 0; k < 7; k++) S(552.8 + k * 1.4, 'knob', 0.7);
  S(562.5, 'silence', 1, { dur: 2.5 }); S(566.2, 'riser', 0.4); S(574.2, 'deadbolt', 0.8); S(575.7, 'door_slow', 0.7);
  S(587.2, 'door', 0.6); S(587.3, 'bell', 0.5); S(606.9, 'paper', 0.6); S(608.6, 'door', 0.7); S(610.4, 'engine', 1.1);
  S(613.4, 'whoosh', 0.5); S(622.5, 'riser', 0.6); S(625.9, 'curtain', 0.8); S(628.7, 'stinger', 1); S(635.2, 'hit', 0.8); S(643, 'engine', 1.2); S(645.2, 'hit', 0.8);

  // ═══════════════════════════ СУБТИТРЫ ═══════════════════════════
  const DNG = /^(never|don'?t|do|not|no|walk|away|locked|gray|suit|doorknob|static|breathing|cold|froze|dead|silence|footsteps|barefoot|legs|black|pitch|human|growl|look|blood|ice|broken|broke|exploded|sparks|lunged|slammed|emergency|empty|kid|crying|mister|404|208|invitation|finally|boarded)/i;
  const HOT = /^(\$|\d|thousand|grand|cash|rule|rules|one|two|three|ten|twenty|am|pm|midnight|sunrise|6)/i;
  const subCache = new Map();
  function colorSubs(text) {
    if (subCache.has(text)) return subCache.get(text);
    const outS = text.split(/(\s+)/).map(w => {
      const bare = w.replace(/^["“(—–-]+/, '');
      if (!bare.trim()) return w;
      if (DNG.test(bare)) return `<span class="dng">${w}</span>`;
      if (HOT.test(bare)) return `<span class="hot">${w}</span>`;
      return w;
    }).join('');
    subCache.set(text, outS); return outS;
  }
  const noSubs = [[0.4, 8.1], [27.2, 29.2], [645.2, END]];
  // ключевой свет на объекте плана: цвет и сила по настроению
  function faceKey(t, sh) {
    if (!sh || sh.cctv || sh.set === 'out' || sh.set === 'road') return { k: sh && (sh.set === 'out' || sh.set === 'road') && sh.focus ? 4 : 0, color: '#cfd8ff' };
    if (inR(t, 500.3, 562.5)) return { k: 4, color: '#ff6a5a' };
    if (t > 562.5) return { k: 4, color: '#ffd2a0' };
    if (inR(t, 293.5, 397.7)) return { k: 4.5, color: '#b8c8ff' };
    return { k: 5, color: '#ffe2c0' };
  }
  // fill/rim на каждом персонаже (story.js): тёплый фронтальный + яркий контровой; в аварийном свете — розово-красный
  function charLight(t, sh) {
    if (inR(t, BOOM, 562.5)) return { fill: 3.5, rim: 11, fillColor: '#ffc0a8', rimColor: '#ff7a9a' };
    if (t > 562.5) return { fill: 3, rim: 8, fillColor: '#ffe0b8', rimColor: '#fff0d0' };
    return { fill: 2.5, rim: 10, fillColor: '#ffe2bf', rimColor: '#b8d0ff' };
  }
  return { duration: END, sfx, world, overlay, noSubs, fx, remap, camFx, colorSubs, faceKey, charLight };
}
