// «Лыжники против атомной программы» — Shorts 1080×1920, cut to the voice. Second teaser for the documentary.
// Real history: Operation Gunnerside, the night of 27–28 February 1943 — nine Norwegian commandos reach the Vemork plant
// through the gorge and a cable tunnel, destroy about 500 kg of heavy water and leave without a shot. The British glider
// raid of November 1942 (Operation Freshman) ended with no one coming back. No symbols, no real likenesses.
import { clamp, lerp, seg, ss, eo, ei, eio, back, hash, TAU } from '/core/lib.js';
import { g, push, pop, translate, rotate, scale, shape, fillOnly, stroke, ell, arc, rr, rect, spline, dot, text, reset } from './toon.js';
import { puppet } from './countries.js';
import { W, H, INK, I, PAL, C, q, wt, L0, L1, S, cam, shake, tint, defPatch, patchOn, arrow, ring, lab, fx, note, stampAt, counter, sheet, slam, year, mode, pop01, fadeIO, ev, finish, DUR } from './core.js';

defPatch('norway', [[5, 59], [5, 62.3], [8, 63.5], [11, 64.8], [14, 67], [16, 68.8], [19, 69.9], [25, 71], [30, 70], [28, 69.5], [20, 68.6], [17, 67.5], [14, 65.5], [12.3, 63], [12.2, 60], [11.3, 59.1], [8, 58]]);
const act = (t0, t1, f) => fx(t0, t1, f, 1);
const big = (s, x, y, size, col = INK) => text(s, x, y, { font: `400 ${size}px "Russo One"`, fill: col });
const snow = (t, n = 80, a = .85) => { for (let i = 0; i < n; i++) { const x = (hash(i) * W + Math.sin(t * .7 + i) * 40) % W, y = (hash(i * 3) * H + t * (60 + hash(i * 5) * 90)) % H; dot(x, y, 3 + hash(i * 7) * 5, `rgba(255,255,255,${a})`); } };
const skier = (x, y, s = 1, t = 0, i = 0) => { push(); translate(x, y); scale(s); const b = Math.sin(t * 9 + i) * 3; stroke([[-26, 46 + b * .2], [30, 40]], 5, { line: '#7a5134' }); I.person('#e9eef5', '#f6e4c4'); stroke([[16, 0], [30, 46]], 4, { line: '#3e4238' }); pop(); };
function pathPt(P, u) { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const tg = L[L.length - 1] * clamp(u);
  for (let i = 1; i < P.length; i++) if (L[i] >= tg) { const f = (tg - L[i - 1]) / (L[i] - L[i - 1] || 1); return [lerp(P[i - 1][0], P[i][0], f), lerp(P[i - 1][1], P[i][1], f)]; } return P[P.length - 1]; }

// ═══ l001 — February 1943, nine men on skis ═══
patchOn('norway', -1);
cam(0, 9, 61, 1.25, .01);
cam(1.5, 8.6, 60.0, 2.6, 7.2);
tint(0, L1(1) + .3, '#0a0a24', .45);
year(wt(1, 'Февраль'), 1943.1, 'ФЕВРАЛЬ 1943');
mode(wt(1, 'норвежцев'), wt(6, 'если'), 'real');
note({ t: .1, off: wt(1, 'зависит') + .2, x: 540, y: 560, w: 900, h: 260, tilt: -.03, lines: [{ t: '9 ЛЫЖНИКОВ', f: '400 96px "Russo One"', c: INK, lh: 108 }, { t: 'ПРОТИВ АТОМНОЙ', f: '400 64px "Russo One"', c: PAL.redD, lh: 74 }, { t: 'ПРОГРАММЫ', f: '400 64px "Russo One"', c: PAL.redD, lh: 74 }] });
lab('Норвегия', 9.5, 62.2, wt(1, 'норвежцев'), wt(1, 'завод'), { nodot: true, size: 46 });
act(wt(1, 'норвежцев') - .3, L1(1) + .3, t => { for (let i = 0; i < 9; i++) { const u = eio(seg(t, wt(1, 'норвежцев') + i * .12, L1(1) + .2)); const [x, y] = S(lerp(6.4, 8.25, u) - (i % 3) * .12, 60.15 - Math.floor(i / 3) * .07); skier(x, y, .95 * pop01(t, wt(1, 'норвежцев') - .3 + i * .05), t, i); } });
act(wt(1, 'завод') - .1, L1(1) + .3, t => { const [x, y] = S(8.5, 59.87); push(); translate(x + 30, y); scale(.9 * pop01(t, wt(1, 'завод'))); I.factory(); pop();
  if (t > wt(1, 'атомная')) { push(); translate(x + 40, y - 150); scale(.8 * pop01(t, wt(1, 'атомная'))); I.atom(t); pop(); } });
