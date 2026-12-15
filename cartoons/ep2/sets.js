// sets.js — декорации «The Pinewood Hotel»: лобби, комната охраны, коридор 2-го этажа, фасад/парковка/трасса, обочина.
// Единицы — studs (персонаж ≈ 5.4). Лобби: пол x∈[-18,18], z∈[-10,14], вход на z=+14, улица в +Z.
import * as THREE from 'three';
import * as RIG from './roblox_rig.js';
import * as FX from './fx.js';
const { hash } = RIG;

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const glow = (color, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
function bx(w, h, d, m, x = 0, y = 0, z = 0, parent, shadow = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
function cyl(rt, rb, h, m, x, y, z, parent, seg = 20) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o); return o;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const brass = () => RIG.material('metal', '#C9A24A', { roughness: 0.28 });

// ═════════════════════════ ЛОББИ ═════════════════════════
export function buildLobby(scene) {
  const L = new THREE.Group(); scene.add(L);
  const H = 13;
  // Пол — мрамор шахматкой, глянец
  const marble = canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const dark = (i + j) % 2 === 1;
      g.fillStyle = dark ? '#2b2f7a' : '#f4ecdc'; g.fillRect(i * w / 2, j * h / 2, w / 2, h / 2);
      g.strokeStyle = dark ? 'rgba(255,255,255,.10)' : 'rgba(90,80,70,.22)'; g.lineWidth = 1.5;
      for (let k = 0; k < 6; k++) { g.beginPath(); let x = i * w / 2 + hash(i * 9 + j * 3 + k) * w / 2, y = j * h / 2;
        g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (hash(k * 13 + s + i) - 0.5) * 40; y += h / 16; g.lineTo(x, y); } g.stroke(); }
    }
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, [9, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 24), RIG.material('wet', '#ffffff', { map: marble, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.01, 2); floor.receiveShadow = true; L.add(floor);
  // отражения в мраморе (только когда камера в лобби — переключает script.js)
  const floorRefl = FX.createReflectiveFloor(THREE, { width: 36, depth: 24, resolution: [768, 432], blur: 5, strength: 0.32 });
  floorRefl.position.set(0, 0.02, 2); L.add(floorRefl);
  // ковровая дорожка от входа к стойке
  const rugTex = canvasTex(128, 512, (g, w, h) => { g.fillStyle = '#7a1420'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d4a940'; g.lineWidth = 6; g.strokeRect(10, -10, w - 20, h + 20);
    for (let y = 30; y < h; y += 64) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + 20, y + 20); g.lineTo(w / 2, y + 40); g.lineTo(w / 2 - 20, y + 20); g.closePath(); g.stroke(); } }, [1, 3]);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(5, 14), RIG.material('fabric', '#ffffff', { map: rugTex }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.04, 6.5); rug.receiveShadow = true; L.add(rug);

  // Стены: обои (тёмно-зелёный узор) + деревянные панели
  const paper = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#17765a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,214,120,.28)';
    for (const [x, y] of [[64, 64], [192, 192], [192, 64], [64, 192]]) { g.beginPath(); g.ellipse(x, y, 22, 40, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.ellipse(x, y, 40, 12, 0, 0, Math.PI * 2); g.fill(); } }, [6, 3]);
  const wallM = RIG.material('wall', '#ffffff', { map: paper });
  const wood = RIG.material('plastic', '#ffffff', { roughness: 0.4, clearcoat: 0.5, map: RIG.proceduralTexture('wood', { repeat: [3, 1], base: '#b0642c' }) });
  // задняя стена с проёмом двери комнаты охраны x∈[4.5, 7.5], высота 7.4
  bx(22.75, H, 0.5, wallM, -6.875, H / 2, -10.25, L); bx(10.75, H, 0.5, wallM, 12.875, H / 2, -10.25, L); bx(3, H - 7.4, 0.5, wallM, 6, 7.4 + (H - 7.4) / 2, -10.25, L);
  // левая стена с проёмом лифта z∈[-3.2, 1.2], высота 7.8
  bx(0.5, H, 7.05, wallM, -18.25, H / 2, -6.725, L); bx(0.5, H, 13.05, wallM, -18.25, H / 2, 7.725, L); bx(0.5, H - 7.8, 4.4, wallM, -18.25, 7.8 + (H - 7.8) / 2, -1, L);
  bx(0.5, H, 24.5, wallM, 18.25, H / 2, 2, L);                   // правая (лестница)
  // фасадная стена z=+14: двери x∈[-3,3], окна x∈[-14,-6] и [6,14]
  for (const [w, x] of [[4, -16], [3, -4.5], [3, 4.5], [4, 16]]) bx(w, H, 0.5, wallM, x, H / 2, 14.25, L);
  bx(8, 2.2, 0.5, wallM, -10, 1.1, 14.25, L); bx(8, 2.2, 0.5, wallM, 10, 1.1, 14.25, L);
  bx(8, 3, 0.5, wallM, -10, H - 1.5, 14.25, L); bx(8, 3, 0.5, wallM, 10, H - 1.5, 14.25, L);
  bx(6, 4.5, 0.5, wallM, 0, H - 2.25, 14.25, L);
  // деревянные панели понизу
  for (const [w, d, x, z] of [[22.5, 0.15, -6.75, -9.95], [10.5, 0.15, 13, -9.95], [0.15, 6.8, -17.95, -6.6], [0.15, 12.8, -17.95, 7.6], [0.15, 24, 17.95, 2]]) bx(w, 3, d, wood, x, 1.5, z, L);
  // потолок с карнизом
  const ceil = bx(36.5, 0.4, 24.5, std('#d9cfb8'), 0, H + 0.2, 2, L, false);
  for (const [w, d, x, z] of [[36, 0.6, 0, -9.7], [0.6, 24, -17.7, 2], [0.6, 24, 17.7, 2], [36, 0.6, 0, 13.7]]) bx(w, 0.6, d, std('#c9b98f'), x, H - 0.3, z, L, false);

  // Окна фасада (стекло, рама) + вид на дождь
  const glassM = RIG.material('glass', '#9fc4e0', { opacity: 0.14 });
  const frameM = brass();
  for (const x0 of [-10, 10]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(8, 7.8), glassM); win.position.set(x0, 6.1, 14.2); L.add(win);
    for (const dx of [-4, 0, 4]) bx(0.2, 7.8, 0.3, frameM, x0 + dx, 6.1, 14.2, L);
    for (const y of [2.2, 6.1, 10]) bx(8, 0.2, 0.3, frameM, x0, y, 14.2, L);
  }
  // Стеклянные двери (две створки, шарниры x=-3 и x=+3, открываются наружу)
  const doors = [];
  for (const side of [-1, 1]) {
    const d = new THREE.Group(); d.position.set(side * 3, 0, 14.2); L.add(d);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 8.4), glassM); g.position.set(-side * 1.5, 4.3, 0); d.add(g);
    for (const [w, h, x, y] of [[0.18, 8.6, -side * 0.08, 4.3], [0.18, 8.6, -side * 2.95, 4.3], [3, 0.18, -side * 1.5, 0.1], [3, 0.18, -side * 1.5, 8.55], [3, 0.4, -side * 1.5, 1.2]])
      bx(w, h, 0.22, frameM, x, y, 0, d);
    bx(0.12, 2.2, 0.35, frameM, -side * 2.6, 4.4, 0.05, d);
    doors.push(d);
  }
  bx(6.4, 0.3, 0.6, frameM, 0, 8.75, 14.2, L);

  // Люстра: латунный каркас + 3 кольца ламп + хрусталь
  const chand = new THREE.Group(); chand.position.set(0, 11.6, 3); L.add(chand);
  const bulbM = glow('#ffd9a0', 2.6), crystalM = RIG.material('glass', '#e8f4ff', { opacity: 0.55, depthWrite: true });
  cyl(0.06, 0.06, 1.6, frameM, 0, 0.8, 0, chand); cyl(0.5, 0.2, 0.9, frameM, 0, -0.2, 0, chand);
  const bulbs = [];
  for (const [r, y, n] of [[2.6, -0.5, 14], [1.7, 0.05, 10], [0.9, 0.5, 6]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 48), frameM); ring.rotation.x = Math.PI / 2; ring.position.y = y; chand.add(ring);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbM); b.position.set(Math.cos(a) * r, y + 0.2, Math.sin(a) * r); chand.add(b); bulbs.push(b);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), crystalM); c.scale.y = 2.2; c.position.set(Math.cos(a + 0.2) * r, y - 0.35, Math.sin(a + 0.2) * r); chand.add(c);
    }
  }
  // свет люстры: прожектор вниз (одна карта теней) + мягкая точка без теней
  const chandSpot = new THREE.SpotLight('#ffd9a8', 0, 40, 1.15, 0.7, 1.2); chandSpot.position.set(0, 11, 3); chandSpot.target.position.set(0, 0, 3);
  chandSpot.castShadow = true; chandSpot.shadow.mapSize.set(1024, 1024); chandSpot.shadow.bias = -0.0004; chandSpot.shadow.normalBias = 0.03; L.add(chandSpot, chandSpot.target);
  const chandFill = new THREE.PointLight('#ffcf98', 0, 34, 1.2); chandFill.position.set(0, 10.5, 3); L.add(chandFill);
  // бра на стенах
  const sconceM = glow('#ffc985', 2.2); const sconces = [];
  for (const [x, z, ry] of [[-17.9, -6, Math.PI / 2], [-17.9, 8, Math.PI / 2], [17.9, -6, -Math.PI / 2], [-12, -9.9, 0], [12, -9.9, 0]]) {
    const s = new THREE.Group(); s.position.set(x, 7.2, z); s.rotation.y = ry; L.add(s);
    bx(0.3, 0.8, 0.2, frameM, 0, -0.3, 0.05, s);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 0.6, 12, 1, true), sconceM); shade.position.set(0, 0.2, 0.4); s.add(shade); sconces.push(shade);
  }
  const sconceLights = [[-16.5, -6], [-16.5, 8], [16.5, -6]].map(([x, z]) => { const p = new THREE.PointLight('#ffb870', 0, 12, 1.6); p.position.set(x, 7.4, z); L.add(p); return p; });

  // ── Стойка регистрации: z=-3, x∈[-7,7]
  const desk = new THREE.Group(); desk.position.set(0, 0, -3); L.add(desk);
  bx(14, 3.2, 1.8, wood, 0, 1.6, 0, desk);
  for (const x of [-6.5, -3.25, 0, 3.25, 6.5]) bx(0.18, 3, 0.1, frameM, x, 1.5, 0.92, desk);
  bx(14, 0.12, 0.1, frameM, 0, 0.35, 0.92, desk);
  const deskTopM = RIG.material('wet', '#7a2230', { roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06 });
  bx(14.6, 0.3, 2.4, deskTopM, 0, 3.35, 0, desk);
  const sign = RIG.createLabel({ w: 4, h: 0.9, bg: '#14110c', color: '#E7C36A', font: 'bold 120px Oswald, Arial', text: 'RECEPTION' });
  sign.position.set(0, 2.2, 0.97); desk.add(sign);
  // зеркальная столешница (для отражения лифта) — включается только на нужных планах
  const deskRefl = FX.createReflectiveFloor(THREE, { width: 14.4, depth: 2.3, resolution: [1024, 256], blur: 1.2, strength: 0.85, color: '#c8ccd8' });
  deskRefl.position.set(0, 3.51, -3); deskRefl.visible = false; L.add(deskRefl);
  // предметы на стойке (локально к desk: верх y=3.5)
  const phoneG = new THREE.Group(); phoneG.position.set(-4.6, 3.5, -0.5); phoneG.rotation.y = Math.PI - 0.35; desk.add(phoneG);
  const beige = RIG.material('plastic', '#d8cdb2', { roughness: 0.5 });
  bx(1.4, 0.4, 1.1, beige, 0, 0.2, 0, phoneG);
  const receiver = new THREE.Group(); receiver.position.set(0, 0.55, -0.2); phoneG.add(receiver);
  bx(1.5, 0.22, 0.32, beige, 0, 0, 0, receiver); bx(0.4, 0.28, 0.45, beige, -0.62, -0.1, 0, receiver); bx(0.4, 0.28, 0.45, beige, 0.62, -0.1, 0, receiver);
  const cidBase = bx(1.2, 0.35, 0.4, beige, 0, 0.45, 0.42, phoneG); cidBase.rotation.x = 0.5;
  const cid = RIG.createLabel({ w: 1.0, h: 0.3, bg: '#0a1a0a', emissive: true, draw: () => {} });
  cid.position.set(0, 0.625, 0.515); cid.rotation.x = -1.07; phoneG.add(cid);
  const setCallerID = (txt, on = 1) => cid.userData.redraw((g, W, H2) => {
    g.fillStyle = on ? '#123d12' : '#071007'; g.fillRect(0, 0, W, H2);
    if (on) RIG.fitText(g, txt, 10, 6, W - 20, H2 - 12, { family: '"JetBrains Mono", monospace', weight: '800', max: 160, color: '#7dff7a' });
  });
  setCallerID('', 0);
  // часы (цифровые)
  const clockG = new THREE.Group(); clockG.position.set(2.2, 3.5, -0.3); clockG.rotation.y = Math.PI + 0.3; desk.add(clockG);
  bx(1.6, 0.7, 0.5, std('#121212'), 0, 0.35, 0, clockG);
  const clockFace = RIG.createLabel({ w: 1.4, h: 0.5, bg: '#140404', emissive: true, draw: () => {} }); clockFace.position.set(0, 0.36, 0.26); clockG.add(clockFace);
  const setClock = (txt) => clockFace.userData.redraw((g, W, H2) => { g.fillStyle = '#140404'; g.fillRect(0, 0, W, H2);
    RIG.fitText(g, txt, 6, 4, W - 12, H2 - 8, { family: '"JetBrains Mono", monospace', weight: '800', max: 200, color: '#ff3b2e' }); });
  setClock('11:50');
  // лампа (банкирская, зелёная)
  const lampG = new THREE.Group(); lampG.position.set(5, 3.5, -0.4); desk.add(lampG);
  cyl(0.45, 0.5, 0.15, frameM, 0, 0.08, 0, lampG); cyl(0.05, 0.05, 1.1, frameM, 0, 0.6, 0, lampG);
  const shadeM = RIG.material('glass', '#1f7a43', { opacity: 0.92, depthWrite: true });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 0.45, 16, 1, true, 0, Math.PI), shadeM); lampShade.rotation.z = Math.PI / 2; lampShade.rotation.y = Math.PI / 2; lampShade.position.y = 1.25; lampG.add(lampShade);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glow('#ffe2a8', 3)); lampBulb.position.y = 1.1; lampG.add(lampBulb);
  const lampLight = new THREE.PointLight('#ffcf8a', 0, 10, 1.6); lampLight.position.set(5, 4.5, -3.4); L.add(lampLight);
  // монитор компьютера (старый)
  const monG = new THREE.Group(); monG.position.set(-2.9, 3.5, -0.75); monG.rotation.y = Math.PI + 0.45; monG.scale.setScalar(0.8); desk.add(monG);
  bx(1.8, 1.4, 1.2, beige, 0, 0.9, 0, monG); bx(0.6, 0.2, 0.6, beige, 0, 0.1, 0, monG);
  const monScr = RIG.createLabel({ w: 1.5, h: 1.1, bg: '#0b1e3a', emissive: true, draw: () => {} }); monScr.position.set(0, 0.92, 0.61); monG.add(monScr);
  const setMonitor = (mode) => monScr.userData.redraw((g, W, H2) => {
    if (mode === 'off') { g.fillStyle = '#050608'; g.fillRect(0, 0, W, H2); return; }
    g.fillStyle = '#0b2a55'; g.fillRect(0, 0, W, H2); g.fillStyle = '#d7e6ff';
    RIG.fitText(g, mode === 'frozen' ? 'PINEWOOD PMS\nNOT RESPONDING' : 'PINEWOOD PMS\nROOMS: 0 / 64', 16, 16, W - 32, H2 - 32, { family: '"JetBrains Mono", monospace', weight: '800', max: 70, color: '#d7e6ff' });
    if (mode === 'frozen') { g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 6; i++) g.fillRect(0, (i * 47) % H2, W, 3); }
  });
  setMonitor('on');
  // красная папка, ключи, телефон героя, купюра
  const binder = new THREE.Group(); desk.add(binder);
  const redM = RIG.material('plastic', '#B3262A', { roughness: 0.5 });
  bx(1.3, 0.16, 1.7, redM, 0, 0.08, 0, binder);
  const binderPage = new THREE.Group(); binderPage.position.set(-0.65, 0.17, 0); binder.add(binderPage);   // обложка открывается вокруг левого края
  bx(1.3, 0.05, 1.7, redM, 0.65, 0, 0, binderPage);
  binder.position.set(0.6, 3.5, 0.1);
  const keyRing = new THREE.Group(); { const r = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 20), frameM); r.rotation.x = Math.PI / 2; keyRing.add(r);
    for (let i = 0; i < 5; i++) { const k = bx(0.08, 0.04, 0.5, frameM, Math.cos(i) * 0.3, 0, Math.sin(i) * 0.3 + 0.25, keyRing); k.rotation.y = i * 0.7; } }
  keyRing.position.set(-1.6, 3.53, 0.4); desk.add(keyRing);
  const bill = bx(1.1, 0.03, 0.5, std('#7fae76'), -0.6, 3.52, 0.7, desk, false); bill.visible = false;
  const heroPhoneOnDesk = bx(0.45, 0.06, 0.85, std('#111'), 3.6, 3.53, -0.3, desk, false);
  const podcastGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.75), glow('#5aa2ff', 1.2)); podcastGlow.rotation.x = -Math.PI / 2; podcastGlow.position.set(3.6, 3.57, -0.3); desk.add(podcastGlow);

  // ── Стена за стойкой: стойка с ключами, дверь комнаты охраны
  const rack = new THREE.Group(); rack.position.set(-5, 6, -9.9); L.add(rack);
  bx(5.4, 3.6, 0.25, wood, 0, 0, 0.1, rack);
  const rackKeys = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
    const k = new THREE.Group(); k.position.set(-2.2 + c * 0.88, 1.2 - r * 0.85, 0.35); rack.add(k);
    cyl(0.03, 0.03, 0.2, frameM, 0, 0.1, 0, k, 6).rotation.x = Math.PI / 2;
    const tag = bx(0.3, 0.5, 0.06, frameM, 0, -0.25, 0.08, k); bx(0.07, 0.35, 0.05, frameM, 0, -0.65, 0.08, k);
    rackKeys.push(k);
    void tag;
  }
  const rackTitle = RIG.createLabel({ w: 2.2, h: 0.45, bg: '#2b1a10', color: '#E7C36A', font: 'bold 100px Oswald', text: 'KEYS' }); rackTitle.position.set(0, 2.15, 0.25); rack.add(rackTitle);
  // дверь комнаты охраны: стальная, x∈[4.5,7.5], шарнир у x=4.5, открывается внутрь (−z)
  const officeDoor = new THREE.Group(); officeDoor.position.set(4.5, 0, -10.1); L.add(officeDoor);
  const steel = RIG.material('metal', '#7c848c', { roughness: 0.45 });
  bx(3, 7.4, 0.3, steel, 1.5, 3.7, 0, officeDoor);
  bx(2.6, 0.08, 0.32, std('#5c636a'), 1.5, 5.6, 0, officeDoor); bx(2.6, 0.08, 0.32, std('#5c636a'), 1.5, 1.8, 0, officeDoor);
  const knobOut = new THREE.Group(); knobOut.position.set(2.6, 3.6, 0.25); officeDoor.add(knobOut);
  cyl(0.2, 0.2, 0.1, brass(), 0, 0, 0, knobOut, 16).rotation.x = Math.PI / 2; cyl(0.24, 0.24, 0.3, brass(), 0, 0, 0.2, knobOut, 16).rotation.x = Math.PI / 2;
  const knobIn = knobOut.clone(); knobIn.position.z = -0.25; knobIn.rotation.y = Math.PI; officeDoor.add(knobIn);
  const officeSign = RIG.createLabel({ w: 2.2, h: 0.5, bg: '#2a2f36', color: '#e9eef3', font: 'bold 100px Oswald', text: 'SECURITY — STAFF ONLY' }); officeSign.position.set(1.5, 6.6, 0.17); officeDoor.add(officeSign);
  // проём в задней стене под дверь (закрываем стену по бокам двери и над ней)
  // (задняя стена — сплошная; дверь стоит перед ней на 0.15 — проём «вырезаем» тёмной плоскостью при открытии)
  const doorHole = null;

  // ── Лифт: левая стена x=-18, центр z=-1, латунные двери раздвигаются по z
  const elev = new THREE.Group(); elev.position.set(-17.95, 0, -1); elev.rotation.y = Math.PI / 2; L.add(elev);
  bx(0.8, 9.2, 0.4, frameM, -2.6, 4.6, 0.05, elev); bx(0.8, 9.2, 0.4, frameM, 2.6, 4.6, 0.05, elev); bx(6, 1.4, 0.4, frameM, 0, 8.5, 0.05, elev);
  const doorL = bx(2.1, 7.6, 0.2, RIG.material('metal', '#B8913E', { roughness: 0.32 }), -1.05, 3.8, 0.2, elev);
  const doorR = bx(2.1, 7.6, 0.2, RIG.material('metal', '#B8913E', { roughness: 0.32 }), 1.05, 3.8, 0.2, elev);
  for (const d of [doorL, doorR]) for (const y of [-2, 0, 2]) bx(1.8, 0.06, 0.05, std('#8c6b2a', { metalness: 0.8, roughness: 0.3 }), 0, y, 0.12, d);
  // внутренность кабины (тёмная, за стеной)
  const cab = new THREE.Group(); cab.position.set(-21, 0, -1); L.add(cab);
  bx(6, 0.3, 4.4, std('#2a2218'), 0, 0.15, 0, cab); bx(0.3, 8, 4.4, std('#3a2c1b'), -3, 4, 0, cab);
  bx(6, 8, 0.3, std('#3a2c1b'), 0, 4, -2.2, cab); bx(6, 8, 0.3, std('#3a2c1b'), 0, 4, 2.2, cab); bx(6, 0.3, 4.4, std('#2a2218'), 0, 8, 0, cab);
  const cabLight = new THREE.PointLight('#9fb0ff', 0, 9, 1.5); cabLight.position.set(-21, 7, -1); L.add(cabLight);
  // циферблат-стрелка над дверями
  const dial = new THREE.Group(); dial.position.set(0, 10, 0.3); elev.add(dial);
  const dialFace = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32, 0, Math.PI), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e9dcae').multiplyScalar(0.55) })); dial.add(dialFace);
  const dialRim = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.08, 6, 32, Math.PI), frameM); dial.add(dialRim);
  for (let i = 1; i <= 5; i++) { const a = Math.PI - (i - 1) / 4 * Math.PI; const l = RIG.createLabel({ w: 0.36, h: 0.36, bg: null, color: '#2a1d0c', font: 'bold 200px Oswald', text: String(i) });
    l.position.set(Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.02); dial.add(l); }
  const needle = new THREE.Group(); needle.position.z = 0.05; dial.add(needle); bx(0.07, 0.95, 0.03, std('#1a1410'), 0, 0.45, 0, needle);
  const setDial = (floorF) => { needle.rotation.z = Math.PI / 2 - (floorF - 1) / 4 * Math.PI; };
  setDial(5);
  // (внутренности кабины видны только когда двери открыты)

  // ── Лестница: правая сторона, поднимается от входа к задней стене
  const stairs = new THREE.Group(); L.add(stairs);
  const stepM = RIG.material('plastic', '#5a3520', { roughness: 0.5, clearcoat: 0.4 });
  for (let i = 0; i < 16; i++) { bx(4, 0.8, 1, stepM, 15.8, 0.4 + i * 0.8, 10 - i * 0.9, stairs); }
  bx(4, 0.4, 4, stepM, 15.8, 12.6, -5.8, stairs);
  for (let i = 0; i < 16; i += 3) cyl(0.08, 0.08, 3, frameM, 13.9, 1.9 + i * 0.8, 10 - i * 0.9, stairs, 8);
  const rail = bx(0.18, 0.18, 15.2, frameM, 13.9, 0, 3.3, stairs); rail.position.y = 7.4; rail.rotation.x = Math.atan2(0.8, 0.9); rail.scale.z = 1.33;
  const stairHole = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial({ color: '#030305' })); stairHole.rotation.x = Math.PI / 2; stairHole.position.set(15.8, 12.98, -4.5); L.add(stairHole);

  // ── Мебель: кресла, пальмы в кадках, картины
  const sofaM = RIG.material('fabric', '#b0243a');
  for (const [x, z, ry] of [[-11, 6, Math.PI / 2], [11, 6, -Math.PI / 2]]) {
    const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = ry; L.add(s);
    bx(5, 1.4, 2.2, sofaM, 0, 0.9, 0, s); bx(5, 2, 0.6, sofaM, 0, 2, -0.9, s); bx(0.6, 1.8, 2.2, sofaM, -2.5, 1.4, 0, s); bx(0.6, 1.8, 2.2, sofaM, 2.5, 1.4, 0, s);
  }
  const potM = brass(), leafM = RIG.material('plastic', '#2aa052', { roughness: 0.45 });
  for (const [x, z] of [[-15.5, 12], [15.5, 12.8], [-15.5, -8], [9, -8.6]]) {
    cyl(0.9, 0.7, 1.6, potM, x, 0.8, z, L, 16);
    for (let i = 0; i < 7; i++) { const lf = bx(0.5, 3.2, 0.12, leafM, x, 2.6, z, L); lf.rotation.set(0.5 * Math.cos(i * 2.1), i * 0.9, 0.5 * Math.sin(i * 2.1)); lf.position.y = 2.8; }
  }
  for (const [x, y, z, ry, txt] of [[-17.9, 7.5, 8, Math.PI / 2, 'portrait'], [17.9, 7.6, -1, -Math.PI / 2, 'hotel'], [-12, 9.6, -9.9, 0, 'pines']]) {
    const pic = RIG.createLabel({ w: 3, h: 3.8, bg: '#2a1a0e', draw: (g, W, H2) => {
      g.fillStyle = '#c9a24a'; g.fillRect(0, 0, W, H2); g.fillStyle = '#20160d'; g.fillRect(18, 18, W - 36, H2 - 36);
      const gr = g.createLinearGradient(0, 30, 0, H2 - 30); gr.addColorStop(0, txt === 'pines' ? '#3a5a6a' : '#5a4a3a'); gr.addColorStop(1, '#1a140e'); g.fillStyle = gr; g.fillRect(30, 30, W - 60, H2 - 60);
      g.fillStyle = 'rgba(0,0,0,.6)';
      if (txt === 'portrait') { g.beginPath(); g.ellipse(W / 2, H2 * 0.42, W * 0.16, H2 * 0.16, 0, 0, Math.PI * 2); g.fill(); g.fillRect(W * 0.25, H2 * 0.58, W * 0.5, H2 * 0.32); }
      if (txt === 'pines') for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(50 + i * 50, H2 - 40); g.lineTo(75 + i * 50, H2 * 0.35); g.lineTo(100 + i * 50, H2 - 40); g.fill(); }
      if (txt === 'hotel') { g.fillRect(W * 0.2, H2 * 0.35, W * 0.6, H2 * 0.5); g.fillStyle = 'rgba(255,200,120,.5)'; for (let i = 0; i < 9; i++) g.fillRect(W * 0.26 + (i % 3) * W * 0.17, H2 * 0.42 + Math.floor(i / 3) * H2 * 0.13, W * 0.08, H2 * 0.06); }
    } });
    pic.position.set(x, y, z); pic.rotation.y = ry; L.add(pic);
  }
  // стул героя за стойкой
  const chair = new THREE.Group(); chair.position.set(0, 0, -5.4); L.add(chair);
  const chairM = RIG.material('plastic', '#3a3f9a', { roughness: 0.45 });
  cyl(0.9, 0.9, 0.3, chairM, 0, 1.75, 0, chair); cyl(0.1, 0.1, 1.5, frameM, 0, 0.8, 0, chair, 8); bx(1.8, 2, 0.3, chairM, 0, 3, -0.85, chair);
  const jacketOnChair = bx(1.9, 1.6, 0.35, RIG.material('plastic', '#6b4228', { roughness: 0.4 }), 0, 3.1, -1.05, chair);

  // камеры наблюдения: CAM 1 — угол лобби, CAM 3 — над дверью охраны
  const camM = RIG.material('plastic', '#d9dcdf', { roughness: 0.4 });
  const mkCam = (x, y, z, ry, rx) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.set(0, ry, 0); L.add(g);
    bx(0.3, 0.8, 0.3, camM, 0, 0.3, 0, g); const body = new THREE.Group(); body.rotation.x = rx; g.add(body);
    bx(0.7, 0.6, 1.4, camM, 0, 0, 0.5, body); const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: 0.05, clearcoat: 1 })); lens.position.set(0, 0, 1.21); body.add(lens);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow('#ff2020', 3)); led.position.set(0.22, 0.2, 1.2); body.add(led); return g; };
  const cam1 = mkCam(17.4, 11.6, 13.4, -2.45, 0.45), cam3 = mkCam(6, 8.3, -9.75, 0, 0.75);
  // игрушка у лифта (мишка)
  const toy = new THREE.Group(); toy.position.set(-15.6, 0, -0.4); toy.rotation.set(0, 0.6, 1.35); L.add(toy);
  { const tm = RIG.material('fabric', '#8a6a4a'); bx(0.8, 0.9, 0.6, tm, 0, 0.45, 0, toy); bx(0.7, 0.6, 0.6, tm, 0, 1.2, 0, toy);
    for (const x of [-0.3, 0.3]) bx(0.22, 0.22, 0.15, tm, x, 1.55, 0, toy); bx(0.25, 0.18, 0.1, std('#e8d8c0'), 0, 1.12, 0.32, toy); }
  toy.visible = false;
  // Пыль с потолка (шаги наверху)
  const ceilDust = FX.createSparkles(THREE, { count: 60, scale: [10, 10, 8], size: 1.2, speed: 0.6, opacity: 0.5, color: '#e8dcc0', height: 1080 });
  ceilDust.position.set(4, 7, 1); ceilDust.visible = false; L.add(ceilDust);
  // искры из ламп при взрыве
  const sparks = [];
  for (const b of [0, 5, 9, 13]) { const s = RIG.createBurst({ count: 26, color: '#ffd27a', size: 0.12, speed: 7, life: 1.4, spread: 1 }); s.position.copy(bulbs[b].getWorldPosition(new THREE.Vector3())); L.add(s); sparks.push(s); }
  for (const [x, z] of [[-17, -6], [-17, 8], [17, -6]]) { const s = RIG.createBurst({ count: 18, color: '#ffd27a', size: 0.1, speed: 6, life: 1.2 }); s.position.set(x, 7.4, z); L.add(s); sparks.push(s); }
  // аварийные красные лампы
  const emerM = glow('#ff2a1a', 2.4), emerBoxes = [];
  for (const [x, z, ry] of [[-17.9, 4, Math.PI / 2], [17.9, 4, -Math.PI / 2], [0, -9.9, 0], [-8, 13.9, Math.PI]]) {
    const e = bx(0.9, 0.45, 0.25, emerM, 0, 0, 0, null, false); e.position.set(x, 11.6, z); e.rotation.y = ry; L.add(e); emerBoxes.push(e);
  }
  const emer = [[-15, 10, 4], [15, 10, 4], [0, 10, -8], [-6, 10, 12]].map(([x, y, z]) => { const p = new THREE.PointLight('#ff2414', 0, 26, 1.4); p.position.set(x, y, z); L.add(p); return p; });
  const amb = new THREE.HemisphereLight('#ffe8c8', '#3a2a20', 0); L.add(amb);
  // окна: лунный свет + неон снаружи (подсвечивает дождь в окнах)
  const winLight = new THREE.SpotLight('#7f98d8', 0, 40, 0.8, 0.8, 1); winLight.position.set(0, 12, 26); winLight.target.position.set(0, 0, 4); L.add(winLight, winLight.target);

  function setLights({ chand: k = 0, sconce = k, lamp = 0, amb: a = 0, emergency = 0, win = 0, bulbsOn = k > 0.05 } = {}) {
    chandSpot.intensity = 80 * k; chandFill.intensity = 22 * k; chandSpot.castShadow = k > 0.05;
    for (const p of sconceLights) p.intensity = 5 * sconce;
    bulbM.color.set('#ffd9a0').multiplyScalar(bulbsOn ? 0.4 + 2.4 * k : 0.08);
    sconceM.color.set('#ffc985').multiplyScalar(sconce > 0.05 ? 0.4 + 1.9 * sconce : 0.06);
    lampLight.intensity = 9 * lamp; lampBulb.material.color.set('#ffe2a8').multiplyScalar(lamp > 0.05 ? 3 : 0.1);
    amb.intensity = a;
    for (const p of emer) p.intensity = 18 * emergency;
    emerM.color.set('#ff2a1a').multiplyScalar(emergency > 0.05 ? 2.6 : 0.25);
    winLight.intensity = 30 * win;
  }

  return { group: L, floor, floorRefl, deskRefl, doors, chand, bulbs, chandSpot, setLights, desk, phoneG, receiver, setCallerID, clockFace, setClock,
    lampLight, setMonitor, binder, binderPage, keyRing, bill, heroPhoneOnDesk, podcastGlow, rack, rackKeys, officeDoor, knobOut, knobIn, doorHole, cam1, cam3, toy,
    elev, doorL, doorR, cab, cabLight, setDial, stairs, chair, jacketOnChair, ceilDust, sparks, emerBoxes };
}

