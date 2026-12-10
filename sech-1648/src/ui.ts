import type { Game } from './game';
import type { Input, CameraCtl } from './input';
import { Unit, Building } from './entities';
import { UNITS, BUILDINGS, BUILD_ORDER, RES_KINDS, RES_NAMES, TOWER, type Res, type UnitKind, type BuildingKind, type ResKind } from './config';
import { ICONS } from './icons';
import { HALF } from './map';
import { sfx } from './audio';
import type { Effects } from './effects';

const $ = (id: string) => document.getElementById(id)!;

function costHtml(cost: Partial<Res>, game: Game): string {
  return (Object.keys(cost) as ResKind[]).map((k) => {
    const lack = game.res[0][k] < (cost[k] ?? 0);
    return `<span class="cost ${lack ? 'lack' : ''}"><i>${ICONS[k]}</i>${cost[k]}</span>`;
  }).join('');
}

const STATE_TEXT = (u: Unit): string => {
  if (u.dead) return 'Пал в бою';
  if (u.kind === 'villager') {
    if (u.order === 'gather') {
      if (u.returning) return `Несёт: ${Math.floor(u.carry)} ${RES_NAMES[u.res!].toLowerCase()}`;
      return u.nodeKind === 'tree' ? 'Рубит лес' : u.nodeKind === 'field' ? 'Жнёт пшеницу' : u.res === 'gold' ? 'Добывает золото' : 'Добывает руду';
    }
    if (u.order === 'build') return 'Строит';
  }
  if (u.target) {
    if (u.kind === 'musket') return u.reload > 0 ? 'Перезаряжает мушкет' : 'Целится';
    if (u.kind === 'cannon') return u.reload > 0 ? 'Банят ствол, заряжают' : 'Наводят орудие';
    return 'В бою';
  }
  if (u.order === 'move') return 'Марширует';
  if (u.order === 'amove') return 'Наступает';
  if (u.squad && u.squad.members.length > 1) return u.squad.formation === 'line' ? 'В шеренге' : u.squad.formation === 'square' ? 'В каре' : 'Свободный строй';
  return 'Ожидает приказа';
};

export class UI {
  mm: HTMLCanvasElement;
  mmx: CanvasRenderingContext2D;
  private infoT = 0;
  private cmdKey = '';
  private mmDrag = false;
  private tip: HTMLElement;
  private msgs: HTMLElement;

  constructor(private game: Game, private input: Input, private cam: CameraCtl, private fx: Effects, private mmBase: HTMLCanvasElement) {
    this.mm = $('minimap') as HTMLCanvasElement;
    this.mmx = this.mm.getContext('2d')!;
    this.tip = $('tip');
    this.msgs = $('msgs');
    for (const k of RES_KINDS) ($(`ri-${k}`)).innerHTML = ICONS[k];
    $('ri-pop').innerHTML = ICONS.pop;
    $('ri-timer').innerHTML = ICONS.timer;
    for (const k of RES_KINDS) ($(`res-${k}`)).parentElement!.title = RES_NAMES[k];
    this.bindMinimap();
    $('btn-sound').innerHTML = ICONS.sound;
    $('btn-pause').innerHTML = ICONS.pause;
    $('btn-sound').onclick = () => { sfx.init(); sfx.setMuted(!sfx.muted); $('btn-sound').innerHTML = sfx.muted ? ICONS.mute : ICONS.sound; };
    $('btn-pause').onclick = () => { input.paused = !input.paused; input.onPause(input.paused); };
    input.onPause = (p) => { $('btn-pause').innerHTML = p ? ICONS.play : ICONS.pause; $('paused').style.display = p ? 'block' : 'none'; };
    input.onSelectionChange = () => { this.cmdKey = ''; this.infoT = 0; };
    game.onMessage = (t, k) => this.message(t, k);
    document.addEventListener('mousemove', (e) => {
      if (this.tip.style.display === 'block') {
        const w = this.tip.offsetWidth, h = this.tip.offsetHeight;
        this.tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px';
        this.tip.style.top = Math.max(8, e.clientY - h - 14) + 'px';
      }
    });
  }

  message(text: string, kind: 'info' | 'warn' | 'good' = 'info') {
    const el = document.createElement('div');
    el.className = 'msg ' + kind;
    el.textContent = text;
    this.msgs.prepend(el);
    while (this.msgs.children.length > 5) this.msgs.lastChild!.remove();
    setTimeout(() => el.classList.add('fade'), 4500);
    setTimeout(() => el.remove(), 5500);
  }

