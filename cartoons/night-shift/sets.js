// sets.js — декорации «Ночной смены»: магазин (внутри и снаружи), парковка, трасса, комната героя.
// Единицы — studs. Магазин: пол x∈[-14,14], z∈[-10,10]; фасад (окно, дверь) на z=+10, улица в +Z.
import * as THREE from 'three';
import * as RIG from './roblox_rig.js';
const { hash } = RIG;

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
function bx(w, h, d, m, x = 0, y = 0, z = 0, parent) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// ───────────────────────── Магазин ─────────────────────────
export function buildStore(scene) {
  const S = new THREE.Group(); scene.add(S);
  const H = 9; // высота стен

  // Пол — кафель
  const tile = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d9dcd6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c4c8c0'; g.fillRect(0, 0, w / 2, h / 2); g.fillRect(w / 2, h / 2, w / 2, h / 2);
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); g.strokeRect(0, 0, w / 2, h / 2);
  }, [7, 5]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 20), std('#fff', { map: tile, roughness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true; S.add(floor);

  // Стены: внутри светлые, снаружи — бело-синий фасад
  const wallIn = std('#E9E4D4'), wallOut = std('#F1F1EE');
  const stripe = std('#2C63B8');
  bx(28, H, 0.5, wallIn, 0, H / 2, -10.25, S);                 // задняя
  bx(0.5, H, 20.5, wallIn, -14.25, H / 2, 0, S);               // левая
  bx(0.5, H, 20.5, wallIn, 14.25, H / 2, 0, S);                // правая
  // фасад z=+10: окно x∈[-13,1], дверь x∈[3,6.5]
  bx(1, H, 0.5, wallOut, -13.75, H / 2, 10.25, S);
  bx(2, H, 0.5, wallOut, 2, H / 2, 10.25, S);
  bx(7.5, H, 0.5, wallOut, 10.25, H / 2, 10.25, S);
  bx(14, 1.2, 0.5, wallOut, -6, 0.6, 10.25, S);                 // под окном
  bx(14, 1.5, 0.5, wallOut, -6, H - 0.75, 10.25, S);            // над окном
  bx(3.5, 2, 0.5, wallOut, 4.75, H - 1, 10.25, S);              // над дверью
  bx(29, 0.8, 0.1, stripe, 0, H - 0.4, 10.55, S);               // синяя полоса
  // крыша / потолок
  const ceil = bx(29, 0.4, 21, std('#d8d6cc'), 0, H + 0.2, 0, S); ceil.castShadow = false;
  bx(29.4, 0.6, 21.4, std('#5b6370'), 0, H + 0.7, 0, S);
  // плинтус внутри
  bx(28, 0.3, 0.1, std('#7f8a96'), 0, 0.15, -9.98, S);

  // Окно (стекло) и рама
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#9fc4e0', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false });
  const frameM = std('#4a5260');
  const win = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.3), glassM); win.position.set(-6, 4.35, 10.2); S.add(win);
  for (const x of [-13, -8.33, -3.67, 1]) bx(0.25, 6.3, 0.35, frameM, x, 4.35, 10.2, S);
  bx(14, 0.25, 0.35, frameM, -6, 1.2, 10.2, S); bx(14, 0.25, 0.35, frameM, -6, 7.5, 10.2, S);
  // надпись на стекле «24 ЧАСА» (видна изнутри зеркально — делаем двустороннюю наклейку снаружи)
  const decal = RIG.createLabel({ w: 4.2, h: 1, bg: null, draw: (g, W, H2) => {
    g.fillStyle = '#E0322B'; g.font = 'bold 150px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24 ЧАСА', W / 2, H2 / 2);
  } });
  decal.position.set(-10.6, 6.6, 10.24); S.add(decal);

  // Дверь (стеклянная, шарнир на x=3)
  const door = new THREE.Group(); door.position.set(3, 0, 10.2); S.add(door);
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6.8), glassM); dg.position.set(1.65, 3.5, 0); door.add(dg);
  for (const [w, h, x, y] of [[0.22, 7, 0.1, 3.5], [0.22, 7, 3.4, 3.5], [3.5, 0.22, 1.75, 0.1], [3.5, 0.22, 1.75, 6.95], [3.5, 0.5, 1.75, 1.2]])
    bx(w, h, 0.25, frameM, x, y, 0, door);
  bx(0.15, 1.6, 0.4, std('#c9ccd1', { metalness: 0.7, roughness: 0.3 }), 3.0, 3.6, 0.1, door);   // ручка
  const openSign = RIG.createLabel({ w: 1.6, h: 0.8, bg: '#1f8f43', color: '#fff', font: 'bold 110px Rubik, Arial', text: 'ОТКРЫТО', doubleSide: true });
  openSign.position.set(1.7, 4.6, 0.16); door.add(openSign);

  // Колокольчик над дверью (на пружине)
  const bell = new THREE.Group(); bell.position.set(4.75, 7.55, 9.7); S.add(bell);
  bx(0.06, 0.5, 0.06, std('#333'), 0, -0.25, 0, bell);
  const bellCup = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.38, 0.5, 20, 1, true), std('#D9A62E', { metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide }));
  bellCup.position.y = -0.7; bellCup.castShadow = true; bell.add(bellCup);

  // ── Касса: прилавок буквой П, открыт назад (z<1), под ним можно спрятаться
  const counter = new THREE.Group(); counter.position.set(-8, 0, 2); S.add(counter);
  const ctrM = std('#7A4A2B'), ctrTop = std('#D9D2C3', { roughness: 0.4 });
  bx(8.4, 0.3, 2.6, ctrTop, 0, 3.15, 0, counter);               // столешница
  bx(8.4, 3.0, 0.3, ctrM, 0, 1.5, 1.15, counter);               // передняя панель (к покупателю)
  bx(0.3, 3.0, 2.6, ctrM, -4.05, 1.5, 0, counter);              // бока
  bx(0.3, 3.0, 2.6, ctrM, 4.05, 1.5, 0, counter);
  const ctrFront = RIG.createLabel({ w: 8, h: 1.1, bg: '#2C63B8', draw: (g, W, H2) => {
    g.fillStyle = '#fff'; g.font = 'bold 130px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('КАССА', W / 2, H2 / 2 + 6);
  } });
  ctrFront.position.set(0, 2.1, 1.31); counter.add(ctrFront);
  // кассовый аппарат
  const reg = new THREE.Group(); reg.position.set(1.6, 3.3, -0.2); counter.add(reg);
  bx(2.0, 0.7, 1.6, std('#3c4048'), 0, 0.35, 0, reg);
  bx(1.8, 0.2, 0.9, std('#262a30'), 0, 0.8, 0.2, reg);
  const regScreen = RIG.createLabel({ w: 1.2, h: 0.45, bg: '#0c1a10', emissive: true, draw: (g, W, H2) => {
    g.fillStyle = '#5BFF8A'; g.font = 'bold 120px JetBrains Mono, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('0.00', W / 2, H2 / 2 + 6);
  } });
  regScreen.position.set(0, 1.2, -0.25); regScreen.rotation.x = -0.25;
  bx(1.3, 0.6, 0.15, std('#3c4048'), 0, 1.2, -0.33, reg);
  regScreen.position.z = -0.24; reg.add(regScreen);
  // монитор (со стикером)
  const mon = new THREE.Group(); mon.position.set(-2.2, 3.3, -0.3); counter.add(mon);
  bx(0.5, 0.15, 0.5, std('#222'), 0, 0.08, 0, mon); bx(0.2, 0.9, 0.2, std('#222'), 0, 0.55, 0, mon);
  bx(2.4, 1.6, 0.2, std('#1b1d22'), 0, 1.6, 0, mon);
  const monScreen = RIG.createLabel({ w: 2.2, h: 1.4, bg: '#0d2a4a', emissive: true, draw: (g, W, H2) => {
    g.fillStyle = '#1f5f9e'; g.fillRect(0, 0, W, 50); g.fillStyle = '#cfe6ff'; g.font = 'bold 34px Rubik, Arial'; g.fillText('КАССА №1 · СМЕНА', 14, 36);
    g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 4; i++) g.fillRect(16, 80 + i * 40, W - 32 - (i % 2) * 90, 18);
  } });
  monScreen.position.set(0, 1.6, 0.11); mon.add(monScreen);
  // стикер на мониторе (жёлтый)
  const sticker = RIG.createLabel({ w: 0.75, h: 0.75, bg: '#FFE45C', draw: (g, W, H2) => {
    g.fillStyle = '#333'; g.font = '44px Caveat, cursive';
    ['ПРАВИЛА:', '1. кепка…', '2. 2:00…', '3. 3:33…'].forEach((l, i) => g.fillText(l, 18, 58 + i * 52));
  } });
  sticker.position.set(0.85, 1.25, 0.13); sticker.rotation.z = -0.08; mon.add(sticker);
  // сканер
  const scanner = new THREE.Group(); scanner.position.set(-0.3, 3.3, 0.35); counter.add(scanner);
  bx(1.1, 0.12, 1.1, std('#202226'), 0, 0.06, 0, scanner);
  const scanGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), glow('#3a0a0a'));
  scanGlass.rotation.x = -Math.PI / 2; scanGlass.position.y = 0.13; scanner.add(scanGlass);
  // телефон на прилавке
  const phone = new THREE.Group(); phone.position.set(0.5, 3.32, 0.2); counter.add(phone);
  bx(0.55, 0.06, 1.0, std('#111'), 0, 0.03, 0, phone);
  const phoneScreenM = glow('#05070a');
  const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.9), phoneScreenM);
  phoneScreen.rotation.x = -Math.PI / 2; phoneScreen.position.y = 0.065; phone.add(phoneScreen);
  const phoneLight = new THREE.PointLight('#9fd0ff', 0, 7, 1.6); phoneLight.position.y = 0.6; phone.add(phoneLight);
  // ключи менеджера на прилавке
  const keys = new THREE.Group(); keys.position.set(-1.35, 3.32, 0.55); counter.add(keys);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 20), std('#bbb', { metalness: 0.9, roughness: 0.25 }));
  ring.rotation.x = Math.PI / 2; keys.add(ring);
  for (let i = 0; i < 3; i++) { const k = bx(0.08, 0.03, 0.42, std(['#c9a13a', '#bbb', '#9aa'][i], { metalness: 0.8, roughness: 0.3 }), Math.cos(i * 1.4) * 0.3, 0.01, Math.sin(i * 1.4) * 0.3 + 0.1, keys); k.rotation.y = i * 1.4; }
  // купюры (появляются на прилавке)
  const bills = new THREE.Group(); bills.position.set(0.8, 3.33, 0.6); counter.add(bills);
  for (let i = 0; i < 3; i++) { const b = bx(0.9, 0.02, 0.45, std('#6fa56a'), (i - 1) * 0.25, i * 0.02, hash(i) * 0.3, bills); b.rotation.y = (hash(i + 7) - 0.5) * 1.2; }

  // ── Перегородка за кассой (z=-3): полки с тушёнкой, щиток, вешалка
  const back = new THREE.Group(); S.add(back);
  bx(10, H, 0.4, std('#d6cfbd'), -9, H / 2, -3.0, back);
  const shelfM = std('#8d6a4a');
  for (const y of [4.2, 5.6]) bx(4.5, 0.15, 0.9, shelfM, -6.6, y, -2.4, back);
  const cans = [];
  const canM = std('#B8BCC2', { metalness: 0.7, roughness: 0.35 });
  const canLabel = canvasTex(128, 64, (g, w, h) => { g.fillStyle = '#B3262A'; g.fillRect(0, 0, w, h); g.fillStyle = '#FFD25A'; g.font = 'bold 15px Rubik, Arial'; g.fillText('ТУШЁНКА', 4, 38); g.fillText('ТУШЁНКА', 68, 38); });
  const canSide = new THREE.MeshStandardMaterial({ map: canLabel, roughness: 0.5 });
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 18), [canSide, canM, canM]);
    c.position.set(-8.4 + i * 0.7, 4.6 + r * 1.4, -2.4); c.castShadow = true; back.add(c); cans.push(c);
  }
  // сигареты/жвачка — цветные блоки
  for (let i = 0; i < 9; i++) bx(0.4, 0.6, 0.4, std(['#d33', '#36c', '#eee', '#2a2', '#fc0'][i % 5]), -13.2 + i * 0.45, 4.62, -2.4, back);
  // щиток выключателей
  const panel = new THREE.Group(); panel.position.set(-12.2, 5.4, -2.75); back.add(panel);
  bx(1.8, 2.4, 0.3, std('#9aa1a8', { metalness: 0.4 }), 0, 0, 0, panel);
  const panelFace = RIG.createLabel({ w: 1.6, h: 2.2, bg: '#c9ced3', draw: (g, W, H2) => {
    g.fillStyle = '#E8C61C'; g.beginPath(); g.moveTo(W / 2, 20); g.lineTo(W / 2 + 46, 100); g.lineTo(W / 2 - 46, 100); g.closePath(); g.fill();
    g.fillStyle = '#111'; g.font = 'bold 60px Arial'; g.textAlign = 'center'; g.fillText('⚡', W / 2, 92);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { g.fillStyle = '#2b2b2b'; g.fillRect(24 + c * 44, 140 + r * 70, 32, 52); g.fillStyle = '#eee'; g.fillRect(30 + c * 44, 146 + r * 70, 20, 18); }
  } });
  panelFace.position.z = 0.16; panel.add(panelFace);
  const sparks = RIG.createBurst({ count: 40, color: '#FFE27A', size: 0.18, speed: 7, gravity: 14, life: 0.9 });
  sparks.position.set(-12.2, 5.4, -2.4); back.add(sparks);
  // вешалка (для финала) на перегородке справа от кассы
  const rack = new THREE.Group(); rack.position.set(-4.6, 0, -2.7); back.add(rack);
  bx(1.6, 0.15, 0.2, std('#5b4330'), 0, 7.0, 0, rack);
  for (const x of [-0.5, 0.5]) bx(0.12, 0.4, 0.4, std('#333'), x, 6.75, 0.2, rack);
  const coatHung = new THREE.Group(); coatHung.position.set(0.5, 6.7, 0.55); rack.add(coatHung);   // мокрый жёлтый дождевик
  bx(1.7, 3.6, 0.5, std('#E9B81C', { roughness: 0.25, metalness: 0.1 }), 0, -1.9, 0, coatHung);
  bx(1.0, 0.9, 0.6, std('#E9B81C', { roughness: 0.25 }), 0, -0.15, 0, coatHung);
  const jacketHung = new THREE.Group(); jacketHung.position.set(-0.5, 6.7, 0.5); rack.add(jacketHung);
  bx(1.8, 2.6, 0.45, std('#5A5F66'), 0, -1.4, 0, jacketHung);
  const drips = [];
  for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std('#9fd3ff', { roughness: 0.1 })); d.position.set(0.5 + (i - 1.5) * 0.35, 3, 0.55); rack.add(d); drips.push(d); }
  const rackPuddle = new THREE.Mesh(new THREE.CircleGeometry(1, 28), std('#2a3a48', { roughness: 0.05, metalness: 0.4 }));
  rackPuddle.rotation.x = -Math.PI / 2; rackPuddle.position.set(0.5, 0.03, 0.8); rack.add(rackPuddle);

  // ── Стеллажи с чипсами
  const shelves = new THREE.Group(); S.add(shelves);
  const chipCols = ['#F2C200', '#E0322B', '#2F80ED', '#27AE60', '#F2994A', '#9B51E0'];
  for (const sx of [-1.5, 5]) {
    bx(1.4, 4.6, 7, std('#c5c9ce'), sx, 2.3, -5.2, shelves);
    for (const side of [-1, 1]) for (let lvl = 0; lvl < 3; lvl++) {
      bx(0.6, 0.12, 7, std('#9aa1a8'), sx + side * 0.95, 0.8 + lvl * 1.4, -5.2, shelves);
      for (let k = 0; k < 9; k++) {
        const col = chipCols[Math.floor(hash(sx * 31 + lvl * 7 + k + side) * chipCols.length)];
        const bag = bx(0.45, 0.95, 0.65, std(col, { roughness: 0.35 }), sx + side * 0.95, 1.35 + lvl * 1.4, -8.3 + k * 0.78, shelves);
        bag.rotation.y = (hash(k + lvl) - 0.5) * 0.3;
      }
    }
    for (const r of [0, Math.PI]) {   // две таблички спиной друг к другу — чтобы текст не был зеркальным
      const tag = RIG.createLabel({ w: 2.6, h: 0.7, bg: '#E0322B', color: '#fff', font: 'bold 120px Rubik, Arial', text: 'ЧИПСЫ' });
      tag.position.set(sx, 5.3, -1.65 + (r ? -0.02 : 0.02)); tag.rotation.y = r; shelves.add(tag);
    }
  }

  // ── Холодильники вдоль правой стены (x=13.5), 4 двери по 3 studs; дверь 0 — с молоком
  const fridges = new THREE.Group(); S.add(fridges);
  const fridgeDoors = [];
  bx(0.4, 7.6, 12.4, std('#e8eaec'), 14.0, 3.8, -2.2, fridges);
  bx(1.8, 0.6, 12.4, std('#e8eaec'), 13.3, 7.9, -2.2, fridges); bx(1.8, 0.5, 12.4, std('#e8eaec'), 13.3, 0.25, -2.2, fridges);
  const innerGlow = glow('#EAF6FF');
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.6), new THREE.MeshStandardMaterial({ color: '#cfe3f0', emissive: '#bfe0ff', emissiveIntensity: 0.55 }));
  inner.rotation.y = -Math.PI / 2; inner.position.set(13.1, 3.8, -2.2); fridges.add(inner);
  const milkCartons = [];
  const milkTex = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2F6FD6'; g.fillRect(0, 150, w, 70); g.fillStyle = '#fff'; g.font = 'bold 38px Rubik, Arial'; g.fillText('МОЛОКО', 6, 198); g.fillStyle = '#2F6FD6'; g.beginPath(); g.arc(64, 80, 30, 0, 7); g.fill(); });
  const milkM = new THREE.MeshStandardMaterial({ map: milkTex, roughness: 0.5 });
  const milkGeo = new THREE.BoxGeometry(0.55, 1.0, 0.55);
  const drinkCols = ['#E0322B', '#27AE60', '#F2994A', '#2F80ED', '#111', '#F2C200'];
  for (let d = 0; d < 4; d++) {
    const zc = 2.6 - d * 3.1;
    for (let lvl = 0; lvl < 4; lvl++) {
      bx(1.2, 0.08, 3, std('#b8c4cc'), 12.9, 0.8 + lvl * 1.6, zc, fridges);
      for (let k = 0; k < 4; k++) {
        if (d === 0) {
          const m = new THREE.Mesh(milkGeo, milkM); m.position.set(12.9, 1.35 + lvl * 1.6, zc - 1.1 + k * 0.72); m.castShadow = true; fridges.add(m); milkCartons.push(m);
        } else {
          const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 1.1, 12), std(drinkCols[(d * 4 + k + lvl) % 6], { roughness: 0.25 }));
          bt.position.set(12.9, 1.4 + lvl * 1.6, zc - 1.1 + k * 0.72); fridges.add(bt);
        }
      }
    }
    const dr = new THREE.Group(); dr.position.set(12.35, 0, zc + 1.5); fridges.add(dr);  // шарнир — у переднего края
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(3, 7), glassM); pane.rotation.y = -Math.PI / 2; pane.position.set(0, 3.8, -1.5); dr.add(pane);
    for (const [w, h, z, y] of [[0.2, 7.2, 0, 3.8], [0.2, 7.2, -3, 3.8], [3, 0.2, -1.5, 0.3], [3, 0.2, -1.5, 7.3]]) bx(0.2, h, w === 0.2 ? 0.2 : 3, frameM, 0, y, z, dr);
    bx(0.2, 1.6, 0.15, std('#ccc', { metalness: 0.7 }), -0.2, 3.8, -0.3, dr);
    fridgeDoors.push(dr);
  }
  const fridgeTop = RIG.createLabel({ w: 12, h: 0.9, bg: '#2C63B8', color: '#fff', font: 'bold 120px Rubik, Arial', text: 'НАПИТКИ · МОЛОЧКА' });
  fridgeTop.rotation.y = -Math.PI / 2; fridgeTop.position.set(12.38, 8.1, -2.2); fridges.add(fridgeTop);

  // ── Дверь холодильной камеры (задняя стена, x=8)
  const cold = new THREE.Group(); cold.position.set(8, 0, -9.95); S.add(cold);
  bx(4.4, 7.6, 0.3, std('#6d757e', { metalness: 0.6, roughness: 0.4 }), 0, 3.8, 0, cold);          // коробка
  const coldDoor = new THREE.Group(); cold.add(coldDoor);
  const steel = std('#AEB6BE', { metalness: 0.75, roughness: 0.35 });
  bx(3.6, 7, 0.4, steel, 0, 3.5, 0.2, coldDoor);
  for (const y of [1.6, 3.5, 5.4]) bx(3.4, 0.15, 0.1, std('#8e979f', { metalness: 0.7 }), 0, y, 0.45, coldDoor);
  const handle = bx(0.3, 0.3, 1.1, std('#2b2f33', { metalness: 0.6 }), 1.3, 3.5, 0.75, coldDoor); handle.rotation.y = 0;
  const handleBar = bx(0.2, 1.6, 0.2, std('#2b2f33', { metalness: 0.6 }), 1.3, 3.5, 1.2, coldDoor);
  const coldSign = RIG.createLabel({ w: 3, h: 1.1, bg: '#E8C61C', draw: (g, W, H2) => {
    g.fillStyle = '#111'; g.font = 'bold 64px Rubik, Arial'; g.textAlign = 'center'; g.fillText('ХОЛОДИЛЬНАЯ', W / 2, 86); g.fillText('КАМЕРА', W / 2, 160);
    g.font = 'bold 34px Rubik, Arial'; g.fillText('ПОСТОРОННИМ ВХОД ЗАПРЕЩЁН', W / 2, 220);
  } });
  coldSign.position.set(0, 5.9, 0.42); coldDoor.add(coldSign);
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.5), new THREE.MeshBasicMaterial({ color: '#dff3ff', transparent: true, opacity: 0.0 }));
  frost.position.set(0, 0.3, 0.45); coldDoor.add(frost);

  // ── Лампы на потолке
  const panelsM = glow('#F4FAFF');
  const lampPanels = [];
  for (const x of [-9, -1, 7]) for (const z of [-5, 3]) {
    const p = bx(5, 0.15, 1.2, panelsM, x, H - 0.1, z, S); p.castShadow = false; lampPanels.push(p);
  }
  const amb = new THREE.HemisphereLight('#fffaf0', '#6b6457', 1.1); S.add(amb);
  const top = new THREE.DirectionalLight('#fff8ec', 1.5);
  top.position.set(-3, 30, 14); top.target.position.set(0, 0, 0);
  top.castShadow = true; top.shadow.mapSize.set(2048, 2048);
  Object.assign(top.shadow.camera, { left: -18, right: 18, top: 16, bottom: -16, near: 1, far: 60 });
  top.shadow.bias = -0.0006; top.shadow.normalBias = 0.02;
  S.add(top, top.target);
  const fill1 = new THREE.PointLight('#fff4e0', 25, 26, 1.4); fill1.position.set(-8, 7.5, 3); S.add(fill1);
  const fill2 = new THREE.PointLight('#eef6ff', 25, 26, 1.4); fill2.position.set(6, 7.5, -3); S.add(fill2);

  // ── Лужи (для дождевика): массив кругов, масштаб задаёт сюжет
  const puddles = [];
  const pudM = new THREE.MeshStandardMaterial({ color: '#33454f', roughness: 0.02, metalness: 0.5, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 14; i++) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1, 24), pudM); p.rotation.x = -Math.PI / 2; p.position.y = 0.03 + i * 0.001;
    p.visible = false; S.add(p); puddles.push(p);
  }

  // Банка тушёнки в полёте + вмятая банка на полу
  const flyingCan = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 18), [canSide, canM, canM]); flyingCan.castShadow = true; flyingCan.visible = false; S.add(flyingCan);

  /** Яркость света внутри: 1 — норма, 0 — темнота. */
  const setLights = (k) => {
    amb.intensity = 0.08 + 1.02 * k; top.intensity = 1.5 * k; fill1.intensity = fill2.intensity = 25 * k;
    panelsM.color.set('#F4FAFF').multiplyScalar(0.05 + 0.95 * k);
    inner.material.emissiveIntensity = 0.05 + 0.5 * k; innerGlow.color.set('#EAF6FF').multiplyScalar(k);
    monScreen.material.color.setScalar(0.1 + 0.9 * k); regScreen.material.color.setScalar(0.1 + 0.9 * k);
  };
  return {
    group: S, door, bell, bellCup, counter, reg, regScreen, mon, sticker, scanner, scanGlass, phone, phoneScreenM, phoneLight, keys, bills,
    cans, panel, sparks, rack, coatHung, jacketHung, drips, rackPuddle, fridgeDoors, milkCartons, milkGeo, milkM, cold, coldDoor, frost,
    lampPanels, setLights, amb, top, fill1, fill2, puddles, flyingCan, glassM,
  };
}

