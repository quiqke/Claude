import type { Game } from './game';
import type { Input } from './input';
import type { CamCtl } from './camera';
import { OP_COL } from './markers';
import { sfx } from './audio';

const $ = (id: string) => document.getElementById(id)!;
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const SV = {
  visor: (c: string) => `<svg viewBox="0 0 24 24"><path d="M3 14c0-6 4-10 9-10s9 4 9 10v2H3z" fill="#1d2428"/><rect x="5" y="11" width="14" height="3.4" rx="1.4" fill="${c}"/></svg>`,
  mute: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ff6a5a" stroke-width="2" fill="none"/></svg>',
  snd: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" stroke="#cfe6f0" stroke-width="1.8" fill="none"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
};

export class UI {
  private cards: HTMLElement[] = [];
  private t = 0; private toastT: number | null = null; private lastMsg = '';
  constructor(private g: Game, private input: Input, private cam: CamCtl, private ctl: { togglePause(): void; retry(): void; revive(): void }) {
    g.ops.forEach((u, i) => {
      const c = document.createElement('div'); c.className = 'card'; c.style.setProperty('--cc', hex(OP_COL[i]));
      c.innerHTML = `<div class="av">${SV.visor(hex(OP_COL[i]))}</div><div class="nm">${u.name}<small>${i === 0 ? 'POINT [1]' : 'BREACHER [2]'}</small></div><div class="hpb"><i></i></div><div class="st"></div>`;
      c.addEventListener('pointerdown', (e) => { e.preventDefault(); if (u.alive) this.input.select(u, e.shiftKey); });
      $('squad').appendChild(c); this.cards.push(c);
    });
    const press = (id: string, fn: () => void) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.init(); fn(); });
    press('bAll', () => this.input.selectAll()); press('bBreach', () => this.input.breach()); press('bFlash', () => this.input.toggleThrow());
    press('bExec', () => this.ctl.togglePause()); press('bPause', () => this.ctl.togglePause());
    press('bMute', () => { sfx.setMuted(!sfx.muted); this.icons(); });
    $('bRetry').addEventListener('click', () => this.ctl.retry()); $('bRevive').addEventListener('click', () => this.ctl.revive());
    g.onRadio = (m, k, who) => this.radio(m, k ?? 'info', who ?? 'CMD');
    g.onFlashScreen = (a) => { const f = $('flashfx'); f.style.transition = 'none'; f.style.opacity = String(Math.min(1, a * 1.4)); void f.offsetWidth; f.style.transition = `opacity ${0.5 + a * 2.2}s ease-out`; f.style.opacity = '0'; };
    input.onHint = (t) => this.toast(t);
    this.icons();
  }
  icons() { $('bMute').innerHTML = sfx.muted ? SV.mute : SV.snd; $('bPause').innerHTML = this.g.paused ? SV.play : SV.pause; }
  toast(t: string, ms = 2400) {
    const el = $('toast'); el.textContent = t; el.classList.add('on'); if (this.toastT) clearTimeout(this.toastT);
    this.toastT = window.setTimeout(() => el.classList.remove('on'), ms);
  }
  radio(msg: string, kind: string, who: string) {
    const log = $('radio'), d = document.createElement('div'); d.className = 'rl ' + kind; d.innerHTML = `<b>${who}</b>`; d.append(msg);
    log.appendChild(d); while (log.children.length > 4) log.firstChild!.remove();
    setTimeout(() => d.classList.add('fade'), 6500); setTimeout(() => d.remove(), 7600);
  }
  showEnd(win: boolean, canRevive: boolean) {
    const g = this.g, e = $('end'); e.classList.remove('hidden');
    $('endTag').textContent = win ? 'MISSION 01 // DEBRIEF' : 'SQUAD LOST // SIGNAL TERMINATED';
    const h = $('endH'); h.textContent = win ? 'MISSION COMPLETE' : 'MISSION FAILED'; h.className = win ? 'win' : 'lose';
    const s = g.stats, tm = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`;
    const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
    let rank = 'C'; if (win) rank = s.downed === 0 && s.time < 240 ? 'S' : s.downed === 0 ? 'A' : s.time < 420 ? 'B' : 'C'; else rank = '—';
    $('endStats').innerHTML = `<div>Time<b>${tm}</b></div><div>Hostiles down<b>${s.kills}/${g.enemies.length}</b></div><div>Operators lost<b>${s.downed}</b></div><div>Accuracy<b>${acc}%</b></div><div>Flashbangs left<b>${g.flashes}</b></div><div>Rank<b>${rank}</b></div>`;
    $('bRevive').classList.toggle('hidden', win || !canRevive);
    $('bRetry').textContent = win ? 'PLAY AGAIN' : 'RETRY MISSION';
  }
  hideEnd() { $('end').classList.add('hidden'); }
  update(dt: number) {
    const g = this.g; this.t += dt; if (this.t < 0.08) return; this.t = 0;
    g.ops.forEach((u, i) => {
      const c = this.cards[i]; c.classList.toggle('sel', g.sel.includes(u) && u.alive); c.classList.toggle('dead', !u.alive);
      (c.querySelector('.hpb i') as HTMLElement).style.width = Math.max(0, (u.hp / u.maxHp) * 100) + '%';
      const st = !u.alive ? '<span class="dn">DOWN</span>' : (u.stun > 0 ? '<span class="sn">STUNNED</span>' : '') + (u.inCover ? '<span class="cv">▣ IN COVER</span>' : '') + (u.target ? '<span>ENGAGING</span>' : '');
      const el = c.querySelector('.st') as HTMLElement; if (el.innerHTML !== st) el.innerHTML = st;
    });
    const left = g.hostilesLeft;
    const tot = g.enemies.length; $('o1v').textContent = `${tot - left}/${tot}`; $('o1').classList.toggle('done', left === 0);
    $('o2').classList.toggle('done', g.intelDone); $('o2v').textContent = g.intelDone ? 'DONE' : '';
    const ob = $('obar'); ob.classList.toggle('hidden', !(g.intelProgress > 0 && !g.intelDone)); (ob.firstElementChild as HTMLElement).style.width = g.intelProgress * 100 + '%';
    $('flashN').textContent = String(g.flashes);
    $('bBreach').className = g.canBreach() ? 'rdy' : 'dis';
    $('bFlash').className = g.throwMode ? 'act' : g.flashes <= 0 ? 'dis' : '';
    const ex = $('bExec'); ex.classList.toggle('run', !g.paused); ex.classList.toggle('pulse', g.paused);
    $('execT').textContent = g.paused ? 'EXECUTE' : 'PLAN';
    const m = $('mode'); m.textContent = g.paused ? 'PLANNING // PAUSED' : 'LIVE'; m.classList.toggle('live', !g.paused);
    $('bPause').innerHTML = g.paused ? SV.play : SV.pause;
  }
}
