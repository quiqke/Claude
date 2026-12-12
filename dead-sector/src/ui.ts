import type { Game } from './game';
import { N, C, Cell } from './level';
import type { Weapon } from './player';
import { sfx } from './audio';

const $ = (id: string) => document.getElementById(id)!;
const SND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="#e6eaee"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" stroke="#e6eaee" stroke-width="1.8" fill="none"/></svg>';
const MUTE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="#e6eaee"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ff5a4a" stroke-width="2" fill="none"/></svg>';

export class UI {
  private mini: CanvasRenderingContext2D; private base: HTMLCanvasElement; private msgT: number | null = null; private t = 0;
  constructor(private g: Game, onPause: () => void) {
    this.mini = ($('mini') as HTMLCanvasElement).getContext('2d')!;
    // static map image
    this.base = document.createElement('canvas'); this.base.width = this.base.height = N; const x = this.base.getContext('2d')!; const img = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const c = g.level.cell[i], o = i * 4; const v = c === Cell.Wall || c === Cell.Crack ? [20, 24, 28, 255] : c === Cell.Prop ? [70, 76, 82, 255] : [110, 122, 132, 255]; img.data.set(v, o); }
    x.putImageData(img, 0, 0);
    document.querySelectorAll<HTMLButtonElement>('#weapons button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.init(); g.switchWeapon(b.dataset.w as Weapon); }));
    $('bMute').addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.init(); sfx.setMuted(!sfx.muted); this.icons(); });
    $('bPause').addEventListener('pointerdown', (e) => { e.preventDefault(); onPause(); });
    g.onMsg = (t, k) => this.msg(t, k ?? 'info');
    g.onDamage = (a) => { const d = $('dmg'); d.style.transition = 'none'; d.style.opacity = String(0.35 + a * 0.6); void d.offsetWidth; d.style.transition = 'opacity .6s'; d.style.opacity = '0'; };
    this.icons();
  }
  icons() { $('bMute').innerHTML = sfx.muted ? MUTE : SND; }
  msg(t: string, kind: string) {
    const m = $('msg'); m.textContent = t; m.className = 'on ' + kind; if (this.msgT) clearTimeout(this.msgT);
    this.msgT = window.setTimeout(() => (m.className = kind), kind === 'big' ? 3400 : 1800);
  }
  showEnd(win: boolean, canRevive: boolean) {
    const g = this.g, s = g.stats; $('end').classList.remove('hidden');
    $('endTag').textContent = win ? 'EXTRACTION SUCCESSFUL' : 'SIGNAL LOST'; const h = $('endH'); h.textContent = win ? 'MISSION COMPLETE' : 'YOU DIED'; h.className = win ? 'win' : 'lose';
    const tm = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`;
    $('endStats').innerHTML = `<div>Time<b>${tm}</b></div><div>Kills<b>${s.kills}</b></div><div>Credits<b>$${s.cash}</b></div><div>Accuracy<b>${s.shots ? Math.round((s.hits / s.shots) * 100) : 0}%</b></div><div>Sector<b>${Math.min(g.sector + 1, 5)}/5</b></div><div>Secrets<b>${s.secrets}/3</b></div>`;
    $('bRevive').classList.toggle('hidden', !canRevive); $('bRestart').textContent = win ? 'PLAY AGAIN' : 'RESTART';
  }
  update(dt: number) {
    const g = this.g, P = g.p; this.t += dt; if (this.t < 0.06) return; this.t = 0;
    ($('hpI')).style.width = P.hp + '%'; $('hpT').textContent = String(Math.ceil(P.hp)); ($('arI')).style.width = P.armor + '%'; $('arT').textContent = String(Math.ceil(P.armor));
    $('cash').textContent = '$' + g.stats.cash;
    const s = g.curSector, done = g.sector >= g.level.sectors.length - 1 && g.padOpen;
    $('secName').textContent = `SECTOR ${Math.min(g.sector + 1, 5)}/5 — ${s.name}`;
    const k = g.secActive ? g.secKills : 0;
    $('secTxt').textContent = done ? (g.padT > 0 ? `EXTRACTING... ${Math.ceil(3 - g.padT)}` : 'REACH THE EXTRACTION ELEVATOR') : g.secActive ? `CLEAR HOSTILES ${Math.min(k, s.quota)}/${s.quota}` : 'ADVANCE TO THE NEXT SECTOR';
    ($('secI')).style.width = (done ? 100 : (Math.min(k, s.quota) / s.quota) * 100) + '%';
    $('kills').textContent = `KILLS ${g.stats.kills}`;
    document.querySelectorAll<HTMLButtonElement>('#weapons button').forEach((b) => { const w = b.dataset.w as Weapon; b.classList.toggle('on', g.weapon === w); b.classList.toggle('lock', !g.has[w]); });
    $('amR').textContent = g.has.rifle ? String(g.ammo.rifle) : '—'; $('amS').textContent = g.has.shotgun ? String(g.ammo.shotgun) : '—';
    // minimap
    const m = this.mini, W = (m.canvas as HTMLCanvasElement).width, sc = W / (N * C);
    m.imageSmoothingEnabled = false; m.clearRect(0, 0, W, W); m.globalAlpha = 0.85; m.drawImage(this.base, 0, 0, W, W); m.globalAlpha = 1;
    for (const d of g.level.doors) { m.fillStyle = d.open ? '#3dff7a' : '#ff3b2f'; m.fillRect(d.cx * sc - 3, d.cz * sc - 3, 6, 6); }
    m.fillStyle = '#ff4a3a'; for (const z of g.horde.list) if (z.alive && z.awake) m.fillRect(z.x * sc - 1, z.z * sc - 1, 2, 2);
    if (g.padOpen) { m.strokeStyle = '#3dff7a'; m.lineWidth = 2; m.beginPath(); m.arc(g.level.pad.x * sc, g.level.pad.z * sc, 5 + Math.sin(performance.now() / 150) * 2, 0, 6.3); m.stroke(); }
    m.fillStyle = '#3ad8ff'; m.beginPath(); m.arc(P.x * sc, P.z * sc, 3.5, 0, 6.3); m.fill();
  }
}