lab('Веморк', 8.5, 59.87, wt(1, 'завод'), L1(1) + .3, { size: 44, dx: -170, dy: 40 });
fx(0, L1(1) + .3, t => snow(t, 70), 2);

// ═══ l002–l005 — the gorge at night (one sheet) ═══
const tVem = wt(2, 'Веморк'), tBr = wt(2, 'мост'), tBrit = wt(2, 'Британцы'), tNot = wt(2, 'не');
const tNight = wt(3, 'Ночью'), tDown = wt(3, 'спускаются'), tRiver = wt(3, 'переходят'), tClimb = wt(3, 'карабкаются');
const tTun = wt(4, 'тоннель'), tIn = wt(4, 'пробираются'), tBomb = wt(4, 'взрывчатку'), tOut = wt(4, 'уходят');
const tBoom = wt(5, 'Взрыв') + .15, tShot = wt(5, 'выстрела'), tDead = wt(5, 'погибшего');
const ROUTE = [[80, 640], [300, 650], [345, 760], [300, 880], [360, 1000], [310, 1120], [400, 1250], [540, 1275], [650, 1270], [680, 1150], [668, 1020], [690, 900], [700, 830]];
const INSIDE = [[700, 830], [760, 800], [830, 760]];
const ESC = [[700, 830], [680, 1000], [660, 1270], [520, 1280], [380, 1260], [200, 1290], [-120, 1300]];
sheet(L0(2) - .2, L1(5) + .3, (t) => {
  const sky = g.createLinearGradient(0, 0, 0, 900); sky.addColorStop(0, '#05061a'); sky.addColorStop(1, '#1c2a5a'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = sky; g.fillRect(0, 0, W, H); reset();
  for (let i = 0; i < 60; i++) dot(hash(i * 2.1) * W, hash(i * 3.7) * 560, 2 + hash(i) * 2, `rgba(255,255,255,${.5 + .5 * Math.sin(t * 2 + i)})`);
  shape([[0, 560], [200, 470], [420, 520], [700, 430], [900, 500], [1080, 450], [1080, 700], [0, 700]], { fill: '#2a3360', lw: 6 });                  // far mountains
  shape([[0, 640], [330, 650], [355, 740], [310, 900], [370, 1040], [320, 1180], [420, 1300], [0, 1300]], { fill: '#3a3f4f', lw: 7, shade: () => fillOnly(rect(0, 640, 400, 14), '#eef2f8', { boil: .3 }) });   // left cliff with snow
  shape([[1080, 700], [700, 700], [680, 820], [700, 980], [660, 1120], [690, 1300], [1080, 1300]], { fill: '#3a3f4f', lw: 7, shade: () => fillOnly(rect(680, 700, 400, 14), '#eef2f8', { boil: .3 }) });   // right cliff
  fillOnly(rect(0, 1295, W, 700), '#141a30', { boil: 0 }); shape(rr(380, 1268, 340, 30, 12), { fill: '#bcd2e8', lw: 6 }); text('ЛЁД', 550, 1240, { font: '900 26px Nunito', fill: 'rgba(230,240,255,.7)' });
  // the plant on the right cliff
  const burnt = t > tBoom; push(); translate(880, 640); scale(1.6); if (burnt) translate((hash(Math.floor(t * 24)) - .5) * 8 * (1 - seg(t, tBoom, tBoom + .8)), 0); I.factory(burnt ? '#3e3a36' : '#8a6a55'); pop();
  if (t > tVem) { push(); translate(900, 900); scale(pop01(t, tVem)); I.card(300, 80, [{ t: 'ВЕМОРК', f: '400 46px "Russo One"', c: INK }], { clip: false, pin: false }); pop(); }
  // the guarded suspension bridge with a sweeping searchlight
  if (t > tBr - .2) { const p = pop01(t, tBr - .2); stroke([[330, 650], [540, 700], [700, 700]], 8, { line: INK }); stroke(spline([[330, 600], [515, 680], [700, 640]], false), 4, { line: '#6b7280' });
    for (const x of [460, 600]) puppet({ side: 'gr', x, y: 700, s: .16 * p, t: q(t), mood: 'deadpan', look: [Math.sin(t + x) * .6, .2] });
    const a = Math.sin(t * .9) * .6 + 1.7; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(255,236,170,.16)'; g.beginPath(); g.moveTo(540, 690); g.lineTo(540 + Math.cos(a - .15) * 900, 690 + Math.sin(a - .15) * 900); g.lineTo(540 + Math.cos(a + .15) * 900, 690 + Math.sin(a + .15) * 900); g.fill(); reset(); dot(540, 690, 10, PAL.goldL); }
  // Operation Freshman (1942): the earlier British attempt
  if (t > tBrit && t < L1(2) + .4) { const a = fadeIO(t, tBrit, L1(2) + .4, .3); g.save(); g.globalAlpha = a; push(); translate(540, 420); rotate(-.02); scale(pop01(t, tBrit));
    I.card(860, 200, [{ t: 'КАК БЫЛО · НОЯБРЬ 1942', f: '900 32px Nunito', c: PAL.blue, lh: 50 }, { t: 'ОПЕРАЦИЯ «ФРЕШМАН»', f: '400 54px "Russo One"', lh: 70 }, { t: t > tNot ? 'никто не вернулся' : '', f: '900 34px Nunito', c: PAL.redD, lh: 46 }]); pop(); g.restore(); }
  // the route: down the left wall, over the ice, up the right wall, into the tunnel, then away
  if (t > tDown - .3) { const u = seg(t, tDown, tTun), dn = Math.floor(ROUTE.length * u); const done = ROUTE.slice(0, Math.max(2, dn + 1)); for (let i = 0; i < done.length - 1; i += 1) if (i % 2 === 0) stroke([done[i], done[i + 1]], 5, { line: 'rgba(240,244,255,.6)' }); }
  if (t > tTun - .3) { const p = pop01(t, tTun - .3); shape(ell(700, 832, 34 * p, 26 * p, 20), { fill: '#05060c', lw: 6 }); if (t > tTun) { push(); translate(560, 900); scale(pop01(t, tTun)); I.card(260, 66, [{ t: 'ТОННЕЛЬ', f: '400 36px "Russo One"', c: INK }], { clip: false, pin: false }); pop(); } }
  for (let i = 0; i < 9; i++) { const d = i * .22; let pos = null, vis = true;
    if (t < tDown) pos = [lerp(-60, 260, eio(seg(t, tNight - .5, tDown))) - i * 26, 625];
    else if (t < tIn + d) pos = pathPt(ROUTE, eio(seg(t, tDown + d, tTun + d)));
    else if (t < tOut + d) { const u = seg(t, tIn + d, tIn + d + 1.2); pos = pathPt(INSIDE, u); vis = u < .95; }
    else pos = pathPt(ESC, eio(seg(t, tOut + d, tOut + d + 3)));
    if (t > tNight - .6 && vis) skier(pos[0], pos[1] - 52, .85, t, i); }
  if (t > tBomb && t < tBoom) { for (let k = 0; k < 3; k++) { shape(rr(800 + k * 40, 760, 30, 40, 4), { fill: '#b8323a', lw: 4 }); if (Math.sin(t * 12) > 0) dot(815 + k * 40, 754, 6, '#ff4a3a'); } }
  // the explosion
  if (t > tBoom) { const u = seg(t, tBoom, tBoom + 1.4); for (let k = 0; k < 14; k++) dot(880 + Math.cos(k * 1.3) * 260 * u, 640 + Math.sin(k * 2.1) * 140 * u - 120 * u, 70 * (1 - u) + 12, k % 2 ? 'rgba(255,138,42,.85)' : 'rgba(255,214,90,.8)');
    for (let k = 0; k < 6; k++) { const v = ((t - tBoom) * .3 + k / 6) % 1; dot(880 + Math.sin(k * 2 + t) * 40, 560 - v * 420, 60 * (1 - v) + 20, `rgba(60,60,64,${.55 * (1 - v)})`); }
    const f = 1 - seg(t, tBoom, tBoom + .5); if (f > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,240,200,${.8 * f})`; g.fillRect(0, 0, W, H); reset(); } }
  snow(t, 60, .7);
}, { noTL: false, bg: '#05061a', overlays: true });
year(tBrit, 1942.85, 'НОЯБРЬ 1942'); year(tNight, 1943.15, '28 ФЕВРАЛЯ 1943');
ev(tVem, 'card'); ev(tBr, 'pop'); ev(tBrit, 'card'); ev(tTun, 'pop'); ev(tBomb, 'tickbomb'); ev(tBoom, 'boom'); shake(tBoom, 22, .6);
counter({ t: tBoom + 1, to: 500, d: 1.6, label: 'КГ ТЯЖЁЛОЙ ВОДЫ', fmt: v => '≈ ' + Math.round(v), x: 540, y: 420, off: tShot - .3 });
note({ t: tShot, off: L1(5) + .3, x: 300, y: 420, w: 460, h: 150, tilt: -.03, lines: [{ t: '0', f: '400 86px "Russo One"', c: PAL.blue, lh: 90 }, { t: 'ВЫСТРЕЛОВ', f: '900 32px Nunito', lh: 40 }] });
note({ t: tDead, off: L1(5) + .3, x: 780, y: 420, w: 460, h: 150, tilt: .03, lines: [{ t: '0', f: '400 86px "Russo One"', c: PAL.blue, lh: 90 }, { t: 'ПОГИБШИХ', f: '900 32px Nunito', lh: 40 }] });

// ═══ l006 — what if Germany had the bomb ═══
mode(wt(6, 'если'), DUR, 'alt');
cam(L0(6) - .4, 14, 51.5, 1.15, .01);
tint(L0(6) - .3, L1(6) + .4, '#3a0a14', .45);
stampAt({ t: wt(6, 'если'), off: L1(6) + .2, label: 'ЧТО ЕСЛИ?', col: PAL.red, x: 540, y: 560, size: 96, w: 640, h: 180, sc: 1.1 });
act(wt(6, 'Германии') - .1, L1(6) + .3, t => { const [x, y] = S(13.4, 52.5), p = pop01(t, wt(6, 'Германии') - .1);
  puppet({ side: 'de', x, y: y + 230, s: .42 * p, t: q(t), mood: 'smug', look: [.3, -.4], armR: { h: [110, -230], bend: 10 } });
  if (t > wt(6, 'бомба')) { const gp = .5 + .5 * Math.sin(t * 8); push(); translate(x + 100, y - 230); for (const [r, a] of [[170, .14], [120, .2]]) fillOnly(ell(0, 0, r * (1 + .1 * gp), r * .8, 30), `rgba(255,120,60,${a})`, { boil: .6 }); scale(1.5 * pop01(t, wt(6, 'бомба'))); I.bomb(); pop(); } });
fx(wt(6, 'бомба') + .3, L1(6) + .3, t => { push(); translate(540, 1150); scale(pop01(t, wt(6, 'бомба') + .3)); big('?', 0, 0, 260, PAL.goldL); pop(); }, 2);
ev(wt(6, 'бомба'), 'hit');

// ═══ l007 — the full film ═══
sheet(L0(7) - .2, DUR + 1, (t) => {
  fillOnly(rect(0, 0, W, H), PAL.blueD, { boil: 0 });
  for (let i = 0; i < 26; i++) stroke([[0, i * 80 + 20], [W, i * 80 + 50]], 3, { line: '#26386f' });
  const p = pop01(t, L0(7)), tc = wt(7, 'канале');
  push(); translate(540, 760); rotate(-.025); scale(p);
  I.card(920, 760, [{ t: 'ПОЛНЫЙ ФИЛЬМ · 10 МИНУТ', f: '900 38px Nunito', c: PAL.red, lh: 90 }, { t: 'ЧТО ЕСЛИ БЫ', f: '400 76px "Russo One"', lh: 92 }, { t: 'ГЕРМАНИЯ', f: '400 76px "Russo One"', lh: 92 }, { t: 'ВЫИГРАЛА ВОЙНУ?', f: '400 76px "Russo One"', c: PAL.redD, lh: 92 }, { t: '', lh: 240 }]);
  const pl = 1 + .06 * Math.sin(t * 6); push(); translate(0, 230); scale(pl); shape(ell(0, 0, 90, 90, 40), { fill: '#d4202a', lw: 7 }); shape([[-28, -42], [-28, 42], [44, 0]], { fill: '#fff', lw: 5 }); pop();
  pop();
  if (t > tc) { push(); translate(540, 280); scale(pop01(t, tc)); big('КАНАЛ «А ЧТО ЕСЛИ?»', 0, 0, 60, '#fff'); pop(); }
  if (t > wt(7, 'Ответ')) { const b = Math.sin(t * 7) * 14; push(); translate(540, 1240 + b); scale(pop01(t, wt(7, 'Ответ'))); I.card(720, 110, [{ t: '↓ ССЫЛКА НА ФИЛЬМ НИЖЕ', f: '400 44px "Russo One"', c: PAL.redD }], { clip: false, pin: false }); pop(); }
}, { noTL: true, bg: PAL.blueD });
ev(L0(7), 'whoosh'); ev(wt(7, 'Ответ'), 'pop'); ev(wt(7, 'канале'), 'hit');

finish();