  // ---------- мини-карта ----------
  private bindMinimap() {
    const toWorld = (e: MouseEvent) => {
      const r = this.mm.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * HALF * 2 - HALF, z: ((e.clientY - r.top) / r.height) * HALF * 2 - HALF };
    };
    this.mm.addEventListener('mousedown', (e) => {
      sfx.init();
      const p = toWorld(e);
      if (e.button === 0) { this.mmDrag = true; this.cam.tx = p.x; this.cam.tz = p.z + this.cam.dist * 0.25; }
      else if (e.button === 2) this.input.issueMove(p.x, p.z, this.input.mode === 'amove');
    });
    window.addEventListener('mousemove', (e) => { if (this.mmDrag) { const p = toWorld(e); this.cam.tx = Math.max(-HALF, Math.min(HALF, p.x)); this.cam.tz = Math.max(-HALF, Math.min(HALF + 20, p.z + this.cam.dist * 0.25)); } });
    window.addEventListener('mouseup', () => { this.mmDrag = false; });
    this.mm.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  drawMinimap() {
    const c = this.mmx, W = this.mm.width;
    const k = W / (HALF * 2);
    c.drawImage(this.mmBase, 0, 0, W, W);
    const P = (x: number) => (x + HALF) * k;
    for (const b of this.game.buildings) {
      if (b.dead) continue;
      const s = b.st.radius * k * 1.6;
      c.fillStyle = b.team === 0 ? '#3a6ae0' : '#c0283a';
      c.strokeStyle = '#1a120a';
      c.lineWidth = 1;
      c.fillRect(P(b.x) - s / 2, P(b.z) - s / 2, s, s);
      c.strokeRect(P(b.x) - s / 2, P(b.z) - s / 2, s, s);
    }
    const sel = new Set(this.input.sel.units);
    for (const u of this.game.units) {
      if (u.dead) continue;
      c.fillStyle = sel.has(u) ? '#ffffff' : u.team === 0 ? (u.kind === 'villager' ? '#9fc0ff' : '#5a8cff') : (u.kind === 'villager' ? '#ff9a9a' : '#ff3a3a');
      const s = u.kind === 'cavalry' || u.kind === 'cannon' ? 3 : 2;
      c.fillRect(P(u.x) - s / 2, P(u.z) - s / 2, s, s);
    }
    // вспышки боя
    const now = this.fx.time;
    for (const p of this.fx.battlePings) {
      const a = 1 - (now - p.t) / 1.2;
      c.strokeStyle = `rgba(255,220,90,${a})`;
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(P(p.x), P(p.z), 2 + (1 - a) * 6, 0, 6.28);
      c.stroke();
    }
    // область видимости камеры
    const H = window.innerHeight, Wd = window.innerWidth;
    const corners = [[0, 40], [Wd, 40], [Wd, H - 170], [0, H - 170]].map(([x, y]) => this.input.groundAt(x, y));
    if (corners.every((q) => q)) {
      c.strokeStyle = 'rgba(255,250,230,0.9)';
      c.lineWidth = 1.2;
      c.beginPath();
      corners.forEach((q, i) => (i ? c.lineTo(P(q!.x), P(q!.z)) : c.moveTo(P(q!.x), P(q!.z))));
      c.closePath();
      c.stroke();
    }
  }