// ═════════════════════════ КОМНАТА ОХРАНЫ ═════════════════════════
// За задней стеной лобби: x∈[2,11], z∈[-17,-10.4]; дверь лобби (x 4.5–7.5) ведёт сюда.
export function buildOffice(scene) {
  const O = new THREE.Group(); scene.add(O);
  const conc = RIG.material('wall', '#ffffff', { map: RIG.proceduralTexture('concrete', { repeat: [3, 2], base: '#8a96c8' }) });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), RIG.material('default', '#ffffff', { map: RIG.proceduralTexture('linoleum', { repeat: [3, 3], base: '#7a6ab0' }), roughness: 0.7 }));
  fl.rotation.x = -Math.PI / 2; fl.position.set(6.5, 0.01, -13.7); fl.receiveShadow = true; O.add(fl);
  bx(9.5, 9.4, 0.4, conc, 6.5, 4.7, -17.2, O);       // задняя (мониторы)
  bx(0.4, 9.4, 7, conc, 2, 4.7, -13.7, O);            // левая
  bx(0.4, 9.4, 7, conc, 11, 4.7, -13.7, O);           // правая (окошко)
  bx(9.5, 0.4, 7.4, conc, 6.5, 9.4, -13.7, O, false);
  // стена со стороны лобби (внутренняя сторона), с проёмом под дверь x∈[4.5,7.5]
  bx(2.5, 9.4, 0.1, conc, 3.25, 4.7, -10.55, O); bx(3.5, 9.4, 0.1, conc, 9.25, 4.7, -10.55, O); bx(3, 2, 0.1, conc, 6, 8.4, -10.55, O);
  // стол и мониторы
  const deskM = RIG.material('plastic', '#3e4c9a', { roughness: 0.5 });
  bx(8, 0.3, 2.2, deskM, 6.5, 3, -15.8, O); bx(0.3, 3, 2, deskM, 2.8, 1.5, -15.8, O); bx(0.3, 3, 2, deskM, 10.2, 1.5, -15.8, O);
  const screens = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.position.set(4.2 + i * 2.3, 4.6, -16.6); O.add(g);
    bx(2.1, 1.7, 1, std('#1a1c20'), 0, 0, 0, g);
    const scr = RIG.createLabel({ w: 1.85, h: 1.4, bg: '#0a0f0a', emissive: true, draw: () => {} }); scr.position.set(0, 0, 0.51); g.add(scr);
    screens.push(scr);
  }
  const drawScreen = (i, t, mode) => screens[i].userData.redraw((g, W, H2) => {
    g.fillStyle = mode === 'off' ? '#030403' : '#0c140d'; g.fillRect(0, 0, W, H2);
    if (mode === 'off') return;
    for (let y = 0; y < H2; y += 6) { g.fillStyle = `rgba(160,255,170,${0.04 + 0.05 * hash(y + Math.floor(t * 12) + i * 31)})`; g.fillRect(0, y, W, 3); }
    g.fillStyle = '#b9ffbf'; g.font = 'bold 34px "JetBrains Mono", monospace'; g.fillText(`CAM 0${i + 1}`, 14, 40);
    if (mode === 'man' && i === 2) { g.fillStyle = 'rgba(200,220,200,.55)'; g.beginPath(); g.ellipse(W / 2, H2 * 0.55, W * 0.28, H2 * 0.42, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#000'; g.fillRect(W * 0.37, H2 * 0.4, 18, 22); g.fillRect(W * 0.58, H2 * 0.4, 18, 22); }
    g.fillStyle = 'rgba(255,60,60,.9)'; if (Math.floor(t * 2) % 2) { g.beginPath(); g.arc(W - 26, 30, 9, 0, Math.PI * 2); g.fill(); }
  });
  // свет: лампа дневного света под потолком + свечение мониторов + окошко
  const tube = bx(3, 0.2, 0.4, glow('#e8f2ff', 1.8), 6.5, 8.8, -13.5, O, false);
  const tubeLight = new THREE.PointLight('#dfe9ff', 0, 16, 1.4); tubeLight.position.set(6.5, 8.4, -13.5); O.add(tubeLight);
  const screenGlow = new THREE.PointLight('#a8c8ff', 0, 9, 1.6); screenGlow.position.set(6.5, 4.6, -15.2); O.add(screenGlow);
  // окошко с матовым стеклом (правая стена, высоко)
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshBasicMaterial({ color: '#2a3550', toneMapped: false })); frost.position.set(10.78, 7, -13.2); frost.rotation.y = -Math.PI / 2; O.add(frost);
  for (const [w, h, dz, dy] of [[0.2, 1.4, -0.9, 0], [0.2, 1.4, 0.9, 0], [0.2, 0.2, 0, 0.65], [0.2, 0.2, 0, -0.65]]) bx(0.25, dy ? 0.18 : 1.4, dy ? 1.9 : 0.18, std('#555'), 10.75, 7 + dy, -13.2 + dz, O);
  const sunBeam = FX.createBeam(THREE, { length: 12, radius: 1.4, color: '#ffc47a', opacity: 0.0 });
  sunBeam.position.set(10.6, 7, -13.2); sunBeam.pointAt(4, 0.5, -12.5); O.add(sunBeam);
  const sunLight = new THREE.SpotLight('#ffbf70', 0, 22, 0.35, 0.5, 1); sunLight.position.set(13, 8, -13.2); sunLight.target.position.set(4, 0.5, -12.4); O.add(sunLight, sunLight.target);
  const redLight = new THREE.PointLight('#ff2414', 0, 14, 1.5); redLight.position.set(6.5, 8, -12); O.add(redLight);
  // засов на двери изнутри
  const bolt = bx(0.8, 0.22, 0.22, RIG.material('metal', '#9aa1a8'), 7.2, 4.4, -10.35, O);
  const chair = new THREE.Group(); chair.position.set(6.3, 0, -13.6); O.add(chair);
  cyl(0.8, 0.8, 0.25, std('#222'), 0, 1.7, 0, chair); cyl(0.08, 0.08, 1.5, std('#777'), 0, 0.8, 0, chair, 8); bx(1.6, 1.8, 0.25, std('#222'), 0, 2.9, 0.8, chair);
  function setLights({ tube: k = 0, screens: s = 0, sun = 0, red = 0 } = {}) {
    tubeLight.intensity = 28 * k; tube.material.color.set('#e8f2ff').multiplyScalar(k > 0.05 ? 1.8 : 0.08);
    screenGlow.intensity = 8 * s; sunLight.intensity = 260 * sun; sunBeam.update(sun); sunBeam.material.uniforms.uOpacity.value = 0.16 * sun;
    frost.material.color.set(sun > 0.05 ? '#ffd9a0' : '#1c2436').multiplyScalar(sun > 0.05 ? 1.4 : 1);
    redLight.intensity = 26 * red;
  }
  return { group: O, screens, drawScreen, setLights, bolt, chair };
}