// ───────────────────────── Улица: парковка, трасса, фонарь, кусты, небо ─────────────────────────
export function buildOutside(scene) {
  const O = new THREE.Group(); scene.add(O);
  const asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3b3e43'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${hash(i) > .5 ? '255,255,255' : '0,0,0'},${0.04 + hash(i + 3) * 0.06})`; g.fillRect(hash(i + 1) * w, hash(i + 2) * h, 2, 2); }
  }, [16, 16]);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#2f4a2c', roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; O.add(ground);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(70, 20), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.85 }));
  lot.rotation.x = -Math.PI / 2; lot.position.set(0, 0.0, 20.3); lot.receiveShadow = true; O.add(lot);
  for (let i = -3; i <= 4; i++) { const l = bx(0.25, 0.02, 6, glow('#d8d8c8'), i * 5 - 1, 0.02, 17, O); l.castShadow = false; }
  // трасса
  const road = new THREE.Mesh(new THREE.PlaneGeometry(240, 10), new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.9 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, 35); road.receiveShadow = true; O.add(road);
  for (let i = -24; i < 24; i++) { const l = bx(3, 0.02, 0.3, glow('#cfc9a8'), i * 5, 0.03, 35, O); l.castShadow = false; }
  // вывеска на крыше
  const sign = RIG.createLabel({ w: 16, h: 2.6, bg: '#12357a', emissive: true, draw: (g, W, H2) => {
    g.fillStyle = '#FFD84A'; g.font = 'bold 190px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ПРОДУКТЫ 24/7', W / 2, H2 / 2 + 10);
    g.strokeStyle = '#FFD84A'; g.lineWidth = 12; g.strokeRect(10, 10, W - 20, H2 - 20);
  } });
  sign.position.set(-3, 11.6, 10.4); O.add(sign);
  bx(16.4, 3, 0.5, std('#1c2330'), -3, 11.6, 10.1, O);
  const signLight = new THREE.PointLight('#ffd27a', 30, 22, 1.5); signLight.position.set(-3, 11, 13); O.add(signLight);
  // свет из витрины на асфальт
  const spill = new THREE.SpotLight('#fff3d6', 140, 26, 0.9, 0.8, 1.2); spill.position.set(-4, 6, 8); spill.target.position.set(-4, 0, 18); O.add(spill, spill.target);
  // фонарь
  const lamp = RIG.createLampPost({ height: 10, intensity: 220 }); lamp.position.set(-16, 0, 21); O.add(lamp);
  // кусты и деревья
  const bushM = std('#244d2a'), bushM2 = std('#1d3f22');
  const bushes = new THREE.Group(); O.add(bushes);
  for (let i = 0; i < 9; i++) {
    const b = bx(2.6 + hash(i) * 2, 2 + hash(i + 4) * 1.4, 2.6 + hash(i + 8) * 1.6, i % 2 ? bushM : bushM2, -30 + i * 2.6, 1.1, 27.5 + hash(i + 2) * 2, bushes);
    b.rotation.y = hash(i + 5) * 0.6;
  }
  for (let i = 0; i < 14; i++) {
    const tr = RIG.createTree({ height: 6 + hash(i) * 5, color: i % 2 ? '#1f4a26' : '#26552c' });
    const side = i % 2 ? 1 : -1;
    tr.position.set(side * (22 + hash(i + 1) * 30), 0, -14 - hash(i + 3) * 30); O.add(tr);
  }
  for (let i = 0; i < 10; i++) { const x = -70 + i * 16 + hash(i) * 6; if (x > -34 && x < 34) continue; const tr = RIG.createTree({ height: 7 + hash(i + 40) * 4, color: '#1f4a26' }); tr.position.set(x, 0, 48 + hash(i + 9) * 8); O.add(tr); }
  // небо: звёзды, луна
  const stars = new THREE.Group(); O.add(stars);
  const starM = glow('#ffffff');
  for (let i = 0; i < 160; i++) {
    const a = hash(i) * Math.PI * 2, e = 0.15 + hash(i + 300) * 1.2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), starM);
    s.position.set(Math.cos(a) * 220 * Math.cos(e), 220 * Math.sin(e), Math.sin(a) * 220 * Math.cos(e)); stars.add(s);
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), glow('#F3EBD0')); moon.position.set(-90, 95, -140); O.add(moon);
  const moonLight = new THREE.DirectionalLight('#9db4ff', 0.55);
  moonLight.position.set(-30, 60, 50); moonLight.target.position.set(0, 0, 15);
  moonLight.castShadow = true; moonLight.shadow.mapSize.set(2048, 2048);
  Object.assign(moonLight.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  moonLight.shadow.bias = -0.0006;
  O.add(moonLight, moonLight.target);
  // друзья с камерой в кустах (воображаемые)
  return { group: O, lamp, bushes, stars, moon, moonLight, sign, signLight, spill };
}