  // ---------- верхняя полоса ----------
  updateTop() {
    const r = this.game.res[0];
    for (const k of RES_KINDS) $(`res-${k}`).textContent = String(Math.floor(r[k]));
    const used = this.game.popUsed(0), cap = this.game.popCap(0);
    const pe = $('res-pop');
    pe.textContent = `${used}/${cap}`;
    pe.classList.toggle('full', used >= cap);
    const t = Math.floor(this.game.time);
    $('timer').textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  // ---------- нижняя панель ----------
  update(dt: number) {
    this.updateTop();
    this.infoT -= dt;
    if (this.infoT <= 0) {
      this.infoT = 0.2;
      this.renderInfo();
      this.renderCmds();
    }
  }

  private renderInfo() {
    const { units, building } = this.input.sel;
    const el = $('info');
    if (building) { el.innerHTML = this.buildingInfo(building); this.bindQueue(building); return; }
    const alive = units.filter((u) => !u.dead);
    if (!alive.length) {
      const g = this.game;
      const mine = g.units.filter((u) => !u.dead && u.team === 0);
      const army = mine.filter((u) => u.kind !== 'villager').length;
      el.innerHTML = `<div class="idle-info"><h3>Войско Запорожское</h3>
        <div class="stat-row"><span>Казаков в строю:</span><b>${army}</b></div>
        <div class="stat-row"><span>Селян:</span><b>${mine.length - army}</b></div>
        <div class="stat-row"><span>Сражено врагов:</span><b>${g.stats.kills[0]}</b></div>
        <div class="stat-row"><span>Потери:</span><b>${g.stats.lost[0]}</b></div>
        <p class="hint">ЛКМ / рамка — выбрать. ПКМ — приказ. Двойной клик — все такие же на экране.</p></div>`;
      return;
    }
    if (alive.length === 1) {
      const u = alive[0];
      const st = u.st;
      const name = st.names[u.team];
      const atk = st.ranged ? `${st.ranged.dmg} (дальн. ${st.ranged.range})` : st.melee ? `${st.melee.dmg}` : '—';
      el.innerHTML = `<div class="single">
        <div class="portrait ${u.team ? 'enemy' : ''}">${ICONS[u.kind]}</div>
        <div class="single-body">
          <h3>${name}${u.team ? ' <small>(враг)</small>' : ''}</h3>
          <div class="hpbar"><div style="width:${(u.hp / st.hp) * 100}%"></div><span>${Math.ceil(u.hp)} / ${st.hp}</span></div>
          <div class="stats"><span>Атака <b>${atk}</b></span><span>Броня <b>${st.armor}</b></span><span>Скорость <b>${st.speed}</b></span></div>
          <div class="state">${STATE_TEXT(u)}</div>
          <p class="desc">${st.desc}</p>
        </div></div>`;
      return;
    }
    const groups = new Map<UnitKind, Unit[]>();
    for (const u of alive) { let g = groups.get(u.kind); if (!g) groups.set(u.kind, (g = [])); g.push(u); }
    let html = `<div class="multi"><h3>Отряд: ${alive.length}</h3><div class="groups">`;
    for (const [k, g] of groups) {
      const hp = g.reduce((s, u) => s + u.hp / u.st.hp, 0) / g.length;
      html += `<button class="grp" data-kind="${k}" title="${UNITS[k].names[0]} — выбрать только их">${ICONS[k]}<b>${g.length}</b><i style="width:${hp * 100}%"></i></button>`;
    }
    const f = alive.find((u) => u.squad)?.squad?.formation;
    html += `</div><div class="state">${f ? 'Строй: ' + (f === 'line' ? 'шеренга' : f === 'square' ? 'каре' : 'свободный') : ''}</div></div>`;
    el.innerHTML = html;
    el.querySelectorAll<HTMLButtonElement>('.grp').forEach((b) => {
      b.onclick = () => { sfx.click(); this.input.setSel(alive.filter((u) => u.kind === b.dataset.kind), null); };
    });
  }

  private buildingInfo(b: Building): string {
    const st = b.st;
    let status = '';
    if (!b.complete) status = `Строится: ${Math.floor(b.progress * 100)}%`;
    else if (b.kind === 'forge') status = 'Куёт железо и порох: +1/с';
    else if (b.kind === 'house') status = `+${st.popCap} к населению`;
    else if (b.kind === 'townhall') status = `+${st.popCap} к населению · принимает ресурсы`;
    else if (b.kind === 'mill') status = 'Поле даёт еду без конца';
    else if (b.kind === 'tower') status = `Обстрел: ${TOWER.dmg} урона, ${TOWER.range} шагов`;
    let q = '';
    if (b.queue.length) {
      q = '<div class="queue">' + b.queue.map((it, i) => {
        const p = i === 0 ? (it.t / UNITS[it.kind].time) * 100 : 0;
        return `<button class="qi" data-i="${i}" title="Отменить">${ICONS[it.kind]}<i style="width:${p}%"></i></button>`;
      }).join('') + '</div>';
    }
    return `<div class="single">
      <div class="portrait bld ${b.team ? 'enemy' : ''}">${ICONS[b.kind]}</div>
      <div class="single-body">
        <h3>${st.names[b.team]}${b.team ? ' <small>(враг)</small>' : ''}</h3>
        <div class="hpbar"><div style="width:${(b.hp / st.hp) * 100}%"></div><span>${Math.ceil(b.hp)} / ${st.hp}</span></div>
        <div class="state">${status}</div>
        ${q || `<p class="desc">${st.desc}${st.trains.length && b.team === 0 ? '<br><i>ПКМ по земле — точка сбора.</i>' : ''}</p>`}
      </div></div>`;
  }

  private bindQueue(b: Building) {
    $('info').querySelectorAll<HTMLButtonElement>('.qi').forEach((el) => {
      el.onclick = () => { if (b.team === 0) { this.game.cancelTrain(b, Number(el.dataset.i)); sfx.click(); this.infoT = 0; } };
    });
  }

  private renderCmds() {
    const { units, building } = this.input.sel;
    const own = units.filter((u) => !u.dead && u.team === 0);
    const el = $('cmds');
    let key = '';
    type Btn = { id: string; icon: string; label: string; hot?: string; tip: string; cost?: Partial<Res>; on: (e: MouseEvent) => void; active?: boolean; disabled?: boolean; badge?: string };
    const btns: Btn[] = [];
    if (building && building.team === 0 && !building.dead) {
      if (building.complete) {
        for (const k of building.st.trains) {
          const st = UNITS[k];
          const n = building.queue.filter((q) => q.kind === k).length;
          btns.push({
            id: 'train-' + k, icon: ICONS[k], label: st.names[0], cost: st.cost, badge: n ? String(n) : '',
            tip: `<b>${st.names[0]}</b><div class="tcost">${costHtml(st.cost, this.game)}</div><p>${st.desc}</p><p class="th">Shift+клик — пачка из 5</p>`,
            disabled: !this.game.canAfford(0, st.cost),
            on: (e) => { sfx.init(); const c = this.game.train(building, k, e.shiftKey ? 5 : 1); if (c) sfx.click(); this.infoT = 0; },
          });
        }
      }
      key = 'b' + building.id + building.complete + btns.map((b) => b.disabled + (b.badge ?? '')).join();
    } else if (own.length) {
      const vills = own.filter((u) => u.kind === 'villager');
      const mil = own.filter((u) => u.kind !== 'villager');
      if (vills.length) {
        for (const k of BUILD_ORDER) {
          const st = BUILDINGS[k];
          btns.push({
            id: 'build-' + k, icon: ICONS[k], label: st.names[0], cost: st.cost,
            tip: `<b>${st.names[0]}</b><div class="tcost">${costHtml(st.cost, this.game)}</div><p>${st.desc}</p>`,
            disabled: !this.game.canAfford(0, st.cost), active: this.input.placeKind === k,
            on: () => { sfx.click(); if (this.game.canAfford(0, st.cost)) this.input.startPlace(k as BuildingKind); else { sfx.error(); this.message('Не хватает ресурсов', 'warn'); } },
          });
        }
      }
      if (mil.length) {
        const f = mil.find((u) => u.squad)?.squad?.formation;
        btns.push({ id: 'f-line', icon: ICONS.line, label: 'Шеренга', hot: '1', active: f === 'line', tip: '<b>Шеренга [1]</b><p>Широкий фронт — идеально для залпа мушкетёров.</p>', on: () => this.input.formation('line') });
        btns.push({ id: 'f-square', icon: ICONS.square, label: 'Каре', hot: '2', active: f === 'square', tip: '<b>Каре [2]</b><p>Полый квадрат лицом наружу — защита от конницы.</p>', on: () => this.input.formation('square') });
        btns.push({ id: 'f-loose', icon: ICONS.loose, label: 'Свободный', hot: '3', active: f === 'loose', tip: '<b>Свободный строй [3]</b><p>Разреженный порядок — меньше потерь от ядер.</p>', on: () => this.input.formation('loose') });
        btns.push({ id: 'amove', icon: ICONS.amove, label: 'В атаку', hot: 'A', active: this.input.mode === 'amove', tip: '<b>Атака в движении [A + ЛКМ]</b><p>Идти к точке, вступая в бой со всеми встречными врагами.</p>', on: () => { sfx.click(); this.input.startAttackMove(); } });
      }
      btns.push({ id: 'stop', icon: ICONS.stop, label: 'Стой', hot: 'H', tip: '<b>Стой [H]</b><p>Прекратить выполнение приказа.</p>', on: () => this.input.stop() });
      key = 'u' + own.map((u) => u.id).join(',').slice(0, 200) + btns.map((b) => `${b.disabled}${b.active}`).join();
    } else key = 'none';
    if (key === this.cmdKey) return;
    this.cmdKey = key;
    this.tip.style.display = 'none';
    el.innerHTML = '';
    for (const b of btns) {
      const e = document.createElement('button');
      e.className = 'cmd' + (b.active ? ' active' : '') + (b.disabled ? ' disabled' : '');
      e.innerHTML = `${b.icon}${b.hot ? `<kbd>${b.hot}</kbd>` : ''}${b.badge ? `<em>${b.badge}</em>` : ''}<span>${b.label}</span>`;
      e.onclick = (ev) => b.on(ev);
      e.onmouseenter = () => { this.tip.innerHTML = b.tip; this.tip.style.display = 'block'; };
      e.onmouseleave = () => { this.tip.style.display = 'none'; };
      el.appendChild(e);
    }
    if (!btns.length) el.innerHTML = '<div class="cmd-empty">Приказы появятся, когда вы выберете своих людей или здание</div>';
  }
}