// ═════════════════════════ КОРИДОР 2-го ЭТАЖА ═════════════════════════
// Отдельно: x≈200. Коридор вдоль z∈[-30,20], ширина 7, номера 201…210 (208 — в глубине слева).
export function buildHall(scene) {
  const Hh = new THREE.Group(); Hh.position.set(200, 0, 0); scene.add(Hh);
  const carpetTex = canvasTex(128, 512, (g, w, h) => { g.fillStyle = '#4a1418'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a2228';
    for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 * 16; x < w; x += 32) g.fillRect(x, y, 14, 14); g.fillStyle = '#c8a14a'; g.fillRect(6, 0, 6, h); g.fillRect(w - 12, 0, 6, h); }, [1, 6]);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(7, 52), RIG.material('fabric', '#ffffff', { map: carpetTex })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.01, -5); fl.receiveShadow = true; Hh.add(fl);
  const paper = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#8a3a4a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,200,140,.14)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 10, h); }, [10, 2]);
  const wallM = RIG.material('wall', '#ffffff', { map: paper });
  bx(0.4, 9, 52, wallM, -3.7, 4.5, -5, Hh); bx(0.4, 9, 52, wallM, 3.7, 4.5, -5, Hh); bx(7.4, 0.4, 52, std('#bdb3a0'), 0, 9.2, -5, Hh, false);
  bx(7.4, 9, 0.4, wallM, 0, 4.5, -31, Hh);
  const doorM = RIG.material('plastic', '#3a2414', { roughness: 0.5, map: RIG.proceduralTexture('wood', { repeat: [1, 2], base: '#a0582a' }) });
  const doors = {};
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
    const num = 201 + i * 2 + (side > 0 ? 1 : 0), z = 14 - i * 9;
    const d = bx(0.25, 7, 3.2, doorM, side * 3.45, 3.5, z, Hh);
    const plate = RIG.createLabel({ w: 1.1, h: 0.5, bg: '#C9A24A', color: '#2a1a0c', font: 'bold 120px Oswald', text: String(num) });
    plate.position.set(side * 3.3, 6.2, z); plate.rotation.y = -side * Math.PI / 2; Hh.add(plate);
    const knob = cyl(0.15, 0.15, 0.3, brass(), side * 3.25, 3.5, z + 1.1, Hh, 10); knob.rotation.z = Math.PI / 2;
    doors[num] = d;
  }
  const sconceM = glow('#ffb870', 1.6); const lights = [];
  for (let i = 0; i < 4; i++) { const z = 9.5 - i * 12; for (const side of [-1, 1]) { const s = cyl(0.3, 0.45, 0.6, sconceM, side * 3.35, 6.6, z, Hh, 10); s.castShadow = false; }
    const p = new THREE.PointLight('#ffb870', 0, 14, 1.6); p.position.set(0, 7, z); Hh.add(p); lights.push(p); }
  // свет из-под двери 208 (z = 14 - 3*9 = -13, слева)
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 3), glow('#9fb6ff', 1.2)); under.rotation.set(-Math.PI / 2, 0, 0); under.position.set(3.3, 0.03, 14 - 3 * 9); Hh.add(under);
  const lamp = new THREE.HemisphereLight('#c8b8a0', '#20160e', 0); Hh.add(lamp);
  const camHall = new THREE.Group(); Hh.add(camHall);
  function setLights(k = 1, { underDoor = 0 } = {}) { for (const p of lights) p.intensity = 30 * k; sconceM.color.set('#ffb870').multiplyScalar(k > 0.05 ? 1.7 : 0.1); lamp.intensity = 0.15 * k; under.material.color.set('#9fb6ff').multiplyScalar(underDoor); under.visible = underDoor > 0.01; }
  return { group: Hh, doors, setLights, X: 200 };
}