// ───────────────────────── Комната героя (далеко от магазина: x = -300) ─────────────────────────
export function buildRoom(scene) {
  const R = new THREE.Group(); R.position.set(-300, 0, 0); scene.add(R);
  const wallM = std('#5d6f8f'), floorM = std('#8b6a4d');
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), floorM); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; R.add(fl);
  bx(20, 10, 0.5, wallM, 0, 5, -8, R); bx(0.5, 10, 16, wallM, -10, 5, 0, R); bx(0.5, 10, 16, wallM, 10, 5, 0, R);
  // окно с ночным городом
  const win = RIG.createLabel({ w: 6, h: 4, bg: '#0b1430', emissive: true, draw: (g, W, H2) => {
    for (let i = 0; i < 9; i++) { const x = i * 60 + 10, h = 120 + hash(i) * 200; g.fillStyle = '#121c3e'; g.fillRect(x, H2 - h, 52, h);
      for (let y = H2 - h + 12; y < H2 - 10; y += 26) for (let xx = x + 6; xx < x + 46; xx += 14) if (hash(xx * 3 + y) > .55) { g.fillStyle = '#ffd77a'; g.fillRect(xx, y, 8, 12); } }
    g.fillStyle = '#F3EBD0'; g.beginPath(); g.arc(W - 80, 70, 34, 0, 7); g.fill();
    g.strokeStyle = '#d9d2c3'; g.lineWidth = 14; g.strokeRect(0, 0, W, H2); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H2); g.stroke();
  } });
  win.position.set(3, 5.5, -7.7); R.add(win);
  // кровать
  bx(5, 1.4, 8, std('#3b3f6b'), -6.5, 0.7, -3.5, R); bx(4.8, 0.6, 7.6, std('#c9d3e8'), -6.5, 1.7, -3.5, R);
  bx(3.6, 0.6, 1.6, std('#f0f0f0'), -6.5, 2.2, -6.4, R); bx(5, 3, 0.5, std('#2a2d4f'), -6.5, 1.5, -7.6, R);
  // стол со счетами
  bx(5, 0.3, 2.6, std('#6e4a30'), 4, 3, -5.8, R);
  for (const [x, z] of [[1.8, -6.9], [6.2, -6.9], [1.8, -4.7], [6.2, -4.7]]) bx(0.3, 3, 0.3, std('#4e3422'), x, 1.5, z, R);
  const bill = RIG.createLabel({ w: 1.6, h: 2.1, bg: '#f7f3e8', draw: (g, W, H2) => {
    g.fillStyle = '#333'; g.font = 'bold 34px Rubik, Arial'; g.fillText('СЧЁТ', 20, 50); g.font = '22px Rubik, Arial';
    ['Квартплата', 'Свет', 'Интернет'].forEach((l, i) => { g.fillText(l, 20, 100 + i * 34); g.fillRect(150, 92 + i * 34, 50, 3); });
    g.save(); g.translate(W / 2, H2 - 80); g.rotate(-0.3); g.strokeStyle = '#d22'; g.lineWidth = 6; g.strokeRect(-90, -30, 180, 60);
    g.fillStyle = '#d22'; g.font = 'bold 30px Rubik, Arial'; g.textAlign = 'center'; g.fillText('ДОЛГ', 0, 10); g.restore();
  } });
  bill.rotation.x = -Math.PI / 2; bill.rotation.z = 0.2; bill.position.set(3.2, 3.17, -5.6); R.add(bill);
  const bill2 = bill.clone(); bill2.rotation.z = -0.35; bill2.position.set(4.9, 3.18, -5.9); R.add(bill2);
  // лампа
  const lampLight = new THREE.PointLight('#ffcf8a', 40, 18, 1.5); lampLight.position.set(6, 5.5, -5); R.add(lampLight);
  bx(0.2, 2, 0.2, std('#222'), 6, 4, -6.3, R); bx(1.2, 0.7, 1.2, glow('#ffe2a8'), 6, 5.1, -6.3, R);
  const amb = new THREE.HemisphereLight('#8aa0d0', '#2b2420', 0.7); R.add(amb);
  const key = new THREE.DirectionalLight('#ffd9a8', 0.9); key.position.set(10, 20, 12); key.target.position.set(0, 0, -3);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
  R.add(key, key.target);
  return { group: R, lampLight, amb, key };
}
