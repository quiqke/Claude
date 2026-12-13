// script.js — режиссура «Ночной смены». Время t — секунды озвучки (voice/narration.wav, 625 с).
// Каждый персонаж — набор сегментов seg(char, t0, t1, fn); камера — планы shot(t0, t1, from, to); мир — world(t); слои — overlay(t).
import * as RIG from './roblox_rig.js';
const { ease, progress: pr, lerp, clamp, poseOf, applyPose, blendPose } = RIG;

export function buildStory(c) {
  const { THREE, seg, place, shot, hero, manager, redcap, rain, friends, store, out, car, ui, setHTML, show, lightMode } = c;
  const sfx = [];
  const S = (t, type, gain = 1, extra = {}) => sfx.push({ t: +t.toFixed(3), type, gain, ...extra });
  const END = 627;

  // ── Хелперы движения
  const angTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
  /** Идти по ключам [[t, x, z], …]; между ключами — ходьба лицом по ходу, на остановках — idle (ry — куда смотреть). */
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
  const faceAuto = (ch, t, base, phase = 0) => ch.setFace(RIG.blinkAt(t, 3.7, phase) ? 'blink' : base);
  const W = (t0, t1, keys, fn) => fn; // (для читаемости)
  // поза «сидит на корточках под прилавком» + руки у рта
  function crouchPose(ch, t, { mouth = 0, tremble = 0.6 } = {}) {
    const P = poseOf('crouch', t, { tremble });
    if (mouth > 0) { const M = poseOf('coverMouth', t, { tremble }); for (const k of ['shL', 'shR']) for (let i = 0; i < 3; i++) P[k][i] = lerp(P[k][i], M[k][i] + (i === 0 ? 0.35 : i === 2 ? (k === 'shL' ? 0.3 : -0.3) : 0), mouth); P.neck[0] = lerp(P.neck[0], 0.1, mouth); }
    applyPose(ch, P);
  }

  // ── Ключевые позиции
  const HERO_REG = [-8, -0.2];          // за кассой
  const CUST = [-8, 4.3];               // покупатель у кассы
  const DOOR_IN = [4.75, 8.4], DOOR_OUT = [4.75, 13];
  const HIDE = [-10.4, 2.9], HIDE_RY = Math.PI - 0.35;   // под прилавком: спиной к передней панели, лицом в проход
  // стул за кассой
  const stool = new THREE.Group(); stool.position.set(-8.3, 0, -0.75); c.scene.add(stool);
  { const m = new THREE.MeshStandardMaterial({ color: '#3a3f48', roughness: .5 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.2, 20), new THREE.MeshStandardMaterial({ color: '#B3262A' })); top.position.y = 1.05; stool.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 8), m); leg.position.y = 0.5; stool.add(leg);
    stool.traverse(o => { if (o.isMesh) { o.castShadow = true; } }); }
  // брошенная жилетка на полу (финал)
  const vestFloor = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.3), new THREE.MeshStandardMaterial({ color: '#2FA24B' }));
  vestFloor.position.set(2.5, 0.07, 5.6); vestFloor.rotation.y = 0.5; c.scene.add(vestFloor);
  // лучи рассвета (полупрозрачные клинья от окна)
  const beams = new THREE.Group(); c.scene.add(beams);
  const beamM = new THREE.MeshBasicMaterial({ color: '#FFC27A', transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 16), beamM); b.position.set(-11 + i * 3.4, 4, 4); b.rotation.set(-1.05, 0.25, 0); beams.add(b); }
  // мокрые следы дождевика: от двери к кассе
  const trail = [];
  for (let i = 0; i < 10; i++) trail.push([lerp(DOOR_IN[0], CUST[0] + 0.6, i / 9) + Math.sin(i * 1.7) * 0.25, lerp(DOOR_IN[1], CUST[1] + 0.4, i / 9)]);

  // ═══════════════════════════ ПЕРСОНАЖИ ═══════════════════════════
  // ── ГЕРОЙ
  hero.parts.headphones.visible = false;
  // 0–5.9: превью-кадр (флешфорвард): под прилавком
  seg(hero, 0, 5.9, t => { place(hero, HIDE[0], 0, HIDE[1], HIDE_RY); crouchPose(hero, t, { tremble: 1 }); hero.setFace('terrified'); hero.hold(c.heroCan, 'R'); hero.parts.vest.visible = true; });
  // 11.5–22: под прилавком, банка тушёнки, стучат зубы
  seg(hero, 11.5, 22.05, t => { place(hero, HIDE[0], 0, HIDE[1], HIDE_RY); crouchPose(hero, t, { tremble: t > 19 ? 1.6 : 1 }); hero.setFace(t > 19.5 && Math.sin(t * 40) > 0 ? 'closed' : 'terrified'); hero.hold(c.heroCan, 'R'); hero.parts.vest.visible = true; });
  // 22–38.6: комната
  seg(hero, 22.05, 38.6, t => {
    hero.parts.vest.visible = false;
    place(hero, -300 - 6.2, 1.05, -2.0, 0.35);
    applyPose(hero, poseOf('relax', t)); hero.hold(c.heroPhone, 'R');
    hero.setFace(t < 33 ? (RIG.blinkAt(t) ? 'blink' : 'sad') : t < 35.6 ? 'surprised' : 'happy');
  });
  // 38.6–49.3: идёт к магазину (улица)
  seg(hero, 38.6, 49.4, t => {
    hero.parts.vest.visible = false;
    path(hero, t, [[38.6, -30, 32.2], [44.2, -6, 32.2], [47.8, 3.5, 16], [49.4, DOOR_OUT[0], 11.5]], { speed: 1 });
    faceAuto(hero, t, 'neutral');
  });
  // 49.4–79: внутри, с менеджером
  seg(hero, 49.4, 79, t => {
    hero.parts.vest.visible = t >= 57.4;
    path(hero, t, [[49.4, 4.75, 10.5], [51.6, 3.2, 6.6], [62.3, 3.2, 6.6, angTo(3.2, 6.6, -3, 4.5)], [64, 2.6, 6.2], [79, 2.6, 6.2]],
      { ry: angTo(3.2, 6.6, -3, 4.5) });
    if (t >= 64) { hero.group.rotation.y = lerp(angTo(3.2, 6.6, -3, 4.5), angTo(2.6, 6.2, 4.75, 10), pr(t, 64, 65)); }
    if (t >= 56.8 && t < 61.5) hero.animate('give', t);
    if (t >= 59 && t < 79) hero.hold(c.sticky, 'R');
    if (t >= 64 && t < 79) applyPose(hero, poseOf('phone', t));   // держит стикер перед собой
    faceAuto(hero, t, t < 66 ? 'neutral' : t < 74 ? 'surprised' : 'sad', 0.4);
  });
  // 79–135: за кассой (стикер, наушники, телефон)
  seg(hero, 79, 143.7, t => {
    hero.parts.vest.visible = true;
    if (t < 86.8) {
      path(hero, t, [[79, 2.6, 6.2], [81.6, 2.6, 6.2], [84.6, -3, 4.6], [86.8, -3.2, -0.2]], { ry: 0 });
      if (t < 81.6) hero.animate('lookAround', t);
      faceAuto(hero, t, 'neutral');
      return;
    }
    if (t < 132.4) {
      // встал за кассу, крутит стикер
      path(hero, t, [[86.8, -3.2, -0.2], [88.4, HERO_REG[0], HERO_REG[1]], [132.4, HERO_REG[0], HERO_REG[1], 0]], { ry: 0 });
      if (t >= 88.4) applyPose(hero, poseOf('phone', t));
      if (t >= 121.5 && t < 123.2) applyPose(hero, blendPose(poseOf('phone', t), poseOf('reach', t), pr(t, 121.5, 122.2) - pr(t, 122.6, 123.2)));
      if (t < 122.3) hero.hold(c.sticky, 'R');
      hero.setFace(t < 120 ? (RIG.blinkAt(t) ? 'blink' : 'neutral') : 'smirk');
      return;
    }
    // наушники, сел на стул, листает ленту, кивает под музыку
    hero.parts.headphones.visible = true;
    place(hero, -8.3, 0, -0.65, 0);
    const P = blendPose(poseOf('relax', t), poseOf('headbob', t, { speed: 0.9 }), t > 135 ? 0.35 : 0);
    applyPose(hero, P); hero.hold(c.heroPhone, 'R');
    hero.setFace(t > 135 ? 'happy' : 'smile');
  });
  // 143.7–250: красная кепка
  seg(hero, 143.7, 250.5, t => {
    hero.parts.vest.visible = true; hero.parts.headphones.visible = true;
    // снял один наушник
    const hp = hero.parts.headphones; hp.rotation.z = t > 147.6 ? 0.55 : 0; hp.position.x = t > 147.6 ? -0.25 : 0;
    if (t < 190) {
      // сидит → встаёт к кассе (на 177.9 «я напрягся»)
      if (t < 178) {
        place(hero, -8.3, 0, -0.65, 0);
        applyPose(hero, blendPose(poseOf('relax', t), poseOf('sit', t), pr(t, 146.3, 147.3)));
        if (t >= 146.3) { hero.look(t > 156 ? lerp(0, 0.9, pr(t, 156, 158)) : 0.4, -0.2); }
        if (t < 147.5) hero.hold(c.heroPhone, 'R');
        hero.setFace(t < 146.3 ? 'happy' : t < 149 ? 'neutral' : 'scared');
      } else {
        place(hero, lerp(-8.3, HERO_REG[0], pr(t, 178, 179.2)), 0, lerp(-0.65, HERO_REG[1], pr(t, 178, 179.2)), 0);
        RIG.transition(hero, t, 178, 179.2, 'sit', ['idle', { tremble: 0.5 }]);
        hero.look(t < 181.5 ? 0.8 * (1 - pr(t, 179.5, 181.5)) : 0, 0);
        hero.setFace('scared');
      }
      return;
    }
    place(hero, HERO_REG[0], 0, HERO_REG[1], 0);
    if (t < 211.3) { applyPose(hero, poseOf('scan', t, { tremble: t > 196 ? 1 : 0.3 })); hero.setFace(t > 197.5 ? 'terrified' : 'scared'); return; }
    if (t < 221.3) { applyPose(hero, poseOf(t < 216.7 ? 'scan' : 'give', t, { tremble: 0.8 })); hero.look(0, 0.35); hero.setFace('terrified'); if (t >= 217.5) hero.hold(c.money, 'R'); return; }
    if (t < 229.6) { applyPose(hero, poseOf('idle', t, { tremble: 1 })); hero.look(0, 0.55); hero.setFace(t < 223 ? 'neutral' : 'closed'); hero.say(t >= 221.38 && t < 222.96 ? 'Хорошего вечера…' : null); return; }
    if (t < 242) { applyPose(hero, poseOf('idle', t, { tremble: 0.7 })); hero.look(0, lerp(0.55, 0, pr(t, 236, 238))); hero.setFace(t < 238 ? 'scared' : 'surprised'); return; }
    // выдохнул, смотрит на стикер
    applyPose(hero, poseOf('idle', t)); hero.look(lerp(0, 0.45, pr(t, 242.5, 243.5)), 0.25);
    hero.setFace(t < 245 ? 'neutral' : 'sad');
  });
  // 250.5–368: стук из холодильной камеры
  seg(hero, 250.5, 368, t => {
    hero.parts.vest.visible = true;
    const hp = hero.parts.headphones; hp.rotation.z = 0.55; hp.position.x = -0.25; hp.visible = t < 252.3;
    if (t < 296.8) {
      place(hero, -8.3, 0, -0.65, 0);
      if (t < 275) { applyPose(hero, poseOf('sit', t)); hero.look(t > 259.9 ? 0.9 * pr(t, 260, 261.2) : 0, 0); }
      else { RIG.transition(hero, t, 275, 276, 'sit', ['idle', { tremble: 0.6 }]); place(hero, lerp(-8.3, -7.9, pr(t, 275, 276)), 0, lerp(-0.65, -0.3, pr(t, 275, 276)), lerp(0, 0.6, pr(t, 275, 276))); hero.look(0.5, 0); }
      hero.setFace(t < 258.9 ? (RIG.blinkAt(t) ? 'blink' : 'neutral') : t < 266 ? 'surprised' : 'scared');
      if (t > 281.5) hero.setFace('surprised');
      if (t > 294.2) hero.setFace('terrified');
      return;
    }
    // выходит из-за кассы и идёт к подсобке
    const keys = [[296.8, -7.6, -0.3], [301.5, -2.5, -0.4], [303.5, 2.2, -0.5], [306.5, 2.2, -0.5, angTo(2.2, -0.5, 8, -9)], [311.8, 8.6, -1.2], [313.4, 9.2, -6.9, Math.PI]];
    if (t < 315.5) {
      path(hero, t, keys, { ry: Math.PI });
      if (t >= 313.4) { applyPose(hero, blendPose(poseOf('idle', t), poseOf('reach', t), pr(t, 313.4, 314.6))); }
      hero.setFace(t < 303.5 ? 'scared' : t < 306.5 ? 'neutral' : 'scared');
      return;
    }
    if (t < 330.6) {
      place(hero, 9.2, 0, -6.9, Math.PI);
      applyPose(hero, blendPose(poseOf('reach', t), poseOf('idle', t), pr(t, 316, 317)));
      hero.look(t > 316.5 ? lerp(0, 1.25, pr(t, 316.5, 318)) : 0, 0);
      hero.group.rotation.y = Math.PI + (t > 317 ? lerp(0, 0.7, pr(t, 317, 318.3)) : 0);
      hero.setFace(t < 319 ? 'neutral' : t < 326 ? 'surprised' : 'terrified');
      return;
    }
    if (t < 355.5) {
      // пятится назад (лицом к двери)
      const p = pr(t, 330.6, 334.6, ease.inOut);
      place(hero, lerp(9.2, 8.6, p), 0, lerp(-6.9, -2.2, p), Math.PI);
      applyPose(hero, t < 334.6 ? poseOf('walk', t, { speed: -0.6 }) : poseOf('idle', t, { tremble: 0.8 }));
      hero.setFace(t < 351.9 ? 'terrified' : 'terrified');
      return;
    }
    // бежит к кассе
    if (t < 358.5) { path(hero, t, [[355.5, 8.6, -2.2], [356.6, 3, 0], [357.6, -3, 0], [358.5, HERO_REG[0] - 0.6, HERO_REG[1], 0]], { anim: 'run', idle: 'idle' }); hero.setFace('terrified'); return; }
    place(hero, HERO_REG[0] - 0.6, 0, HERO_REG[1], 0);
    applyPose(hero, poseOf('scan', t, { tremble: 1.2 })); hero.look(0, -0.3);
    hero.setFace(Math.sin(t * 2.5) > 0.9 ? 'closed' : 'terrified');
  });
  // 368–498.5: дверь заперта, 3:33, дождевик
  seg(hero, 368, 498.6, t => {
    hero.parts.vest.visible = true; hero.parts.headphones.visible = false;
    if (t < 384) {
      // к двери, дёрнул ручку, назад
      const keys = [[364.6, HERO_REG[0] - 0.6, HERO_REG[1]], [366.5, -3, 0], [369.2, 4.2, 7.9, 0.15], [377.5, 4.2, 7.9, 0.15], [381.5, -3, 0.2], [383.5, HERO_REG[0] - 0.6, HERO_REG[1], 0]];
      path(hero, t, keys, { anim: t > 377 ? 'run' : 'walk', ry: 0.15 });
      if (t >= 369.2 && t < 377.5) {
        const jerk = Math.max(0, Math.sin((t - 370.4) * 18)) * (t > 370.4 && t < 372.4 ? 1 : 0);
        applyPose(hero, blendPose(poseOf('reach', t), poseOf('reach', t), 0)); hero.joints.root.position.z = -jerk * 0.25;
      }
      hero.setFace(t < 372.3 ? 'scared' : 'terrified');
      return;
    }
    place(hero, HERO_REG[0] - 0.6, 0, HERO_REG[1], 0);
    if (t < 384.3 + 3) { applyPose(hero, poseOf('give', t)); hero.hold(c.heroPhone, 'R'); hero.setFace('scared'); return; }   // кладёт телефон
    if (t < 447.5) {
      applyPose(hero, poseOf('idle', t, { tremble: t > 400 ? 1.2 : 0.6 }));
      if (t < 397) hero.look(0, 0.35);
      if (t > 408) hero.look(0, 0.1);
      hero.setFace(t < 390 ? 'scared' : t < 393.6 ? 'closed' : t < 400.4 ? 'scared' : 'terrified');
      if (t > 443) hero.setFace('surprised');
      return;
    }
    if (t < 490) {
      applyPose(hero, poseOf('idle', t, { tremble: t > 465 ? 1.6 : 0.3 }));
      hero.look(t > 452.3 && t < 466 ? -0.6 * pr(t, 452.3, 453) : 0, t > 452.3 && t < 466 ? 0.35 : 0);
      hero.setFace(t < 452.3 ? 'surprised' : 'terrified');
      return;
    }
    // хватает банку (разворот к полке), бросает в щиток, ныряет под кассу
    if (t < 496.6) {
      const turn = pr(t, 490, 491.2);
      place(hero, HERO_REG[0] - 0.6, 0, HERO_REG[1], lerp(0, Math.PI, turn));
      if (t < 492.3) { applyPose(hero, blendPose(poseOf('idle', t), poseOf('hang', t), pr(t, 491, 492.2))); }
      else if (t < 494) { applyPose(hero, poseOf('idle', t)); hero.group.rotation.y = lerp(Math.PI, Math.PI - 0.75, pr(t, 492.6, 493.5)); hero.hold(c.heroCan, 'R'); }
      else { hero.group.rotation.y = Math.PI - 0.75; applyPose(hero, poseOf('throw', t, { t0: 494 })); if (t < 494.35) hero.hold(c.heroCan, 'R'); }
      if (t >= 492.3 && t < 494) hero.hold(c.heroCan, 'R');
      hero.setFace('angry');
      return;
    }
    // нырок под кассу
    const p = pr(t, 496.6, 497.6);
    place(hero, lerp(HERO_REG[0] - 0.6, HIDE[0], p), 0, lerp(HERO_REG[1], HIDE[1], p), lerp(Math.PI - 0.75, HIDE_RY, p));
    applyPose(hero, blendPose(poseOf('idle', t), poseOf('crouch', t, { tremble: 1 }), p));
    hero.setFace('terrified');
  });
  // 498.6–544.6: в темноте под прилавком → рассвет
  seg(hero, 498.6, 545.2, t => {
    hero.parts.vest.visible = true;
    place(hero, HIDE[0], 0, HIDE[1], HIDE_RY);
    const mouth = pr(t, 519.1, 520) * (1 - pr(t, 540, 541));
    crouchPose(hero, t, { mouth, tremble: t < 529 ? 1.4 : 0.3 });
    hero.setFace(t > 526.4 && t < 542.5 ? 'closed' : t > 542.5 ? 'scared' : 'terrified');
  });
  // 544.6–590: утро, менеджер, побег
  seg(hero, 545.2, 593, t => {
    if (t < 547.5) { place(hero, HIDE[0], 0, HIDE[1], HIDE_RY); RIG.transition(hero, t, 545.2, 546.6, 'crouch', 'lookAround'); hero.parts.vest.visible = true; hero.setFace('scared'); return; }
    hero.parts.vest.visible = t < 581;
    const keys = [[547.5, HIDE[0], HIDE[1] - 1.6], [549.5, -3, -0.2], [552.7, 2.5, 6], [554.2, 4.2, 7.9, 0.15], [557, 4.2, 7.9, 0.15], [560.5, 1.6, 5.6, angTo(1.6, 5.6, 4.75, 10)],
      [581, 1.6, 5.6, -2.3], [582.2, 4.75, 9], [583.5, 4.75, 13.5], [588.5, -2, 30.5], [593, -2, 30.5, Math.PI]];
    path(hero, t, keys, { anim: t > 581 ? 'run' : 'walk', idle: 'idle' });
    if (t >= 554.2 && t < 557) applyPose(hero, poseOf('reach', t));
    if (t >= 566 && t < 571) { applyPose(hero, blendPose(poseOf('idle', t), poseOf('give', t), pr(t, 566, 567.5))); hero.hold(c.money, 'R'); }
    if (t >= 562 && t < 581) hero.group.rotation.y = angTo(1.6, 5.6, -1.2, 4.2);
    if (t >= 579.4 && t < 582) { hero.hold(c.money, 'L'); }
    if (t >= 586.4) { hero.group.rotation.y = lerp(angTo(4.75, 13.5, -2, 30.5), Math.PI, pr(t, 586.4, 587.6)); applyPose(hero, poseOf('idle', t)); hero.group.position.set(lerp(hero.group.position.x, -0.6, 0), 0, hero.group.position.z); }
    hero.setFace(t < 562 ? 'neutral' : t < 579 ? 'scared' : 'terrified');
  });
  seg(hero, 593, 614, t => {
    place(hero, -2, 0, 30.5, Math.PI); hero.parts.vest.visible = false;
    applyPose(hero, poseOf('idle', t, { tremble: t > 603 ? 1.2 : 0.2 })); hero.hold(c.money, 'L');
    hero.setFace(t < 603.6 ? 'neutral' : t < 605 ? 'surprised' : 'terrified');
    if (t > 610.2) { const p = pr(t, 610.2, 611); hero.group.rotation.y = lerp(Math.PI, 0.6, p); if (t > 611) path(hero, t, [[611, -2, 30.5], [614, -10, 36]], { anim: 'run' }); }
  });

  // ── МЕНЕДЖЕР
  seg(manager, 49.4, 66.2, t => {
    const ry = angTo(-3, 4.5, 3.2, 6.6);
    if (t < 61.6) { place(manager, -3, 0, 4.5, ry);
      if (t >= 53 && t < 56) applyPose(manager, poseOf('checkWatch', t));
      else if (t >= 56.5 && t < 61.6) { applyPose(manager, poseOf('give', t)); manager.hold(t < 58 ? c.vestItem : t < 60.3 ? c.keyRing : c.sticky, 'R'); }
      else manager.animate('idle', t);
      if (t < 53 && Math.sin(t * 1.9) > 0.6) manager.look(0.6, 0.35);           // поглядывает на часы
    } else {
      path(manager, t, [[61.6, -3, 4.5], [63.6, 4.0, 8.4], [64.4, 4.5, 9.2], [66.2, 4.5, 9.2, -1.25]], { speed: 1.4 });
    }
    manager.setFace(RIG.blinkAt(t, 2.6) ? 'blink' : 'tired');
  });
  seg(manager, 66.2, 73.6, t => {   // в дверях, через плечо
    place(manager, 4.5, 0, 9.2, -1.25);          // боком к выходу, голова через плечо к герою
    manager.animate('idle', t); manager.joints.neck.rotation.y = -1.25; manager.joints.neck.rotation.x = 0.1;
    manager.setFace('tired');
    manager.say(t >= 65.9 && t < 67.4 ? 'Слушай внимательно.' : t >= 67.4 && t < 69.8 ? 'Камеры не работают, охраны нет.' : t >= 69.8 && t < 71.9 ? 'Делай то, что написано на бумажке…' : t < 73.6 && t >= 71.9 ? '…и в 6 утра получишь свои деньги.' : null);
  });
  // финал: приезжает утром
  seg(manager, 560.5, 593, t => {
    const keys = [[560.5, 4.75, 15.5], [562.6, 4.75, 9], [564.2, -1.2, 4.2, angTo(-1.2, 4.2, 1.6, 5.6)], [578.6, -1.2, 4.2], [583.6, -1.2, 4.2]];
    path(manager, t, keys, {});
    if (t >= 562.6 && t < 564.2) manager.animate('walk', t);
    if (t >= 564.2) manager.group.rotation.y = angTo(-1.2, 4.2, 1.6, 5.6) + (t < 565.5 ? Math.sin(t * 2) * 0.5 : 0);
    if (t >= 566 && t < 571) { applyPose(manager, poseOf('give', t)); manager.hold(c.money, 'R'); }
    if (t > 583.6) { path(manager, t, [[583.6, -1.2, 4.2], [587, -4.2, -0.5, Math.PI]], {}); }
    manager.setFace(t < 571.8 ? 'tired' : t < 579 ? 'smile' : 'smirk');
    manager.say(t >= 571.8 && t < 575.08 ? 'Отлично справился, парень.' : t >= 575.08 && t < 577.12 ? 'Кстати, ты не забыл про стикер?' : t >= 577.12 && t < 579.3 ? 'Надеюсь, всё прошло гладко.' : null);
  });
  seg(manager, 593, END, t => {   // снимает куртку, вешает рядом с дождевиком, машет
    const mx = lerp(-4.2, -6.0, pr(t, 599.8, 600.8, ease.inOut));   // отходит в сторону — дождевик на вешалке виден
    place(manager, mx, 0, -0.5, Math.PI);
    manager.parts.jacket.visible = t < 597.2;
    if (t < 594.2) manager.animate('idle', t);
    else if (t < 599.8) applyPose(manager, blendPose(poseOf('idle', t), poseOf('hang', t), pr(t, 594.4, 595.6) * (1 - pr(t, 598.6, 599.8))));
    else if (t < 600.8) manager.animate('walk', t);
    else manager.animate('idle', t);
    if (t > 603.7) {
      const turn = pr(t, 603.7, 606.2, ease.inOut);
      manager.group.rotation.y = lerp(Math.PI, 0.12, turn);
      if (t > 608.9) manager.animate('wave', t);
    }
    manager.setFace(t > 606 ? 'smile' : 'neutral');
  });

  // ── КРАСНАЯ КЕПКА
  seg(redcap, 144.2, 241.2, t => {
    const H = 1.18;
    const keys = [[144.2, 4.75, 14], [146.2, 4.75, 11.2], [152.2, 4.75, 9.4], [158.6, 7.5, 4.6], [163.3, 10.2, 2.6, Math.PI / 2], [168.6, 10.2, 2.6, -Math.PI / 2 - 0.35], [178.3, 10.2, 2.6, -Math.PI / 2 - 0.35],
      [179, 9.6, 3.6], [181.5, CUST[0] + 0.2, CUST[1] + 0.1, Math.PI], [229.6, CUST[0] + 0.2, CUST[1] + 0.1, Math.PI], [233.6, CUST[0] + 0.2, CUST[1] + 0.1, Math.PI],
      [235.5, 1, 6.5], [238.2, DOOR_IN[0], 10.6], [241.2, DOOR_IN[0], 14]];
    path(redcap, t, keys, { anim: t > 178.3 && t < 182 ? 'carry' : 'stiffWalk', speed: 0.8 });
    if (t >= 163.3 && t < 178.3) applyPose(redcap, poseOf(t < 165.3 ? 'reach' : 'carry', t));
    if (t >= 165.3 && t < 178.3) { const k = Math.sin(t * 3.1); redcap.joints.shR.rotation.x = -1.45 - Math.max(0, k) * 0.5; }
    if (t >= 181.5 && t < 233.6) {
      if (t < 182.3) applyPose(redcap, poseOf('carry', t));
      else if (t < 197.6) redcap.animate('idle', t);
      else if (t < 229.6) { RIG.transition(redcap, t, 197.6, 199.4, 'idle', 'lean'); if (t > 214.3 && t < 216) redcap.joints.shR.rotation.x = -1.4; }
      else { RIG.transition(redcap, t, 229.6, 229.9, 'lean', 'idle', ease.out); if (t > 231.6) applyPose(redcap, poseOf('carry', t)); }
    }
    if (t >= 233.6) redcap.animate(t < 238.2 ? 'carry' : 'stiffWalk', t, { speed: 0.8 });
    // смотрит строго вперёд (в сторону кассира — не моргает)
    redcap.setFace('stare');
    // башня молока на руках
    let n = 0;
    if (t >= 165.3 && t < 181.6) n = t < 168.9 ? 1 : t < 170.4 ? 1 : t < 171.4 ? 2 : t < 172.2 ? 5 : t < 173.3 ? 10 : Math.min(20, 10 + Math.floor((t - 173.3) * 2.6));
    if (t >= 231.7 && t < 241.2) n = 20;
    c.milkTower.visible = n > 0;
    c.towerBoxes.forEach((b, i) => b.visible = i < n);
    if (c.milkTower.parent !== redcap.group) redcap.group.add(c.milkTower);
    c.milkTower.position.set(0, 2.9, 1.75); c.milkTower.scale.setScalar(1 / H);
  });

  // ── ДОЖДЕВИК
  const rainFace = (t) => {   // лицо в тени капюшона, пока капюшон не приподнимется (473.5–477)
    rain.setFace('void');
    const k = t < 400 ? 1 : pr(t, 474, 477);
    rain.faceMat.color.setRGB(lerp(0.09, 1, k), lerp(0.08, 1, k), lerp(0.07, 1, k));
    rain.headMat.color.set('#D8DDE0').multiplyScalar(lerp(0.12, 1, k));
  };
  seg(rain, 0, 5.9, t => { place(rain, CUST[0], 0, CUST[1], Math.PI); applyPose(rain, poseOf('lean', t)); rain.look(0, 0.2); rainFace(t); });
  seg(rain, 15.4, 19.5, t => { place(rain, CUST[0] + 0.2, 0, CUST[1], Math.PI); applyPose(rain, poseOf('lean', t)); rainFace(t); });
  seg(rain, 408.3, 498.6, t => {
    const keys = [[408.3, DOOR_IN[0], 13.4], [411.6, DOOR_IN[0], 10.4], [414.3, DOOR_IN[0], 9.6], [427, DOOR_IN[0], 9.0], [431.2, CUST[0] + 0.3, CUST[1] + 0.1, Math.PI]];
    path(rain, t, keys, { anim: 'stiffWalk', speed: 0.55 });
    if (t >= 431.2) {
      place(rain, CUST[0] + 0.3, 0, CUST[1] + 0.1, Math.PI);
      if (t < 483.6) rain.animate('idle', t);
      else applyPose(rain, blendPose(poseOf('idle', t), poseOf('lean', t), pr(t, 483.6, 485.6)));
      if (t > 483.6) rain.joints.shR.rotation.x = -1.2;
      // голова: к телефону, потом к герою; капюшон приподнимается
      let yaw = 0, pitch = 0.15;
      if (t > 467.3) yaw = lerp(0, -0.7, pr(t, 467.3, 470.5));
      if (t > 472) yaw = lerp(-0.7, 0, pr(t, 472, 472.5, ease.out));
      if (t > 473.5) pitch = lerp(0.15, -0.3, pr(t, 473.5, 477));
      rain.look(yaw, pitch);
    }
    rainFace(t);
    rain.say(t >= 439.34 && t < 442.8 ? 'Подскажи, сколько сейчас времени?' : null);
  });
  seg(rain, 498.6, 527, t => {   // в темноте: перелезает через стойку, шаги вдоль прилавка
    if (t < 508.9) { place(rain, CUST[0] + 0.3, 0, CUST[1] + 0.1, Math.PI); applyPose(rain, poseOf('lean', t)); }
    else if (t < 510.6) { RIG.hop(rain, t, 508.9, { x: CUST[0] + 0.3, y: 0, z: CUST[1] + 0.1 }, { x: -5.6, y: 0, z: -0.4 }, { dur: 1.5, height: 3.8, face: false }); rain.group.rotation.y = Math.PI; }
    else path(rain, t, [[510.6, -5.6, -0.4], [523.2, HIDE[0] + 2.6, -0.35, -Math.PI / 2]], { anim: 'stiffWalk', speed: 0.45, ry: -Math.PI / 2 });
    rainFace(t);
  });

  // ── «Друзья с камерой» в кустах (фантазия героя)
  friends.forEach((f, i) => seg(f, 126.4, 131.3, t => {
    place(f, -24 + i * 2.6, 0, 26.3, Math.PI - 0.1 + i * 0.1);
    applyPose(f, poseOf(i === 1 ? 'give' : 'idle', t)); f.joints.root.position.y = -0.9 + Math.abs(Math.sin(t * 6 + i)) * 0.25;
    f.setFace(i === 1 ? 'smirk' : 'happy'); if (i === 1) f.hold(c.camcorder, 'R');
  }));

  // ═══════════════════════════ МИР ═══════════════════════════
  const lampFlicker = (t) => (Math.sin(t * 23) > 0.6 || Math.sin(t * 7.3 + 1) > 0.93) ? 0.15 : 1;
  function world(t) {
    // свет
    let mode = 'store', k = 1;
    if (t < 5.9) mode = 'dark';
    else if (t < 11.5) mode = 'outside';
    else if (t < 22.05) mode = 'dark';
    else if (t < 38.6) mode = 'room';
    else if (t < 49.4) mode = 'outside';
    else if (t >= 73.6 && t < 79) mode = 'outside';
    else if (t >= 126.4 && t < 131.3) mode = 'outside';
    else if (t >= 256.4 && t < 259.9) { mode = 'store'; k = (t < 257.8 && t > 256.5) ? 0 : (Math.sin(t * 60) > 0 ? 1 : 0.2); if (t > 258.8) k = 1; }
    else if (t >= 323.6 && t < 330.6) mode = 'outside';
    else if (t >= 378 && t < 380.4) mode = 'outside';
    else if (t >= 498.4 && t < 529.5) mode = 'dark';
    else if (t >= 529.5 && t < 547.5) { mode = 'dawn'; k = pr(t, 529.5, 533); }
    else if (t >= 547.5 && t < 557.5) mode = 'day';
    else if (t >= 557.5) mode = 'day';
    if (t >= 498.4 && t < 499.4 && Math.sin(t * 70) > 0.3) { mode = 'store'; k = 0.6; }  // искрит
    lightMode(mode, k);
    if (mode === 'dark' && t >= 498.4 && t < 529.5) { out.moonLight.intensity = 0.5; }
    if (mode === 'day') { out.lamp.setOn(0); }
    else if (mode === 'outside' || mode === 'dark' || mode === 'store') out.lamp.setOn(lampFlicker(t));
    beams.children.forEach(b => b.material.opacity = mode === 'dawn' ? 0.12 * k : 0);
    out.stars.visible = mode !== 'day' && mode !== 'dawn';

    // стикер на мониторе — после «прилепил» (121.3)
    store.sticker.visible = t >= 122.4 || t < 22.05;
    // ключи на прилавке — после того как менеджер отдал (62)
    store.keys.visible = t >= 61.5 || t < 22.05;
    // дверь: открывания
    const doorOpen = (a, b, ang = 1.25) => { if (t >= a && t < b) store.door.rotation.y = ang * Math.min(pr(t, a, a + 0.7), 1 - pr(t, b - 0.8, b)); };
    doorOpen(49.6, 51.6); doorOpen(65.4, 67.6); doorOpen(144.2, 147.2); doorOpen(237.6, 240.4, 1.25);
    if (t >= 408.3 && t < 416) store.door.rotation.y = 1.25 * pr(t, 408.4, 412, ease.inOut) * (1 - pr(t, 414.6, 416));
    doorOpen(554.6, 557.4, 1.1); doorOpen(561.6, 563.6); doorOpen(581.6, 583.4, 1.3);
    if (t >= 370.4 && t < 372.6) store.door.rotation.y = Math.max(0, Math.sin((t - 370.4) * 18)) * 0.02;   // заклинило
    // колокольчик
    const ring = (a, d = 2.2) => { if (t >= a && t < a + d) store.bell.rotation.z += Math.sin((t - a) * 22) * 0.6 * (1 - (t - a) / d); };
    ring(49.6); ring(65.5); ring(144.25); ring(402.8, 3.2); ring(554.8); ring(561.7); ring(581.7);
    // дверца холодильника
    if (t >= 165 && t < 179) store.fridgeDoors[0].rotation.y = 1.3 * pr(t, 165, 165.9, ease.out) * (1 - pr(t, 178, 179));
    // молоко в холодильнике пропадает по мере взятия
    let taken = 0; if (t >= 165.3 && t < 550) taken = t < 168.9 ? 1 : t < 170.4 ? 1 : t < 171.4 ? 2 : t < 172.2 ? 5 : t < 173.3 ? 10 : Math.min(16, 10 + Math.floor((t - 173.3) * 2.6));
    store.milkCartons.forEach((m, i) => m.visible = i >= taken);
    // гора молока на прилавке
    c.milkPile.visible = t >= 181.9 && t < 231.7;
    if (c.milkPile.visible) c.pileBoxes.forEach((b, i) => { b.visible = t < 193.7 || i >= Math.min(20, Math.floor((t - 193.7) * 1.15)) || t > 211.3 ? (t > 211.3 ? false : true) : false; });
    if (c.milkPile.visible && t < 182.4) c.milkPile.position.y = (1 - ease.bounce(pr(t, 181.9, 182.4, ease.linear))) * 0.8; else c.milkPile.position.y = 0;
    // отсканированные пакеты уходят в «пакет» (просто исчезают по одному)
    // сканер: вспышки на «пик»
    for (const b of [193.76, 194.48, 195.28, 198.4, 200.2, 202, 204, 206, 208, 210.8]) if (t >= b && t < b + 0.18) store.scanGlass.material.color.set('#ff2020');
    // экран кассы: сумма
    // купюры на прилавке
    store.bills.visible = t >= 215.6 && t < 217.6;
    // стук в холодильную камеру
    for (const k2 of [266.27, 267.27, 268.27, 271.0, 272.0, 285.0, 286.6, 288.0, 290.2, 292.0, 334.0]) if (t >= k2 && t < k2 + 0.18) store.coldDoor.position.z = Math.sin((t - k2) * 60) * 0.08 * (1 - (t - k2) / 0.18);
    store.frost.material.opacity = t >= 273.6 && t < 360 ? 0.75 * pr(t, 273.6, 276) : 0;
    // телефон на прилавке (после 386.9 лежит экраном вверх, пиликнул в 452.2)
    store.phone.visible = t >= 386.8 && t < 545;
    if (t >= 452.2 && t < 466) { store.phoneScreenM.color.set('#7fb6ff'); store.phoneLight.intensity = 14; }
    // пузыри
    if (t >= 461.6 && t < 465.4) c.phoneSay('🤖 «Три часа тридцать три минуты»');
    const doorLines = [[286.6, 289.4, 'Эй, парень, открой! Я тут замёрз!'], [289.4, 291.2, 'Это я, менеджер!'], [291.2, 294.3, 'Я вернулся за документами… меня захлопнуло!']];
    for (const [a, b, txt] of doorLines) if (t >= a && t < b) c.doorSay(txt);
    // лужи от дождевика
    if (t >= 420 && t < 498.4) {
      const steps = clamp(Math.floor(pr(t, 414.3, 431.2, ease.linear) * 10), 0, 10);
      for (let i = 0; i < 10; i++) { const p = store.puddles[i]; if (i < steps || t > 431.2) { p.visible = true; p.position.x = trail[i][0]; p.position.z = trail[i][1]; p.scale.set(0.45, 0.32, 1); } }
      const big = store.puddles[10]; big.visible = t > 431; big.position.set(CUST[0] + 0.3, 0.035, CUST[1] + 0.2); big.scale.setScalar(lerp(0.6, 2.2, pr(t, 431.2, 436)));
    }
    if (t >= 498.4 && t < 529.5) {   // в темноте: лужа у прилавка изнутри (шаги)
      const big = store.puddles[11]; big.visible = t > 510.6; big.position.set(lerp(-5.6, HIDE[0] + 2.6, pr(t, 510.6, 523.2, ease.linear)), 0.036, -0.35); big.scale.setScalar(1.3);
      const b2 = store.puddles[10]; b2.visible = true; b2.position.set(CUST[0] + 0.3, 0.035, CUST[1] + 0.2); b2.scale.setScalar(2.2);
    }
    // банка в полёте → щиток
    if (t >= 494.35 && t < 495.1) {
      const p = pr(t, 494.35, 495.1, ease.linear); store.flyingCan.visible = true;
      store.flyingCan.position.set(lerp(-8.4, -12.2, p), lerp(4.8, 5.4, p) + Math.sin(p * Math.PI) * 0.8, lerp(-1.0, -2.4, p)); store.flyingCan.rotation.set(p * 12, p * 7, 0);
    }
    store.sparks.update(t, 495.05);
    if (t >= 498.4 && t < 499.4) store.sparks.update(t, 498.4);
    // финал: вешалка с дождевиком и курткой
    store.coatHung.visible = t >= 593;
    store.jacketHung.visible = t >= 597.2;
    store.rackPuddle.visible = t >= 593;
    if (t >= 593) store.drips.forEach((d, i) => { d.visible = true; const ph = ((t * 0.9 + i * 0.37) % 1); d.position.y = lerp(2.9, 0.1, ph * ph); });
    // жилетка на полу
    vestFloor.visible = t >= 581.6;
    // машина менеджера
    if (t >= 38.6 && t < 79) {
      car.visible = true;
      if (t < 74) { car.position.set(10, 0, 19); car.rotation.y = Math.PI; car.update(0); }
      else {
        const p1 = pr(t, 74, 75.6), p2 = pr(t, 75.6, 79, ease.in);
        car.position.set(lerp(10, 13, p1) + p2 * 60, 0, lerp(19, 33, p1)); car.rotation.y = lerp(Math.PI, Math.PI / 2, p1); car.update(p1 * 15 + p2 * 60);
      }
    }
    if (t >= 557.5 && t < END) {
      car.visible = true;
      const p = pr(t, 557.6, 560.6, ease.out);
      car.position.set(lerp(-50, 9, pr(t, 557.6, 559.4, ease.linear)), 0, lerp(33, 33, 0)); car.rotation.y = Math.PI / 2;
      if (t > 559.4) { car.position.set(lerp(9, 10, p), 0, lerp(33, 19, pr(t, 559.4, 560.6, ease.out))); car.rotation.y = lerp(Math.PI / 2, Math.PI, pr(t, 559.4, 560.6)); }
      car.update(t * 8);
    }
    // стул
    stool.visible = t >= 79 && t < 545;
    // ── атмосфера: пыль, конусы света, дождь, молнии
    const A = c.atmo;
    const lit = mode === 'store' ? k : 0;
    A.dust.update(t, mode === 'store' ? 0.32 * Math.max(lit, 0.3) : mode === 'dark' ? 0.14 : mode === 'dawn' ? 0.55 * k : mode === 'day' ? 0.22 : 0);
    A.cones.update(mode === 'store' ? lit : mode === 'outside' ? 0.6 : 0);
    A.rain.update(t, RAIN(t));
    if (mode === 'dark') beams.children.forEach(b => { b.material.color.set('#7f9cff'); b.material.opacity = 0.05; });
    else beams.children.forEach(b => b.material.color.set('#FFC27A'));
    const L = lightning(t);
    if (L > 0) {
      out.moonLight.intensity += 7 * L; out.moonLight.color.set('#e4ecff'); out.moonLight.castShadow = true;
      store.amb.intensity += 0.5 * L; c.scene.background.lerp(new THREE.Color('#9fb2e0'), 0.6 * L); c.scene.fog.color.copy(c.scene.background);
    }
  }

  // ═══════════════════════════ КАМЕРА ═══════════════════════════
  const P = (pos, look, fov = 40) => ({ pos, look, fov });
  // 0–5.9: превью — герой под прилавком, над стойкой дождевик
  shot(0, 5.9, P([-4.0, 2.8, -2.6], [-9.0, 4.9, 2.6], 58), P([-4.6, 2.8, -2.3], [-9.0, 5.0, 2.6], 54));
  // 5.9–11.5: магазин снаружи, медленный наезд
  shot(5.9, 11.5, P([14, 7, 62], [-2, 6, 10], 38), P([8, 6, 44], [-2, 5.5, 10], 38));
  // 11.5–22: под кассой
  shot(11.5, 15.4, P([-6.8, 2.6, -2.0], [-10.1, 1.8, 1.3], 44), P([-7.6, 2.4, -1.6], [-10.1, 1.9, 1.3], 36));
  shot(15.4, 19.5, P([-9.0, 1.6, -0.6], [-8, 6.2, 4.3], 52), P([-8.9, 1.7, -0.4], [-8, 6.5, 4.3], 46));
  shot(19.5, 22.05, P([-8.6, 2.3, -1.0], [-10.2, 2.3, 1.2], 30), P([-8.9, 2.3, -0.8], [-10.2, 2.3, 1.2], 24), { shake: 0.15 });
  // 22–38.6: комната
  shot(22.05, 25.8, P([-300 + 2, 6, 9], [-300 - 5, 3, -2], 40), P([-300 + 0.5, 5.4, 6], [-300 - 5.5, 3, -2], 40));
  shot(25.8, 28.5, P([-300 + 4, 6.4, -3.2], [-300 + 4, 3.1, -5.8], 38), P([-300 + 4, 5.4, -3.8], [-300 + 4, 3.1, -5.8], 38));
  shot(28.5, 38.6, P([-300 - 2.4, 5.4, 4.0], [-300 - 6.2, 4.2, -2.0], 36), P([-300 - 3.2, 5.2, 3.0], [-300 - 6.2, 4.3, -2.0], 32));
  // 38.6–49.4: дорога к магазину
  shot(38.6, 43.5, P([-40, 4, 42], [-28, 3, 32], 40), P([-30, 4.5, 42], [-10, 3.5, 30], 40));
  shot(43.5, 46.5, P([26, 9, 50], [-2, 5, 10], 40), P([20, 8, 44], [-2, 5, 10], 40));
  shot(46.5, 49.4, P([-10, 4, 30], [-16, 9, 21], 46), P([-7, 4, 28], [-15, 8, 21], 46));
  // 49.4–73.6: внутри с менеджером
  shot(49.4, 53, P([1.75, 8, -8], [3, 3.5, 8], 42), P([1.75, 7.5, -6.5], [3, 3.5, 7.5], 42));
  shot(53, 56.4, P([3.5, 5.4, 8.6], [-3, 4.2, 4.5], 30), P([3.0, 5.3, 8.2], [-3, 4.4, 4.5], 27));
  shot(56.4, 62.4, P([1.75, 6.2, -2.8], [0, 4, 5.6], 42), P([1.75, 6.0, -2.0], [0, 4, 5.6], 40));
  shot(62.4, 66.2, P([-6, 5.6, 2], [3, 3.8, 9], 42), P([-5, 5.6, 2.5], [3.5, 3.8, 9], 40));
  shot(66.2, 70, P([3.6, 6.0, 4.4], [4.5, 4.9, 9.2], 34), P([3.7, 5.9, 4.8], [4.5, 5.0, 9.2], 30));
  shot(70, 73.6, P([5.8, 5.4, 10.4], [2.6, 4.4, 6.2], 38), P([5.5, 5.3, 10], [2.6, 4.5, 6.2], 34));
  // 73.6–79: машина уезжает
  shot(73.6, 79, P([-8, 6, 30], [10, 2, 22], 40), P([-6, 6, 32], [26, 2, 31], 40));
  // 79–87: один в магазине
  shot(79, 81.6, P([-13.4, 8.5, 9.4], [2, 2.5, 1], 56));                                  // CCTV
  shot(81.6, 83.6, P([1.75, 3.2, 3], [1.75, 2.5, -9], 40), P([1.75, 3.0, -0.5], [1.75, 2.5, -9], 40));
  shot(83.6, 85.6, P([6, 4.5, 4], [13, 3.5, -1], 40), P([7, 4.5, 2], [13, 3.5, -2.5], 40));
  shot(85.6, 87, P([-5.2, 5.6, 4.6], [-6.4, 4.0, 1.8], 32), P([-5.5, 5.3, 4.2], [-6.4, 4.0, 1.8], 28));
  // 87–121: стикер и правила (слева — стикер, справа — иллюстрации)
  shot(87, 96, P([-6.3, 5.6, 4.8], [-8.2, 4.6, -0.2], 34), P([-6.8, 5.4, 3.8], [-8.2, 4.7, -0.2], 30));
  shot(96, 102.4, P([5.5, 4.8, 3], [12.9, 3.5, 2.6], 34), P([6.5, 4.4, 2.8], [12.9, 3.2, 2.6], 30));
  shot(102.4, 110.2, P([9.8, 4.8, -0.5], [8, 3.8, -10], 38), P([9.3, 4.5, -3.5], [8, 3.8, -10], 36));
  shot(110.2, 120.1, P([-3, 4.6, 2], [4.75, 4, 10.2], 36), P([-1.5, 4.4, 3.2], [4.75, 4, 10.2], 32));
  shot(120.1, 126.4, P([-7.2, 5.4, 5.2], [-8.8, 4.4, 0.6], 34), P([-7.4, 5.3, 4.6], [-8.8, 4.5, 0.6], 30));
  shot(126.4, 131.3, P([-20, 4.2, 18.5], [-21.4, 3.2, 26.3], 42), P([-20.2, 4.0, 19.5], [-21.4, 3.2, 26.3], 38));
  shot(131.3, 135.3, P([-8.6, 5.4, 4.8], [-8.3, 3.8, -0.6], 36), P([-8.6, 5.2, 4.2], [-8.3, 3.8, -0.6], 32));
  shot(135.3, 144.2, P([-5.0, 7.5, 7.5], [-8.3, 3, -0.6], 40), P([-6.0, 6.8, 6.4], [-8.3, 3.2, -0.6], 36));
  // 144.2–: красная кепка
  shot(144.2, 146.3, P([3.6, 6.2, 7.6], [4.75, 7.2, 9.7], 30), P([3.8, 6.4, 7.9], [4.75, 7.1, 9.7], 26));
  shot(146.3, 152.2, P([-8.0, 4.9, 4.2], [-8.3, 3.8, -0.6], 34), P([-8.1, 4.7, 3.4], [-8.3, 4.0, -0.6], 26));
  shot(152.2, 156, P([-7, 6.5, -1.5], [4.75, 4.5, 9.4], 36), P([-6.5, 6.5, -1], [4.75, 5, 9.4], 32));
  shot(156, 163.3, P([0, 5, 0], [6.5, 4.5, 6], 40), P([3, 5.2, -2], [10, 4.5, 2.6], 40));
  shot(163.3, 168.6, P([11.6, 6.2, -2.4], [10.2, 5.4, 2.6], 42), P([11.5, 6.1, -2.0], [10.2, 5.4, 2.6], 38));
  shot(168.6, 177.8, P([5.2, 6.0, -0.2], [10.0, 5.8, 2.6], 44), P([4.6, 6.8, -0.8], [10.0, 6.8, 2.6], 46));
  shot(177.8, 181.6, P([-1, 8, 9], [4, 5, 4], 44), P([-3, 8, 9.5], [-4, 5, 4], 44));
  shot(181.6, 185.6, P([-13, 6.8, 6.4], [-8.8, 4.0, 2.2], 38), P([-12.8, 6.8, 6.0], [-8.8, 4.2, 2.2], 36), { shake: (t) => t < 182.6 ? 0.25 : 0 });
  shot(185.6, 190.3, P([-6.6, 6.6, -1.8], [-8.2, 5.2, 4.4], 38), P([-6.8, 6.4, -1.5], [-8.2, 5.6, 4.4], 34));
  shot(190.3, 197.6, P([-6.6, 6.2, 0.6], [-8.3, 3.4, 2.3], 38), P([-6.9, 5.8, 0.9], [-8.3, 3.4, 2.3], 32));
  shot(197.6, 206.9, P([-5.8, 4.6, -0.6], [-7.9, 5.4, 3.0], 44), P([-6.2, 4.8, -0.2], [-7.9, 5.6, 3.0], 36));
  shot(206.9, 211.3, P([-8.1, 4.9, 0.6], [-7.9, 5.5, 2.9], 44), P([-8.1, 4.9, 0.9], [-7.9, 5.5, 2.9], 34));
  shot(211.3, 216.6, P([-4.5, 7.5, 5.5], [-7.2, 3.6, 2.2], 40), P([-4.8, 7.2, 5.2], [-7.2, 3.6, 2.2], 36));
  shot(216.6, 222.9, P([-5.0, 6.4, 6.4], [-8.2, 4.6, -0.2], 38), P([-5.3, 6.3, 6.0], [-8.2, 4.7, -0.2], 34));
  shot(222.9, 229.6, P([-8.1, 4.9, 0.6], [-7.9, 5.5, 2.9], 40), P([-8.1, 4.9, 1.0], [-7.9, 5.5, 2.9], 26));
  shot(229.6, 236, P([-1, 6.5, 8], [-7.5, 5, 3.5], 40), P([0, 6.5, 8.5], [-5, 5, 4.5], 40));
  shot(236, 238.8, P([-6, 5.5, 0], [4.75, 4.5, 10], 40), P([-5.5, 5.5, 0.4], [4.75, 4.5, 10.5], 38));
  shot(238.8, 242.4, P([3.6, 6.2, 7.6], [4.75, 7.2, 9.7], 30), P([3.7, 6.3, 7.7], [4.75, 7.2, 9.7], 28));
  shot(242.4, 250.5, P([-7.2, 5.9, 5.3], [-9.3, 4.6, 1.8], 32), P([-6.8, 6.4, 6.4], [-8.4, 4.0, 0.6], 38));
  // 250.5–: холодильная камера
  shot(250.5, 255.9, P([-6.0, 7.2, 6.5], [-8.3, 3.2, -0.6], 40), P([-6.4, 6.8, 6.0], [-8.3, 3.2, -0.6], 38));
  shot(255.9, 259.9, P([0, 8.6, 9.4], [0, 3.5, -4], 56));                                  // CCTV
  shot(259.9, 266.1, P([6.5, 5, 2.5], [8, 4, -10], 36), P([7.2, 4.8, -0.5], [8, 4, -10], 34));
  shot(266.1, 269.4, P([8, 4.4, -3.8], [8, 4, -10], 40), P([8, 4.4, -4.8], [8, 4, -10], 40), { shake: (t) => [266.27, 267.27, 268.27].some(k => t >= k && t < k + 0.3) ? 0.6 : 0 });
  shot(269.4, 275.2, P([9.8, 2.2, -4.6], [8, 1.0, -9.5], 40), P([9.6, 1.8, -5.6], [8, 0.8, -9.5], 40));
  shot(275.2, 281.5, P([-6.2, 5.4, 4.6], [-7.6, 4.6, -0.3], 32), P([-6.4, 5.3, 4.0], [-7.6, 4.6, -0.3], 28));
  shot(281.5, 294.3, P([10.4, 5.0, 0.5], [8, 5, -9.5], 38), P([9.6, 4.8, -3.2], [8, 5.4, -9.5], 36), { shake: (t) => [285, 286.6, 288, 290.2, 292].some(k => t >= k && t < k + 0.25) ? 0.35 : 0 });
  shot(294.3, 296.8, P([-6.1, 5.3, 3.4], [-7.6, 4.7, -0.3], 26), P([-6.3, 5.2, 3.0], [-7.6, 4.7, -0.3], 22));
  shot(296.8, 303.6, P([-11, 6.5, 7], [-3, 3.6, -0.3], 42), P([-6, 6.4, 8], [2, 3.6, -0.4], 42));
  shot(303.6, 312.8, P([2.2, 5.6, 6.5], [4, 4, -3], 40), P([11, 6, 2], [8.6, 4, -6], 40));
  shot(312.8, 316.5, P([11.6, 4.8, -7.0], [8.8, 3.9, -8.2], 38), P([11.4, 4.7, -7.4], [8.8, 3.9, -8.2], 34));
  shot(316.5, 319.3, P([6.6, 5.2, -5.4], [9.2, 4.8, -6.9], 34), P([6.8, 5.2, -5.6], [9.2, 4.9, -6.9], 30));
  shot(319.3, 323.6, P([-8.2, 6.0, 5.8], [-9.4, 4.0, 2.2], 32), P([-8.3, 5.8, 5.2], [-9.4, 3.9, 2.2], 28));
  shot(323.6, 330.6, P([0, 5.5, 6], [-2, 3, 24], 44), P([-1, 5.5, 7], [0, 3, 24], 44));
  shot(330.6, 335.3, P([10.2, 5.2, -8.6], [8.9, 4.4, -3], 44), P([10.0, 5.2, -8.4], [8.7, 4.4, -2.4], 44));
  shot(335.3, 351.9, P([8, 4.6, -2.8], [8, 4.6, -10], 40), P([8, 4.6, -6.2], [8, 4.8, -10], 34));
  shot(351.9, 355.4, P([8, 4.8, -6.6], [8, 4.8, -10], 30), P([8, 4.8, -7.4], [8, 4.8, -10], 26), { shake: 0.15 });
  shot(355.4, 358.6, P([-12, 7.5, 8], [2, 3.5, -0.3], 44), P([-11, 7.5, 8], [-6, 3.5, -0.3], 44));
  shot(358.6, 364.6, P([-8.6, 5.6, 4.4], [-8.6, 4.4, -0.2], 30), P([-8.6, 5.2, 3.6], [-8.6, 4.6, -0.2], 24), { shake: 0.05 });
  // 364.6–: дверь, 3:33
  shot(364.6, 369.2, P([11.4, 8.6, -9.6], [-2, 2.2, 5], 58));                              // CCTV
  shot(369.2, 378, P([8.5, 5.4, 6.6], [4.2, 4.2, 8.6], 40), P([8.2, 5.3, 6.9], [4.2, 4.2, 8.6], 36), { shake: (t) => t > 370.4 && t < 372.4 ? 0.12 : 0 });
  shot(378, 380.4, P([3.2, 6.6, 14.8], [4.2, 5.2, 8], 34), P([3.2, 6.5, 14.2], [4.2, 5.2, 8], 32));
  shot(380.4, 390, P([-7.4, 5.6, 4.6], [-8.6, 4.3, -0.2], 34), P([-7.6, 5.4, 4.0], [-8.6, 4.4, -0.2], 30));
  shot(390, 394.4, P([-8.6, 5.3, 3.2], [-8.6, 4.6, -0.2], 30), P([-8.6, 5.2, 2.6], [-8.6, 4.6, -0.2], 24));
  shot(394.4, 400.4, P([-1, 7.5, 9], [-7, 4, 0], 44), P([-2.5, 7, 8.4], [-7, 4, 0], 42));
  shot(400.4, 408.3, P([3.6, 6.2, 7.6], [4.75, 7.2, 9.7], 30), P([3.8, 6.2, 7.8], [4.75, 7.1, 9.7], 26));
  shot(408.3, 415.1, P([-7, 6, -1], [4.75, 4.4, 10], 40), P([-6.6, 5.8, -0.6], [4.75, 4.6, 10], 32));
  shot(415.1, 420, P([4.75, 5.4, 5.6], [4.75, 5.6, 9.6], 30), P([4.75, 5.5, 6.2], [4.75, 5.7, 9.6], 24));
  shot(420, 427, P([3.2, 1.4, 6.8], [4.75, 0.6, 9.4], 40), P([2.8, 1.3, 6.2], [3.4, 0.4, 8.2], 40));
  shot(427, 432.1, P([-13.4, 8.5, 9.4], [-7, 3, 1], 50));                                 // CCTV
  shot(432.1, 436.3, P([-6.4, 1.5, 7.4], [-7.6, 0.4, 4.4], 40), P([-6.6, 1.6, 7.0], [-7.6, 0.4, 4.4], 36));
  shot(436.3, 443, P([-6.4, 5.6, -2.4], [-7.7, 7.4, 4.4], 50), P([-6.6, 5.6, -1.8], [-7.7, 7.4, 4.4], 47));
  shot(443, 447.5, P([-8.9, 5.5, 3.2], [-8.6, 4.7, -0.2], 30), P([-8.9, 5.4, 2.7], [-8.6, 4.7, -0.2], 24));
  shot(447.5, 452.2, P([-5.6, 6.4, 4.6], [-7.6, 3.8, 1.2], 38), P([-5.8, 6.2, 4.2], [-7.6, 3.8, 1.2], 32));
  shot(452.2, 461.5, P([-6.0, 5.8, 3.2], [-7.5, 3.4, 2.2], 36), P([-6.3, 5.4, 3.0], [-7.5, 3.4, 2.2], 30));
  shot(461.5, 466.6, P([-2, 7, 8], [-6.5, 4.4, 2.2], 40), P([-2.5, 6.8, 7.4], [-6.5, 4.4, 2.2], 38));
  shot(466.6, 473.5, P([-5.2, 6.6, 7.8], [-7.7, 6, 4.4], 34), P([-5.6, 6.5, 7.5], [-7.7, 6, 4.4], 30));
  shot(473.5, 483.6, P([-7.0, 6.0, -1.4], [-7.7, 5.8, 4.4], 34), P([-7.0, 6.0, -0.3], [-7.7, 5.8, 4.4], 30));
  shot(483.6, 490, P([-4.0, 6.4, 6.2], [-7.6, 4.2, 2.4], 44), P([-4.3, 6.2, 5.6], [-7.6, 4.2, 2.4], 40));
  shot(490, 496.6, P([-3, 6.6, 6], [-8.6, 4.8, -0.6], 44), P([-2.6, 6.6, 6.2], [-9.4, 4.8, -0.6], 44));
  shot(496.6, 498.4, P([-3.6, 5.2, 5.6], [-9, 2.6, 0.8], 42), P([-3.8, 4.8, 5.2], [-9.2, 2.2, 1.1], 40));
  shot(498.4, 502.4, P([-1, 8.4, 9.4], [-8, 3.5, 0], 54));                                  // CCTV → нет сигнала
  shot(502.4, 506.9, P([-6.8, 2.6, -2.0], [-10.1, 1.8, 1.3], 42), P([-7.4, 2.4, -1.7], [-10.1, 1.9, 1.3], 36));
  shot(506.9, 510.6, P([-1, 6, 9], [-7, 4, 2], 42), P([-1.5, 6, 8.6], [-6.4, 4, 1], 40));
  shot(510.6, 518.4, P([-12.6, 1.3, -1.4], [-6.5, 1.6, -0.3], 42), P([-12.6, 1.3, -1.2], [-7.2, 1.8, -0.3], 38));
  shot(518.4, 523.2, P([-8.8, 2.0, -2.8], [-10.3, 2.1, 2.4], 38), P([-8.9, 2.0, -2.3], [-10.3, 2.1, 2.4], 33));
  shot(523.2, 526.4, P([-12.6, 1.5, -1.6], [-7.4, 2.4, -0.3], 42), P([-12.6, 1.5, -1.6], [-7.6, 4.0, -0.3], 42));
  shot(526.4, 531, P([-9.3, 1.8, -2.2], [-10.3, 2.1, 2.4], 34), P([-9.4, 1.8, -1.7], [-10.3, 2.1, 2.4], 28));
  shot(531, 537, P([-2, 6, -1], [-6, 3, 10], 46), P([-3, 6, 0], [-7, 3.5, 10], 46));
  shot(537, 545.2, P([-6.8, 2.6, -2.0], [-10.1, 1.9, 1.3], 40), P([-7.4, 2.4, -1.7], [-10.1, 1.9, 1.3], 34));
  // 545–: утро
  shot(545.2, 548.4, P([-1, 8.4, 9.4], [-8, 3, 0.5], 54));                                  // CCTV
  shot(548.4, 550.3, P([-6, 3, 6.5], [-8, 0, 4], 44), P([-6.4, 3, 6.0], [-8, 0, 4], 44));
  shot(550.3, 552.6, P([-8.2, 5.6, -0.4], [-12.2, 5.4, -2.75], 34), P([-8.6, 5.6, -0.7], [-12.2, 5.4, -2.75], 30));
  shot(552.6, 557.6, P([-0.5, 5.4, 2.5], [4.5, 4, 9.6], 38), P([0, 5.2, 3.4], [4.5, 4, 9.6], 34));
  shot(557.6, 561.7, P([22, 7, 48], [4, 3, 22], 40), P([18, 6.5, 44], [6, 3, 22], 40));
  shot(561.7, 566, P([-6.6, 6.2, 0], [3, 4, 8], 40), P([-6, 6, 0.4], [1, 4.4, 5.6], 38));
  shot(566, 571.8, P([3.1, 5.2, -0.8], [0.2, 3.8, 4.9], 40), P([2.8, 5.0, -0.2], [0.2, 3.8, 4.9], 36));
  shot(571.8, 579.4, P([1.4, 5.4, 9.4], [-1.2, 4.8, 4.2], 32), P([1.2, 5.3, 8.8], [-1.2, 4.9, 4.2], 26));
  shot(579.4, 583.6, P([-0.2, 7.2, 1.0], [3.6, 3.6, 8.5], 46), P([0.2, 7.0, 1.6], [4.75, 3.6, 11], 44));
  shot(583.6, 590.9, P([-12, 5, 38], [0, 3, 20], 40), P([-9, 5, 38], [-2, 3.6, 30], 40));
  shot(590.9, 594.2, P([0.4, 6.0, 34], [-4.6, 4.4, 1], 26), P([0.2, 6.0, 33.4], [-4.6, 4.4, 1], 22));
  shot(594.2, 600.8, P([-5.6, 5.6, 18], [-4.5, 4.8, 0.4], 22), P([-5.5, 5.6, 17], [-4.4, 4.9, 0.4], 18));
  shot(600.8, 603.7, P([-4.6, 5.4, 15], [-4.1, 4.6, -2.4], 16), P([-4.6, 5.3, 14.2], [-4.1, 4.6, -2.4], 11), { shake: 0.02 });
  shot(603.7, 610.2, P([-1.6, 6.6, 16], [-6.0, 4.9, -0.5], 20), P([-1.7, 6.6, 14.6], [-6.0, 5.0, -0.5], 15));
  shot(610.2, 613.8, P([-2, 5.0, 26], [-2, 4.2, 30.5], 34), P([-1.4, 5.2, 25], [-3, 4.4, 31], 32));
  shot(613.8, END, P([14, 8, 62], [-2, 6, 10], 38), P([18, 10, 80], [-2, 6, 10], 38));

  // ═══════════════════════════ ЗВУК (cues для audio.py) ═══════════════════════════
  // амбиенс-подложки: { type:'bed', name, t0, t1, gain }
  const bed = (name, t0, t1, gain = 1) => sfx.push({ type: 'bed', name, t0, t1, gain });
  bed('night', 5.9, 11.5); bed('night', 38.6, 49.4); bed('night', 73.6, 79); bed('night', 126.4, 131.3); bed('night', 323.6, 330.6, 0.7); bed('night', 378, 380.4);
  bed('hum', 0, 5.9, 0.6); bed('hum', 49.4, 73.6, 0.8); bed('hum', 79, 256.6, 1); bed('hum', 257.8, 323.6, 1.3); bed('hum', 330.6, 498.4, 1.2);
  bed('room', 22.05, 38.6); bed('birds', 531.5, 547.5, 1); bed('morning', 547.5, END, 0.8);
  bed('leak', 132.4, 147.6, 0.9);       // музыка из наушников
  bed('heart', 358.6, 364.6, 1); bed('heart', 443, 447.5, 1); bed('heart', 502.4, 526.4, 1.1);
  bed('tense', 0, 5.9, 1); bed('pad', 5.9, 22.05, 0.7); bed('pad', 38.6, 144.2, 0.6); bed('pad', 241, 255.9, 0.6); bed('pad', 356, 400.4, 0.7); bed('pad', 531, END, 0.7);
  bed('tense', 144.2, 241, 0.9); bed('tense', 255.9, 356, 1); bed('tense', 400.4, 498.4, 1.2); bed('tense', 498.4, 527, 0.8);
  // события
  S(22.05, 'rewind'); S(30.6, 'ping', 0.8); S(32.6, 'ping', 1);
  for (let i = 0; i < 14; i++) S(38.8 + i * 0.75, 'step_out', 0.5);
  [49.6, 65.5, 144.25, 554.8, 561.7, 581.7].forEach(x => { S(x, 'door'); S(x + 0.05, 'bell'); });
  S(402.82, 'bell', 1.3); S(408.4, 'door_slow');
  S(74.0, 'car_go'); S(557.6, 'car_arrive');
  S(87.4, 'paper'); S(121.6, 'stick');
  for (const x of [168.89, 170.41, 171.41, 172.17]) S(x, 'pop', 0.8);
  S(165.3, 'fridge_open'); S(178.2, 'fridge_close'); S(181.95, 'thud', 1.4);
  for (const x of [193.76, 194.48, 195.28, 198.4, 200.2, 202, 204, 206, 208, 210.8]) S(x, 'beep', x < 196 ? 1 : 0.5);
  S(211.5, 'register'); S(215.6, 'paper', 0.6);
  S(229.6, 'whoosh', 1.2); S(231.7, 'thud', 0.8);
  for (const x of [256.5, 257.2, 258.5]) S(x, 'flicker');
  for (const x of [266.27, 267.27, 268.27, 271.0, 272.0, 285.0, 286.6, 288.0, 290.2, 292.0]) S(x, 'knock', x < 270 ? 1.3 : 0.8);
  S(351.94, 'stinger', 1.3); S(266.27, 'hit', 0.8); S(152.25, 'hit', 0.6); S(473.5, 'riser', 1); S(478.4, 'stinger', 1.4);
  for (let i = 0; i < 7; i++) S(355.5 + i * 0.4, 'step_in', 0.9);
  S(370.6, 'rattle'); S(371.3, 'rattle');
  S(452.2, 'phone_ping', 1.3);
  for (let i = 0; i < 10; i++) S(411.6 + i * 2.0, 'squelch', 0.7);
  for (let i = 0; i < 40; i++) S(415 + i * 1.7 + (i % 3) * 0.3, 'drip', 0.5);
  for (let i = 0; i < 12; i++) S(510.8 + i * 1.05, 'squelch', 0.9);
  for (let i = 0; i < 14; i++) S(512 + i * 0.95 + (i % 2) * 0.3, 'drip', 0.8);
  S(494.0, 'swing'); S(495.05, 'crash', 1.4); S(498.4, 'crash', 1.2); S(498.45, 'zap', 1.2); S(496.8, 'thud', 0.6);
  S(526.4, 'silence'); S(608.9, 'stinger', 0.9); S(600.8, 'hit', 0.8);
  for (let i = 0; i < 8; i++) S(581.8 + i * 0.32, 'step_out', 0.7);
  S(621.4, 'swipe');
  // ── звук эффектов: гром, сбои, камеры, перебивки, штампы, дождь
  bed('rain', 355, 529.5, 0.9);
  for (const s0 of [366.0, 379.0, 397.2, 405.6, 419.2, 437.6, 457.0, 470.6, 488.2, 513.0, 521.6]) S(s0 + 0.5 + RIG.hash(s0) * 0.6, RIG.hash(s0 + 1) > 0.5 ? 'thunder' : 'thunder_far', 0.9);
  for (const [a, d, amp] of [[21.7, 0.85, 0.9], [152.25, 0.3, 0.5], [256.5, 0.3, 0.7], [257.8, 0.3, 0.5], [351.94, 0.55, 1], [372.4, 0.25, 0.4], [402.82, 0.35, 0.6],
    [478.4, 0.6, 1], [495.05, 0.3, 0.6], [498.4, 1.1, 1], [600.8, 0.35, 0.7], [608.9, 0.6, 1], [621.4, 0.3, 0.4]]) S(a, 'glitch', 0.35 + 0.45 * amp);
  for (const x of [79, 255.9, 364.6, 427, 545.2]) S(x, 'cctv', 0.7);
  S(499.5, 'static', 0.9);
  for (const x of [38.6, 49.4, 87, 144.2, 250.5, 557.6, 583.6]) S(x - 0.2, 'swing', 0.6);
  for (const x of [299.4, 548.6, 549.5, 550.85, 601.5, 602.1]) S(x - 0.05, 'whoosh', 0.5);
  for (const x of [242.25, 356.05, 463.95]) S(x, 'stamp', 1.0);
  S(80.9, 'pop', 0.5); S(81.9, 'pop', 0.4); S(83.8, 'pop', 0.4); S(85.7, 'pop', 0.4);

  // ═══════════════════════════ СЛОИ ═══════════════════════════
  const clockAt = (t) => {   // время на часах, минуты от полуночи (может быть > 24*60 до полуночи: 21:35 = -145)
    const K = [[0, 215], [22.05, 215], [22.06, -145], [38.6, -145], [38.61, -5], [49.4, -4], [62, -1], [79, 0], [135, 20], [142.7, 75], [250, 100], [255.9, 120],
      [355, 140], [362, 210], [394.4, 212], [400.46, 213], [498.4, 214], [527, 215], [531, 330], [544, 350], [557.7, 360], [END, 366]];
    let i = K.findIndex(k => k[0] > t); if (i === -1) i = K.length - 1; const a = K[Math.max(0, i - 1)], b = K[i];
    let m = Math.floor(lerp(a[1], b[1], clamp((t - a[0]) / Math.max(0.001, b[0] - a[0]))));
    if (t >= 400.46 && t < 498.4) m = 213; if (t >= 394.38 && t < 400.46) m = 212;
    m = (m + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  };
  const titles = [
    [0, 5.9, '<span class="y">500$</span> за одну<br>ночную смену<small>…и 3 правила, которые нельзя нарушать</small>'],
    [266.27, 266.8, 'ТУК'], [267.27, 267.8, 'ТУК'], [268.27, 268.9, 'ТУК'],
    [351.94, 353.2, '<span class="r">ЖАЛЬ.</span>'], [353.2, 355.4, '<span class="r">ТЫ ПОЧТИ ПОВЕРИЛ</span>'],
    [168.89, 170.3, '1'], [170.41, 171.3, '2'], [171.41, 172.1, '5'], [172.17, 173.3, '10'], [183.4, 185.4, '<span class="y">20</span> пакетов'],
    [193.76, 194.3, 'ПИК'], [194.48, 195.1, 'ПИК'], [195.28, 195.9, 'ПИК'],
    [222.98, 224.8, '1…'], [224.86, 225.9, '2…'], [226.02, 227.0, '3…'],
    [390.1, 391.2, 'Часы сломались'], [391.2, 392.3, 'Часы сломались'], [392.3, 393.6, 'Часы сломались'],
    [372.4, 374.6, '<span class="r">ЗАКРЫТО</span>'],
    [478.4, 482.7, ''], [499.2, 501.2, ''],
  ];
  const rules = [[185.6, 190.3, 0], [277.6, 281.4, 1], [380.4, 384.2, 2]];
  const ruleHUD = [[152.2, 241, 0], [255.9, 356, 1], [400.4, 498.4, 2]];
  const RULE_SHORT = ['не смотри в глаза → «хорошего вечера»', 'не открывай холодильную камеру', 'ответь: «часы сломались»'];
  function overlay(t) {
    // часы
    const clockOn = !(t >= 22.05 && t < 24.3) && !(t >= 526.4 && t < 531) && t < 621;
    show(ui.clock, clockOn);
    if (clockOn) { setHTML(ui.clockV, clockAt(t)); ui.clock.classList.toggle('red', (t < 22.05) || (t >= 400.46 && t < 529)); const pulse = t >= 141.9 && t < 143.6 ? 1 + 0.25 * Math.sin(pr(t, 141.9, 143.6) * Math.PI) : t >= 400.46 && t < 402 ? 1 + 0.35 * Math.sin(pr(t, 400.46, 402) * Math.PI) : 1; ui.clock.style.transform = `scale(${pulse})`; ui.clock.style.transformOrigin = '100% 0'; }
    // HUD правила
    const rh = ruleHUD.find(r => t >= r[0] && t < r[1]);
    show(ui.rule, !!rh); if (rh) setHTML(ui.rule, `<b>ПРАВИЛО ${rh[2] + 1}/3</b>${RULE_SHORT[rh[2]]}`);
    // большой стикер: чтение правил 89.5–120.1 + напоминания
    let st = null, hl = -1;
    if (t >= 89.4 && t < 120.1) { st = 1; hl = t < 94 ? -1 : t < 102.4 ? 0 : t < 110.2 ? 1 : 2; }
    const rr = rules.find(r => t >= r[0] && t < r[1]); if (rr) { st = 1; hl = rr[2]; }
    show(ui.sticker, !!st);
    if (st) {
      const a = t >= 89.4 && t < 120.1 ? pr(t, 89.4, 90.0, ease.back) : pr(t, rr[0], rr[0] + 0.4, ease.back);
      const out = t >= 89.4 && t < 120.1 ? pr(t, 119.6, 120.1) : pr(t, rr[1] - 0.4, rr[1]);
      ui.sticker.style.transform = `rotate(${-3 + Math.sin(t) * 0.5}deg) scale(${a * (1 - out)})`;
      ui.stickerP.forEach((p, i) => { p.classList.toggle('hl', i === hl); p.classList.toggle('dim', hl >= 0 && i !== hl); p.style.visibility = (t >= 89.4 && t < 120.1 && i > hl && t >= 94) ? 'hidden' : 'visible'; });
    }
    // телефон: районный чат (30–38.6), голосовой помощник (457–466), финальная вакансия (613.8–622.4)
    let ph = null;
    if (t >= 30 && t < 38.6) {
      ph = `<div class="bar">Районный чат «Окраина»<small>1 248 участников</small></div>
        <div class="msg"><b>Ирина</b>Кто потерял кота? Рыжий, на остановке сидит</div>
        <div class="msg"><b>Сергей К.</b>Опять фонарь у трассы мигает…</div>
        ${t >= 32.6 ? `<div class="msg ad"><b>Объявление</b>СРОЧНО нужен кассир на ОДНУ ночь, с 00:00 до 06:00. Магазин у трассы.<span class="big">500 $ наличными</span></div>` : ''}`;
    }
    if (t >= 455.5 && t < 466) ph = `<div class="assistant">03:33<small>«Три часа тридцать три минуты»</small></div>`;
    if (t >= 613.8 && t < 622.6) ph = `<div class="bar">Вакансии рядом<small>обновлено только что</small></div>
        <div class="msg ad"><b>Ночная смена · магазин у трассы</b>Кассир на одну ночь. Без опыта. Без собеседования.<span class="big">500 $ за ночь</span></div>
        <div class="msg"><b>Подработка</b>Курьер, дневные смены, 1 500 ₽/день</div>`;
    show(ui.phone, !!ph);
    if (ph) {
      setHTML(ui.phoneScr, ph);
      let ty = 0, tx = 0, sc = 1;
      if (t < 40) ty = (1 - pr(t, 30, 30.6, ease.out)) * 100 + pr(t, 38.0, 38.6, ease.in) * 100;
      else if (t < 470) { sc = pr(t, 455.5, 456.1, ease.back); ty = pr(t, 465.4, 466, ease.in) * 100; }
      else { ty = (1 - pr(t, 613.8, 614.4, ease.out)) * 100; tx = -pr(t, 621.4, 622.2, ease.in) * 160; }
      ui.phone.style.transform = `translate(${tx}%, ${ty}%) scale(${sc}) rotate(${tx * 0.08}deg)`;
      if (t >= 32.6 && t < 33.2) ui.phone.style.transform += ` scale(${1 + 0.05 * Math.sin(pr(t, 32.6, 33.2) * Math.PI)})`;
    }
    // карточки
    let card = null;
    if (t >= 22.05 && t < 24.3) card = '⟲ 6 ЧАСОВ НАЗАД';
    if (t >= 543.0 && t < 544.6) card = '';
    show(ui.card, !!card); if (card) setHTML(ui.card, card);
    // крупный текст
    const tt = titles.find(x => t >= x[0] && x[1] > t && x[2]);
    show(ui.title, !!tt);
    if (tt) {
      setHTML(ui.title, tt[2]);
      const p = pr(t, tt[0], tt[0] + 0.18, ease.back);
      ui.title.style.transform = `translateY(-50%) scale(${0.6 + 0.4 * p})`;
      ui.title.style.top = tt[0] < 6 ? '30%' : /^[0-9]/.test(tt[2]) ? '24%' : '45%';
      const plain = tt[2].replace(/<[^>]+>/g, '');
      ui.title.style.fontSize = tt[0] < 6 ? '' : plain.length <= 6 ? 'calc(var(--u) * 18)' : plain.length > 14 ? 'calc(var(--u) * 8)' : '';
    }
    // вспышки и затемнения
    let flash = 0, tint = 0, red = 0;
    if (t >= 22.05 && t < 22.5) flash = 1 - pr(t, 22.05, 22.5);
    if (t >= 495.05 && t < 495.3) flash = 0.7 * (1 - pr(t, 495.05, 495.3));
    if (t >= 498.4 && t < 498.7) flash = 0.8 * (1 - pr(t, 498.4, 498.7));
    if (t >= 351.94 && t < 352.3) flash = 0.35;
    if (t < 0.5) tint = 1 - pr(t, 0, 0.5);
    if (t >= 480 && t < 483.6) tint = pr(t, 480, 483.4);
    if (t >= 527.2 && t < 531.5) tint = t < 530.6 ? pr(t, 527.2, 528.6) : 1 - pr(t, 530.6, 531.5);
    if (t >= 498.4 && t < 527.2) tint = 0.35;
    if (t >= 622.6) tint = pr(t, 622.6, 625.6);
    if (t >= 358.6 && t < 364.6) red = 0.5 + 0.5 * Math.max(0, Math.sin(t * 7.5));
    if (t >= 443 && t < 447.5) red = 0.4 + 0.4 * Math.max(0, Math.sin(t * 8));
    if (t >= 351.94 && t < 355.4) red = 0.8;
    if (t >= 465 && t < 483.6) red = 0.5 + 0.3 * Math.sin(t * 3);
    if (t >= 502.4 && t < 526.4) red = 0.3 + 0.3 * Math.max(0, Math.sin(t * 7));
    if (t >= 600.8 && t < 603.7) red = 0.6;
    ui.flash.style.opacity = flash; ui.tint.style.opacity = tint; ui.red.style.opacity = red;
    // финальная надпись
    fxOverlay(t);
    if (t >= 622.4 && t < END) { show(ui.title, true); setHTML(ui.title, 'НОЧНАЯ СМЕНА<small>подпишись, чтобы не пропустить следующую историю</small>'); ui.title.style.transform = 'translateY(-50%)'; ui.title.style.top = '45%'; ui.title.style.fontSize = ''; ui.title.style.opacity = 1; }
  }

  // ═══════════════════════════ ЭФФЕКТЫ (fx.js) ═══════════════════════════
  const { pulse } = c.FX;
  // дождь: с половины четвёртого до рассвета
  const RAIN = (t) => t >= 355 && t < 529.5 ? Math.min(pr(t, 355, 357), 1 - pr(t, 528.5, 529.5)) : 0;
  const STRIKES = [366.0, 379.0, 397.2, 405.6, 419.2, 437.6, 457.0, 470.6, 488.2, 513.0, 521.6];
  const lightning = (t) => { let L = 0; for (const s0 of STRIKES) L = Math.max(L, pulse(t, s0, 0.14, { attack: 0.02 }), 0.7 * pulse(t, s0 + 0.22, 0.3, { attack: 0.02, release: 0.8 })); return L; };
  // камеры наблюдения
  const CCTV = [[79, 81.6, 'КАМ 01 · ТОРГОВЫЙ ЗАЛ'], [255.9, 259.9, 'КАМ 01 · ТОРГОВЫЙ ЗАЛ'], [364.6, 369.2, 'КАМ 02 · ВХОД'],
    [427, 432.1, 'КАМ 03 · КАССА'], [498.4, 502.4, 'КАМ 01 · ТОРГОВЫЙ ЗАЛ'], [545.2, 548.4, 'КАМ 01 · ТОРГОВЫЙ ЗАЛ']];
  const NOSIG = [499.5, 502.4];
  // цифровые сбои [t, длительность, сила]
  const GLITCH = [[21.7, 0.85, 0.9], [152.25, 0.3, 0.5], [256.5, 0.3, 0.7], [257.8, 0.3, 0.5], [266.27, 0.2, 0.4], [351.94, 0.55, 1],
    [372.4, 0.25, 0.4], [402.82, 0.35, 0.6], [478.4, 0.6, 1], [495.05, 0.3, 0.6], [498.4, 1.1, 1], [600.8, 0.35, 0.7], [608.9, 0.6, 1], [621.4, 0.3, 0.4]];
  // смаз «быстрого поворота» на склейках [t, направление]
  const WHIPS = [[38.6, 1], [49.4, -1], [87, 1], [144.2, -1], [250.5, 1], [557.6, 1], [583.6, -1]];
  // вспышки-воспоминания: [t0, t1, откуда (время мира), стиль]
  const FLASH = [[299.4, 301.8, 57.0, 'sepia'], [548.6, 549.3, 434.2, 'bw'], [549.5, 550.25, 494.85, 'bw'], [550.85, 551.6, 498.45, 'bw'],
    [601.5, 602.1, 290.0, 'bw'], [602.1, 602.7, 478.7, 'bw']];
  // «удар» зумом на пиках
  const PUNCH = [152.25, 266.27, 267.27, 268.27, 351.94, 402.82, 478.4, 495.05, 600.8, 608.9];
  const inR = (t, a, b) => t >= a && t < b;
  const remap = (t) => { const f = FLASH.find(f => inR(t, f[0], f[1])); return f ? f[2] + (t - f[0]) : t; };
  const camFx = (t) => {
    let e = 0; for (const p0 of PUNCH) if (t >= p0 && t < p0 + 0.7) e = Math.max(e, Math.min(1, (t - p0) / 0.05) * Math.pow(1 - (t - p0) / 0.7, 2));
    return { fov: 1 - 0.12 * e, shake: 0.25 * e };
  };
  function fx(t) {
    const o = { grain: 0.035, vignette: 0.35 };
    const cam = CCTV.find(x => inR(t, x[0], x[1])); if (cam) o.cctv = 1;
    let g = 0; for (const [a, d, amp] of GLITCH) g = Math.max(g, amp * pulse(t, a, d, { attack: 0.03, release: 0.6 }));
    const fl = FLASH.find(f => inR(t, f[0], f[1]));
    for (const f of FLASH) g = Math.max(g, 0.5 * (pulse(t, f[0] - 0.06, 0.14) + pulse(t, f[1] - 0.08, 0.14)));
    if (fl) { o[fl[3]] = 1; o.vignette = 0.6; o.grain = 0.07; }
    if (inR(t, NOSIG[0], NOSIG[1])) o.noSignal = 1;
    if (inR(t, 256.5, 257.8)) g = Math.max(g, 0.25);
    o.glitch = g;
    for (const [w, dir] of WHIPS) { const d = Math.abs(t - w); if (d < 0.2) o.whip = dir * (1 - d / 0.2); }
    o.ca = inR(t, 400.4, 498.4) ? 0.35 : inR(t, 502.4, 527) ? 0.5 : inR(t, 600.8, 610.2) ? 0.4 : 0;
    const L = lightning(remap(t)); if (L > 0) o.exposure = 1 + 0.35 * L;
    return o;
  }
  // ── слои эффектов: CCTV, схема, штампы
  const pad = (n) => String(n).padStart(2, '0');
  const MAPS = [[80.9, 87.0, 'big'], [266.1, 277.4, 'cold'], [281.6, 294.3, 'cold'], [408.3, 436.3, 'track'], [510.6, 526.4, 'track']];
  const STAMPS = [[241.7, 245.4, 0, 'ok'], [355.5, 358.5, 1, 'ok'], [463.4, 466.6, 2, 'bad']];
  const RULE_TXT = ['Не смотреть в глаза красной кепке. Сказать «хорошего вечера».', 'Не открывать холодильную камеру. Там никого нет.', 'Никогда не называть точное время.'];
  const mapEl = (id) => ui.map.querySelector('#' + id);
  const M = { shelf1: mapEl('m-shelf1'), shelf2: mapEl('m-shelf2'), fridge: mapEl('m-fridge'), counter: mapEl('m-counter'), cold: mapEl('m-cold'),
    lShelf: mapEl('l-shelf'), lFridge: mapEl('l-fridge'), lCounter: mapEl('l-counter'), lCold: mapEl('l-cold'), hero: mapEl('m-hero'), threat: mapEl('m-threat'), trail: mapEl('m-trail') };
  const cls = (el, name, on) => { const key = el.id + name; const v = on ? 1 : 0; if (cache2.get(key) !== v) { el.classList.toggle(name, on); cache2.set(key, v); } };
  const cache2 = new Map();
  const dot = (el, x, z) => { el.setAttribute('cx', x.toFixed(2)); el.setAttribute('cy', z.toFixed(2)); };
  function fxOverlay(t) {
    // CCTV-интерфейс
    const cam = CCTV.find(x => inR(t, x[0], x[1]));
    show(ui.cctv, !!cam);
    if (cam) {
      show(ui.clock, false); show(ui.rule, false);
      setHTML(ui.cctvCam, cam[2]);
      const hm = clockAt(t), sec = pad(Math.floor((t * 1.0) % 60));
      setHTML(ui.cctvTs, `${hm}:${sec}<small>14.11 · НОЧЬ</small>`);
      ui.cctvRec.style.visibility = Math.floor(t * 1.6) % 2 ? 'hidden' : 'visible';
    }
    show(ui.nosig, inR(t, NOSIG[0] + 0.3, NOSIG[1]));
    // схема магазина
    const mp = MAPS.find(x => inR(t, x[0], x[1]));
    show(ui.map, !!mp);
    if (mp) {
      const big = mp[2] === 'big';
      cls(ui.map, 'big', big);
      const a = pr(t, mp[0], mp[0] + 0.35, ease.back), z = pr(t, mp[1] - 0.3, mp[1]);
      ui.map.style.transform = `scale(${a * (1 - z)})`;
      const onShelf = big && t >= 81.9, onFridge = big && t >= 83.8, onCounter = big && t >= 85.7 || mp[2] === 'track';
      cls(M.shelf1, 'on', onShelf); cls(M.shelf2, 'on', onShelf); cls(M.lShelf, 'on', onShelf);
      cls(M.fridge, 'on', onFridge); cls(M.lFridge, 'on', onFridge); cls(M.counter, 'on', onCounter); cls(M.lCounter, 'on', onCounter);
      const coldOn = mp[2] === 'cold' && Math.sin(t * 6) > -0.2;
      cls(M.cold, 'on', coldOn); M.lCold.style.display = mp[2] === 'cold' ? '' : 'none';
      // точки: герой и угроза — из реальных позиций персонажей
      if (hero.group.visible) dot(M.hero, hero.group.position.x, hero.group.position.z); else dot(M.hero, -99, 0);
      if (mp[2] === 'track' && rain.group.visible) {
        const rx = rain.group.position.x, rz = rain.group.position.z; dot(M.threat, rx, rz);
        // след: от входа до текущей точки
        const pts = []; for (let i = 0; i <= 12; i++) { const tt = lerp(mp[0], t, i / 12); const f = mp[0] < 500 ? pr(tt, 411.6, 431.2, ease.linear) : pr(tt, 510.6, 523.2, ease.linear);
          pts.push(mp[0] < 500 ? `${lerp(4.75, rx, f).toFixed(2)},${lerp(10, rz, f).toFixed(2)}` : `${lerp(-5.6, rx, f).toFixed(2)},${lerp(-0.35, rz, f).toFixed(2)}`); }
        M.trail.setAttribute('points', pts.join(' '));
        M.threat.setAttribute('r', (0.75 + 0.15 * Math.sin(t * 8)).toFixed(2));
      } else if (mp[2] === 'track' && mp[0] > 500) {
        // в темноте его не видно — только «шаги» (лужи) приближаются к прилавку
        const x = lerp(-5.6, -7.8, pr(t, 510.6, 523.2, ease.linear)); dot(M.threat, x, -0.35); M.trail.setAttribute('points', `-5.6,-0.35 ${x.toFixed(2)},-0.35`);
        M.threat.setAttribute('r', (0.75 + 0.15 * Math.sin(t * 8)).toFixed(2));
      } else { dot(M.threat, -99, 0); M.trail.setAttribute('points', ''); }
    }
    // штамп правила
    const sp = STAMPS.find(x => inR(t, x[0], x[1]));
    show(ui.stamp, !!sp);
    if (sp) {
      setHTML(ui.stampB, `ПРАВИЛО ${sp[2] + 1}/3`); setHTML(ui.stampTxt, RULE_TXT[sp[2]]);
      setHTML(ui.stampSeal, sp[3] === 'ok' ? 'ВЫПОЛНЕНО ✓' : 'НАРУШЕНО ✗');
      cls(ui.stampSeal, 'ok', sp[3] === 'ok'); cls(ui.stampSeal, 'bad', sp[3] !== 'ok');
      const a = pr(t, sp[0], sp[0] + 0.35, ease.out), z = pr(t, sp[1] - 0.3, sp[1]);
      ui.stamp.style.transform = `translateX(${(1 - a) * 120 + z * 120}%) rotate(2deg)`;
      const sl = pr(t, sp[0] + 0.55, sp[0] + 0.75, ease.in);
      ui.stampSeal.style.opacity = sl > 0 ? 1 : 0;
      ui.stampSeal.style.transform = `rotate(-12deg) scale(${lerp(2.4, 1, sl)})`;
    }
  }
  // цветные слова в субтитрах: опасность — красным, числа и деньги — жёлтым
  const DNG = /^(нельзя|никогда|никого|не открывай|стук|стуч|тьм|темнот|кромешн|мокр|дождевик|жёлт|капюшон|лица|страх|ужас|треск|парализ|жаль|паник|замёрз|захлопн|холодильн(ую|ой) камер)/i;
  const HOT = /^(\d|пятьсот|баксов|долларов|наличными|правил|час(а|ов)?$|три$|тридцать|ноль|два$|двадцать|половине|четвёртого|пятнадцать)/i;
  const subCache = new Map();
  function colorSubs(text) {
    if (subCache.has(text)) return subCache.get(text);
    const out = text.split(/(\s+)/).map(w => {
      const bare = w.replace(/^[«"(—–-]+/, '');
      if (!bare.trim()) return w;
      if (DNG.test(bare)) return `<span class="dng">${w}</span>`;
      if (HOT.test(bare)) return `<span class="hot">${w}</span>`;
      return w;
    }).join('');
    subCache.set(text, out); return out;
  }

  // субтитры не дублируем, когда реплика уже в пузыре/на экране
  const noSubs = [[0, 5.9], [65.9, 73.91], [221.38, 222.96], [439.34, 442.71], [571.81, 573.79], [575.09, 579.14], [286.6, 294.3], [351.9, 355.4], [390.1, 393.6], [461.6, 465.4], [622.4, END]];
  return { duration: END, sfx, world, overlay, noSubs, fx, remap, camFx, colorSubs };
}
