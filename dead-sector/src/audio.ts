// Procedural Web Audio: guns, monsters, explosions, pickups and a dark industrial music loop.
class Sfx {
  ctx: AudioContext | null = null; master!: GainNode; fx!: GainNode; mus!: GainNode; rev!: ConvolverNode; noise!: AudioBuffer;
  muted = false; lx = 0; lz = 0; intensity = 0; private last: Record<string, number> = {}; private step = 0; private nextT = 0;
  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!AC) return;
    const c = new AC(); this.ctx = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.18;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.connect(this.master); this.mus = c.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.master);
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const rl = c.sampleRate * 1.6, ir = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < rl; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.3; this.rev.connect(rg).connect(this.master);
    this.nextT = c.currentTime + 0.1; setInterval(() => this.schedule(), 90);
  }
  setMuted(m: boolean) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; try { localStorage.setItem('ds_mute', m ? '1' : '0'); } catch { /* */ } }
  private ok(k: string, gap: number) { if (!this.ctx || this.muted) return false; const t = this.ctx.currentTime; if ((this.last[k] ?? -9) + gap > t) return false; this.last[k] = t; return true; }
  private vol(x: number, z: number) { const d = Math.hypot(x - this.lx, z - this.lz); return 1 / (1 + (d / 18) * (d / 18)); }
  private out(v: number, wet = 0.25, dest?: AudioNode): GainNode { const c = this.ctx!, g = c.createGain(); g.gain.value = v; g.connect(dest ?? this.fx); const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.rev); return g; }
  private nz(t: number, dur: number, d: AudioNode, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 1) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(d); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private tn(t: number, dur: number, d: AudioNode, type: OscillatorType, f0: number, f1: number, vol: number, att = 0.002) {
    const c = this.ctx!, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(d); o.start(t); o.stop(t + dur + 0.02);
  }
  pistol() { if (!this.ok('pis', 0.03)) return; const t = this.ctx!.currentTime, d = this.out(0.55, 0.3); this.nz(t, 0.08, d, 'highpass', 2600, 1400, 0.9); this.nz(t, 0.16, d, 'lowpass', 2400, 300, 0.7); this.tn(t, 0.09, d, 'triangle', 240, 70, 0.6); }
  rifle() { if (!this.ok('rif', 0.03)) return; const t = this.ctx!.currentTime, d = this.out(0.5, 0.3); this.nz(t, 0.05, d, 'highpass', 3000, 1800, 0.9); this.nz(t, 0.14, d, 'bandpass', 1300, 400, 0.9, 0.8); this.tn(t, 0.08, d, 'square', 160, 60, 0.35); }
  shotgun() {
    if (!this.ok('sg', 0.1)) return; const t = this.ctx!.currentTime, d = this.out(0.9, 0.5);
    this.tn(t, 0.35, d, 'sine', 120, 35, 1.0); this.nz(t, 0.45, d, 'lowpass', 3500, 150, 1.0); this.nz(t, 0.05, d, 'highpass', 3000, 2000, 0.9);
    this.nz(t + 0.32, 0.05, d, 'bandpass', 1800, 1500, 0.5, 4); this.nz(t + 0.44, 0.06, d, 'bandpass', 1200, 1000, 0.6, 4); // pump
  }
  shell() { if (!this.ok('shell', 0.06)) return; const t = this.ctx!.currentTime + 0.12 + Math.random() * 0.1, d = this.out(0.1, 0.1); this.tn(t, 0.08, d, 'sine', 4200 + Math.random() * 1500, 3900, 0.4); this.tn(t + 0.06, 0.05, d, 'sine', 5200, 5000, 0.25); }
  growl(x: number, z: number, big = false) {
    if (!this.ok('growl', 0.35)) return; const c = this.ctx!, t = c.currentTime, d = this.out(this.vol(x, z) * (big ? 0.7 : 0.45), 0.4);
    const o = c.createOscillator(); o.type = 'sawtooth'; const f0 = big ? 55 : 90 + Math.random() * 60; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + 0.7);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 18 + Math.random() * 10; lg.gain.value = f0 * 0.25; lfo.connect(lg).connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = big ? 300 : 650; f.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    o.connect(f).connect(g).connect(d); o.start(t); lfo.start(t); o.stop(t + 0.8); lfo.stop(t + 0.8); this.nz(t, 0.5, d, 'bandpass', big ? 400 : 900, 300, 0.25, 2);
  }
  screech(x: number, z: number) {
    if (!this.ok('scr', 0.5)) return; const t = this.ctx!.currentTime, d = this.out(this.vol(x, z) * 0.35, 0.5);
    this.tn(t, 0.5, d, 'sawtooth', 1400 + Math.random() * 400, 700, 0.35, 0.02); this.nz(t, 0.45, d, 'bandpass', 2600, 1400, 0.4, 5);
  }
  squelch(x: number, z: number) { if (!this.ok('sq', 0.05)) return; const t = this.ctx!.currentTime, d = this.out(this.vol(x, z) * 0.55, 0.15); this.nz(t, 0.18, d, 'lowpass', 900, 150, 0.9, 2); this.tn(t, 0.12, d, 'sine', 160, 50, 0.5); }
  hurt() { if (!this.ok('hurt', 0.25)) return; const t = this.ctx!.currentTime, d = this.out(0.45, 0.1); this.tn(t, 0.2, d, 'square', 220, 110, 0.25); this.nz(t, 0.12, d, 'bandpass', 900, 500, 0.5, 2); }
  explosion(x: number, z: number) { if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(Math.max(0.55, this.vol(x, z)) * 1.1, 0.8); this.tn(t, 1.2, d, 'sine', 90, 22, 1.2); this.nz(t, 1.4, d, 'lowpass', 3000, 80, 1.2); this.nz(t + 0.05, 0.5, d, 'bandpass', 700, 200, 0.7, 0.7); }
  crumble(x: number, z: number) { if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(Math.max(0.4, this.vol(x, z)), 0.6); this.nz(t, 1.0, d, 'lowpass', 1400, 120, 1); for (let i = 0; i < 6; i++) this.nz(t + Math.random() * 0.6, 0.08, d, 'bandpass', 600 + Math.random() * 1500, 400, 0.4, 3); }
  pickup(kind: string) {
    if (!this.ok('pk' + kind, 0.06)) return; const t = this.ctx!.currentTime, d = this.out(0.3, 0.2);
    if (kind === 'cash') { this.tn(t, 0.12, d, 'sine', 1568, 1568, 0.4); this.tn(t + 0.06, 0.22, d, 'sine', 2093, 2093, 0.35); }
    else { [523, 659, 784, 1047].forEach((f, i) => this.tn(t + i * 0.05, 0.2, d, 'triangle', f, f, 0.3)); }
  }
  door() { if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(0.5, 0.5); this.nz(t, 1.2, d, 'bandpass', 600, 2200, 0.6, 1.5); for (let i = 0; i < 3; i++) this.tn(t + i * 0.35, 0.28, d, 'square', 880, 660, 0.15); }
  empty() { if (!this.ok('empty', 0.2)) return; const t = this.ctx!.currentTime, d = this.out(0.25, 0); this.tn(t, 0.04, d, 'square', 1800, 1200, 0.3); }
  ui() { if (!this.ok('ui', 0.04)) return; const t = this.ctx!.currentTime, d = this.out(0.15, 0); this.tn(t, 0.05, d, 'triangle', 1000, 700, 0.5); }
  stinger(win: boolean) { if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(0.35, 0.6); (win ? [392, 494, 587, 784] : [330, 262, 196, 131]).forEach((f, i) => this.tn(t + i * 0.18, 0.9, d, win ? 'triangle' : 'sawtooth', f, f, 0.3)); }
  /** Music scheduler: 16-step industrial loop at ~104 BPM, denser when the horde is big. */
  private schedule() {
    const c = this.ctx; if (!c || this.muted) { if (c) this.nextT = c.currentTime + 0.1; return; }
    const spb = 60 / 104 / 4, I = this.intensity;
    while (this.nextT < c.currentTime + 0.25) {
      const t = this.nextT, s = this.step % 16, bar = Math.floor(this.step / 16) % 4, d = this.mus;
      if (s % 4 === 0) this.tn(t, 0.28, d, 'sine', 110, 38, 0.9);
      if (I > 0.3 && (s === 6 || s === 14)) this.nz(t, 0.14, d, 'bandpass', 1900, 900, 0.5, 0.8);
      if (s % 2 === 1) this.nz(t, 0.04, d, 'highpass', 7000, 6000, 0.12 + I * 0.12);
      const roots = [41.2, 41.2, 49, 36.7][bar], pat = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1];
      if (pat[s]) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = roots * (s % 8 === 7 ? 1.5 : 1); f.type = 'lowpass'; f.frequency.setValueAtTime(220 + I * 900, t); f.frequency.exponentialRampToValueAtTime(90, t + spb * 1.8); f.Q.value = 6; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + spb * 1.9); o.connect(f).connect(g).connect(d); o.start(t); o.stop(t + spb * 2); }
      if (s === 0 && bar === 0) { this.tn(t, spb * 60, d, 'triangle', 82.4, 82.4, 0.06, 1); this.tn(t, spb * 60, d, 'sawtooth', 123.5, 123, 0.03, 1); }
      if (I > 0.6 && s === 10) this.tn(t, 0.2, d, 'square', 659, 640, 0.05);
      this.nextT += spb; this.step++;
    }
  }
}
export const sfx = new Sfx();
try { sfx.muted = localStorage.getItem('ds_mute') === '1'; } catch { /* */ }