// ═════════════════════════ ФАСАД, ПАРКОВКА, ТРАССА ═════════════════════════
export function buildOutside(scene) {
  const O = new THREE.Group(); scene.add(O);
  // земля: асфальт парковки + трава/лес
  const asph = RIG.proceduralTexture('asphalt', { repeat: [10, 6], base: '#3a3f66' });
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(120, 60), RIG.material('wet', '#ffffff', { map: asph, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2 }));
  lot.rotation.x = -Math.PI / 2; lot.position.set(0, 0, 44); lot.receiveShadow = true; O.add(lot);
  const puddles = FX.createReflectiveFloor(THREE, { width: 120, depth: 60, resolution: [768, 432], blur: 3, strength: 0.75, mask: FX.puddleMask(THREE, { count: 14 }), maskRepeat: [3, 2] });
  puddles.position.set(0, 0.03, 44); O.add(puddles);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), std('#121a12', { roughness: 0.95 })); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.02; O.add(grass);
  // трасса z∈[74,86]
  const road = new THREE.Mesh(new THREE.PlaneGeometry(900, 12), RIG.material('wet', '#ffffff', { map: RIG.proceduralTexture('asphalt', { repeat: [80, 1], base: '#34385e' }), roughness: 0.4 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, 80); road.receiveShadow = true; O.add(road);
  for (let x = -440; x < 440; x += 8) bx(4, 0.03, 0.3, std('#d8c66a', { roughness: 0.6 }), x, 0.04, 80, O, false);
  // фасад: нижний этаж — стена лобби (её делает buildLobby); крылья и верхние этажи — сплошной корпус
  const brick = RIG.material('wall', '#ffffff', { map: RIG.proceduralTexture('brick', { repeat: [14, 10], base: '#7c3a2e' }) });
  const brickW = RIG.material('wall', '#ffffff', { map: RIG.proceduralTexture('brick', { repeat: [5, 3], base: '#7c3a2e' }) });
  // этажи 2–5 над лобби (y 13…46); в корпусе — проём под последнее окно 4-го этажа (x 31.5…36.5, y 30.4…35.6)
  bx(71.5, 33, 27, brick, -4.25, 29.5, 1, O); bx(8.5, 17.4, 27, brick, 35.75, 21.7, 1, O); bx(8.5, 10.4, 27, brick, 35.75, 40.8, 1, O); bx(3.5, 5.2, 27, brick, 38.25, 33, 1, O);
  bx(15.4, 13, 27, brickW, -32.3, 6.5, 1, O); bx(21.4, 13, 27, brickW, 29.3, 6.5, 1, O);   // крылья 1-го этажа
  // наружная облицовка фасада 1-го этажа вокруг окон и двери (z=14.55)
  const trimM = std('#d7ccb5', { roughness: 0.7 });
  for (const [w, x] of [[4, -16], [3, -4.5], [3, 4.5], [4, 16]]) bx(w, 13, 0.3, brickW, x, 6.5, 14.6, O);
  bx(8, 2.2, 0.3, brickW, -10, 1.1, 14.6, O); bx(8, 2.2, 0.3, brickW, 10, 1.1, 14.6, O);
  bx(8, 3, 0.3, brickW, -10, 11.5, 14.6, O); bx(8, 3, 0.3, brickW, 10, 11.5, 14.6, O); bx(6, 4.5, 0.3, brickW, 0, 10.75, 14.6, O);
  bx(82, 0.8, 1, trimM, 0, 13.2, 14.9, O); bx(84, 1.6, 2, trimM, 0, 46.6, 14.2, O);
  // окна верхних этажей: ряды y = 17, 25, 33(4-й), 41; столбцы x = -34…34 шаг 8.5
  const winM = new THREE.MeshStandardMaterial({ color: '#2a3c8a', roughness: 0.1, metalness: 0.3, emissive: '#1a2a6a', emissiveIntensity: 0.35 });
  const plankM = RIG.material('wall', '#ffffff', { map: RIG.proceduralTexture('wood', { repeat: [1, 1], base: '#9a6a3a' }) });
  const windows4 = []; let lastWin = null;
  for (const [fi, y] of [[2, 17], [3, 25], [4, 33], [5, 41]]) for (let c = 0; c < 9; c++) {
    const x = -34 + c * 8.5;
    if (fi === 4 && c === 8) {   // рама без заглушки: за стеклом комната
      bx(4.4, 0.4, 0.3, trimM, x, y + 2.5, 14.6, O, false); bx(4.4, 0.4, 0.3, trimM, x, y - 2.5, 14.6, O, false);
      bx(0.4, 5.4, 0.3, trimM, x - 2.0, y, 14.6, O, false); bx(0.4, 5.4, 0.3, trimM, x + 2.0, y, 14.6, O, false);
    } else bx(4.4, 5.4, 0.3, trimM, x, y, 14.55, O, false);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.6), winM); w.position.set(x, y, 14.72); O.add(w);
    bx(0.15, 4.6, 0.1, trimM, x, y, 14.75, O, false);
    if (fi === 4 && c < 8) {   // заколочены
      for (let k = 0; k < 4; k++) { const p = bx(4.4, 0.7, 0.25, plankM, x, y - 1.6 + k * 1.05, 14.95, O); p.rotation.z = (hash(c * 7 + k) - 0.5) * 0.25; }
      windows4.push(w);
    }
    if (fi === 4 && c === 8) lastWin = { x, y, glass: w };
  }
  // последнее окно справа на 4-м: комната за стеклом + штора
  const room = new THREE.Group(); room.position.set(lastWin.x, lastWin.y - 2.6, 14.5); O.add(room);
  const roomWall = RIG.material('wall', '#ffffff', { map: RIG.proceduralTexture('concrete', { repeat: [2, 2], base: '#c8a070' }) });
  bx(5, 0.2, 5, std('#3a2a1e'), 0, 0, -2.5, room); bx(5, 5.2, 0.2, roomWall, 0, 2.6, -5, room); bx(5, 0.2, 5, roomWall, 0, 5.2, -2.5, room, false);
  bx(0.2, 5.2, 5, roomWall, -2.5, 2.6, -2.5, room); bx(0.2, 5.2, 5, roomWall, 2.5, 2.6, -2.5, room);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glow('#ffd9a0', 2)); bulb.position.set(0, 4.7, -2.5); room.add(bulb);
  const roomLight = new THREE.PointLight('#ffd9a0', 0, 8, 1.4); roomLight.position.set(lastWin.x, lastWin.y + 1.6, 12.2); O.add(roomLight);
  lastWin.glass.material = new THREE.MeshPhysicalMaterial({ color: '#cfe0ff', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false });
  const curtainM = RIG.material('fabric', '#7b2430');
  const curtainL = bx(1.85, 4.6, 0.12, curtainM, lastWin.x - 0.9, lastWin.y, 14.25, O, false);
  const curtainR = bx(1.85, 4.6, 0.12, curtainM, lastWin.x + 0.9, lastWin.y, 14.25, O, false);
  // вывеска на фасаде
  const hotelSign = RIG.createLabel({ w: 22, h: 3.2, bg: '#1b120c', emissive: true, draw: (g, W, H2) => {
    g.fillStyle = '#1b120c'; g.fillRect(0, 0, W, H2); g.strokeStyle = '#c9a24a'; g.lineWidth = 10; g.strokeRect(10, 10, W - 20, H2 - 20);
    RIG.fitText(g, 'THE PINEWOOD HOTEL', 40, 20, W - 80, H2 - 40, { family: 'Oswald, Arial', weight: '700', max: 220, color: '#f2d38a' });
  } });
  hotelSign.material.color.setScalar(1.6); hotelSign.position.set(0, 14.9, 15.0); O.add(hotelSign);
  // козырёк над входом с лампами
  bx(12, 0.6, 6, std('#2a1d14'), 0, 9.6, 17.6, O); for (const x of [-5.5, 5.5]) cyl(0.2, 0.2, 9.6, brass(), x, 4.8, 20.2, O, 10);
  const canopyLight = new THREE.PointLight('#ffcf98', 0, 18, 1.5); canopyLight.position.set(0, 9, 17.6); O.add(canopyLight);
  const canopyBulbs = []; for (const x of [-4, 0, 4]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), glow('#ffd9a0', 2.5)); b.position.set(x, 9.2, 19.5); O.add(b); canopyBulbs.push(b); }
  // неоновая вывеска NO VACANCY на столбе у дороги
  const neon = new THREE.Group(); neon.position.set(14, 0, 66); neon.rotation.y = -0.35; O.add(neon);
  cyl(0.3, 0.3, 14, std('#333', { metalness: 0.6, roughness: 0.4 }), 0, 7, 0, neon, 10);
  bx(11, 4.4, 0.6, std('#141414'), 0, 15.5, 0, neon);
  const neonPine = RIG.createLabel({ w: 10.4, h: 1.6, bg: '#141414', emissive: true, draw: (g, W, H2) => { g.fillStyle = '#141414'; g.fillRect(0, 0, W, H2);
    RIG.fitText(g, 'PINEWOOD HOTEL', 20, 10, W - 40, H2 - 20, { family: 'Oswald, Arial', weight: '700', max: 180, color: '#ffdca0' }); } });
  neonPine.position.set(0, 16.5, 0.32); neonPine.material.color.setScalar(1.8); neon.add(neonPine);
  const neonNoVac = RIG.createLabel({ w: 10.4, h: 1.7, bg: '#141414', emissive: true, draw: (g, W, H2) => { g.fillStyle = '#141414'; g.fillRect(0, 0, W, H2);
    g.shadowColor = '#ff2a2a'; g.shadowBlur = 30; RIG.fitText(g, 'NO VACANCY', 20, 10, W - 40, H2 - 20, { family: 'Oswald, Arial', weight: '700', max: 200, color: '#ff4a3a' }); } });
  neonNoVac.position.set(0, 14.4, 0.32); neon.add(neonNoVac);
  const neonLight = new THREE.PointLight('#ff3a2a', 0, 34, 1.3); neonLight.position.set(14, 14, 68); O.add(neonLight);
  // фонари вдоль трассы
  const posts = [];
  for (const x of [-60, -20, 40, 80]) { const p = RIG.createLampPost({ height: 11, intensity: 90 }); p.setOn(0); p.position.set(x, 0, 73); O.add(p); posts.push(p); }
  // сосны
  const pineM = RIG.material('plastic', '#1f7a45', { roughness: 0.6 }), trunkM = std('#7a4a2a');
  const pines = new THREE.Group(); O.add(pines);
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1, x = (hash(i) - 0.5) * 300, z = 94 + hash(i + 0.3) * 60;
    const zz = i < 40 ? z : -20 - hash(i + 0.7) * 50; const xx = i < 40 ? x : side * (50 + hash(i + 0.2) * 80);
    const h = 14 + hash(i + 0.9) * 12;
    cyl(0.5, 0.6, 3, trunkM, xx, 1.5, zz, pines, 6);
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(4.5 - k * 1.2, h * 0.45, 8), pineM); c.position.set(xx, 3 + k * h * 0.22 + h * 0.2, zz); c.castShadow = true; pines.add(c); }
  }
  // луна/небо
  const moonLight = new THREE.DirectionalLight('#8fa6e8', 0); moonLight.position.set(-40, 80, 120); moonLight.target.position.set(0, 0, 30);
  moonLight.castShadow = true; moonLight.shadow.mapSize.set(2048, 2048); const sc = moonLight.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 300;
  moonLight.shadow.bias = -0.0004; moonLight.shadow.normalBias = 0.04; O.add(moonLight, moonLight.target);
  const sky = new THREE.HemisphereLight('#2a3a66', '#0a0c10', 0); O.add(sky);
  // свет из окон лобби на улицу
  const spill = new THREE.SpotLight('#ffcf98', 0, 50, 0.9, 0.8, 1.2); spill.position.set(0, 9, 12); spill.target.position.set(0, 0, 32); O.add(spill, spill.target);
  return { group: O, lot, puddles, road, moonLight, sky, spill, neon, neonNoVac, neonLight, neonPine, canopyLight, canopyBulbs, posts, lastWin, curtainL, curtainR, roomLight, windows4, hotelSign };
}

// ═════════════════════════ ОБОЧИНА (предыстория) ═════════════════════════
export function buildRoadside(scene) {
  const R = new THREE.Group(); R.position.set(-300, 0, 0); scene.add(R);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 60), RIG.material('wet', '#ffffff', { map: RIG.proceduralTexture('asphalt', { repeat: [20, 6], base: '#34385e' }), roughness: 0.35 }));
  g.rotation.x = -Math.PI / 2; g.position.set(0, 0.01, 80); g.receiveShadow = true; R.add(g);
  for (let x = -100; x < 100; x += 8) bx(4, 0.03, 0.3, std('#d8c66a'), x, 0.04, 80, R, false);
  const lamp = RIG.createLampPost({ height: 11, intensity: 90 }); lamp.setOn(0); lamp.position.set(7, 0, 87); lamp.rotation.y = Math.PI; R.add(lamp);
  const lampLight = new THREE.SpotLight('#ffcf8a', 0, 30, 0.7, 0.6, 1.3); lampLight.position.set(-300 + 5.2, 10.4, 87); lampLight.target.position.set(-300 + 1, 0, 80);
  lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024); scene.add(lampLight, lampLight.target);
  const sky = new THREE.HemisphereLight('#2a3a66', '#0a0c10', 0); R.add(sky);
  const pineM = RIG.material('plastic', '#1f7a45', { roughness: 0.6 });
  for (let i = 0; i < 24; i++) { const x = (hash(i + 5) - 0.5) * 160, z = 96 + hash(i + 2) * 40, h = 16 + hash(i) * 10;
    for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(4.5 - k * 1.2, h * 0.45, 8), pineM); c.position.set(x, 3 + k * h * 0.22 + h * 0.2, z); R.add(c); } }
  const smoke = FX.createSparkles(THREE, { count: 70, scale: [3, 6, 3], size: 4, speed: 1.2, opacity: 0.35, color: '#c8c8c8', height: 1080 });
  smoke.position.set(-300 - 1, 5, 78.5); scene.add(smoke);
  return { group: R, lampLight, sky, smoke, X: -300 };
}
