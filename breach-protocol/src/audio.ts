// Procedural Web Audio: suppressed rifles, door breach, flashbang, explosions, radio clicks, tension drone.
class Sfx {
  ctx: AudioContext | null = null; master!: GainNode; noise!: AudioBuffer; muted = false; fx!: GainNode;
  lx = 0; lz = 0; private last: Record<string, number> = {};
  init() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC(); this.ctx = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.75; this.master.connect(comp).connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = 1; this.fx.connect(this.master);
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // reverb tail
    const rl = c.sampleRate * 1.8, ir = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < rl; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.5); }
    const conv = c.createConvolver(); conv.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.35; conv.connect(rg).connect(this.master); this.rev = conv;
    this.drone();
  }
  rev!: ConvolverNode;
  setMuted(m: boolean) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.75; try { localStorage.setItem('bp_mute', m ? '1' : '0'); } catch { /* ignore */ } }
  private drone() {
    const c = this.ctx!, g = c.createGain(); g.gain.value = 0.0; g.gain.linearRampToValueAtTime(0.16, c.currentTime + 4);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 3;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg).connect(lp.frequency); lfo.start();
    for (const [f, t, v] of [[41.2, 'sawtooth', 0.5], [41.9, 'sawtooth', 0.5], [61.7, 'triangle', 0.35], [123.5, 'sine', 0.12]] as const) {
      const o = c.createOscillator(); o.type = t; o.frequency.value = f; const og = c.createGain(); og.gain.value = v; o.connect(og).connect(lp); o.start();
    }
    lp.connect(g).connect(this.master);
    const pulse = () => { if (!this.ctx) return; const t = c.currentTime; const o = c.createOscillator(), pg = c.createGain(); o.frequency.value = 55; pg.gain.setValueAtTime(0.0001, t); pg.gain.exponentialRampToValueAtTime(0.18, t + 0.02); pg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(pg).connect(this.master); o.start(t); o.stop(t + 1.2); setTimeout(pulse, 3800 + Math.random() * 1200); };
    setTimeout(pulse, 2500);
  }
  private vol(x: number, z: number, ref = 22) { const d = Math.hypot(x - this.lx, z - this.lz); return Math.max(0.06, 1 / (1 + (d / ref) * (d / ref))); }
  private pan(x: number) { return Math.max(-0.8, Math.min(0.8, (x - this.lx) / 24)); }
  private ok(k: string, gap: number) { if (!this.ctx || this.muted) return false; const n = this.ctx.currentTime; if ((this.last[k] ?? -9) + gap > n) return false; this.last[k] = n; return true; }
  private out(v: number, p: number, wet = 0.3): GainNode {
    const c = this.ctx!, g = c.createGain(); g.gain.value = v; const sp = c.createStereoPanner(); sp.pan.value = p; g.connect(sp); sp.connect(this.fx);
    const w = c.createGain(); w.gain.value = wet; sp.connect(w).connect(this.rev); return g;
  }
  private nz(t: number, dur: number, d: AudioNode, type: BiquadFilterType, f0: number, f1: number, vol: number, q = 1) {
    const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f).connect(g).connect(d); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private tn(t: number, dur: number, d: AudioNode, type: OscillatorType, f0: number, f1: number, vol: number) {
    const c = this.ctx!, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(d); o.start(t); o.stop(t + dur + 0.02);
  }
  /** Suppressed rifle shot: soft 'pfft' + mechanical clack. */
  suppressed(x: number, z: number) {
    if (!this.ok('sup', 0.035)) return; const t = this.ctx!.currentTime, d = this.out(this.vol(x, z, 26) * 0.7, this.pan(x), 0.25);
    this.nz(t, 0.09, d, 'bandpass', 1500, 500, 0.9, 0.8); this.tn(t, 0.07, d, 'triangle', 200, 70, 0.55); this.nz(t + 0.02, 0.03, d, 'highpass', 4500, 3000, 0.25);
  }
  rifle(x: number, z: number) {
    if (!this.ok('rif', 0.04)) return; const t = this.ctx!.currentTime, d = this.out(this.vol(x, z, 30) * 0.95, this.pan(x), 0.55);
    this.nz(t, 0.05, d, 'highpass', 2500, 1500, 1.0); this.nz(t, 0.28, d, 'lowpass', 2200, 220, 0.9); this.tn(t, 0.12, d, 'sine', 130, 40, 0.7);
  }
  breach(x: number, z: number) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(Math.max(0.5, this.vol(x, z, 28)), this.pan(x), 0.5);
    this.tn(t, 0.55, d, 'sine', 95, 28, 1.0); this.nz(t, 0.35, d, 'lowpass', 1800, 200, 0.9); this.nz(t, 0.08, d, 'bandpass', 3000, 900, 0.8, 2);
    for (let i = 0; i < 5; i++) this.nz(t + 0.08 + Math.random() * 0.25, 0.06, d, 'bandpass', 1200 + Math.random() * 2000, 800, 0.35, 3);
  }
  flashbang(x: number, z: number, near: boolean) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(Math.max(0.5, this.vol(x, z, 30)), this.pan(x), 0.7);
    this.nz(t, 0.5, d, 'lowpass', 5000, 300, 1.1); this.tn(t, 0.45, d, 'sine', 110, 30, 1.0); this.nz(t, 0.06, d, 'highpass', 3000, 2000, 1);
    if (near) { const g = this.out(0.18, 0, 0.1); this.tn(t + 0.05, 2.6, g, 'sine', 4200, 4150, 0.8); this.tn(t + 0.05, 2.2, g, 'sine', 3100, 3000, 0.3); }
  }
  explosion(x: number, z: number) {
    if (!this.ctx || this.muted) return; const t = this.ctx.currentTime, d = this.out(Math.max(0.6, this.vol(x, z, 34)), this.pan(x), 0.8);
    this.tn(t, 1.1, d, 'sine', 80, 22, 1.2); this.nz(t, 1.2, d, 'lowpass', 2600, 90, 1.2); this.nz(t + 0.04, 0.4, d, 'bandpass', 700, 200, 0.7, 0.7);
  }
  throwSfx() { if (!this.ok('thr', 0.2)) return; const t = this.ctx!.currentTime, d = this.out(0.25, 0, 0.1); this.nz(t, 0.18, d, 'bandpass', 900, 2500, 0.4, 2); }
  radio(on = true) {
    if (!this.ok('radio', 0.15)) return; const t = this.ctx!.currentTime, d = this.out(0.22, 0, 0.05);
    this.nz(t, 0.05, d, 'bandpass', 2400, 2200, 0.8, 4); this.tn(t + 0.01, 0.045, d, 'square', on ? 1500 : 1000, on ? 1500 : 1000, 0.1);
    this.nz(t + 0.13, 0.04, d, 'bandpass', 2000, 1800, 0.45, 3);
  }
  ui() { if (!this.ok('ui', 0.04)) return; const t = this.ctx!.currentTime, d = this.out(0.16, 0, 0.05); this.tn(t, 0.05, d, 'triangle', 1100, 700, 0.5); }
  hit(x: number, z: number) { if (!this.ok('hit', 0.06)) return; const t = this.ctx!.currentTime, d = this.out(this.vol(x, z) * 0.4, this.pan(x), 0.1); this.nz(t, 0.05, d, 'bandpass', 700, 300, 0.7); }
  alarm() { if (!this.ok('alarm', 3)) return; const t = this.ctx!.currentTime, d = this.out(0.25, 0, 0.4); for (let i = 0; i < 3; i++) this.tn(t + i * 0.22, 0.18, d, 'square', 620, 520, 0.18); }
  win() { if (!this.ok('win', 3)) return; const t = this.ctx!.currentTime, d = this.out(0.3, 0, 0.5); [392, 494, 587, 784].forEach((f, i) => this.tn(t + i * 0.14, 0.7, d, 'triangle', f, f, 0.35)); }
  lose() { if (!this.ok('lose', 3)) return; const t = this.ctx!.currentTime, d = this.out(0.3, 0, 0.5); [330, 262, 196, 147].forEach((f, i) => this.tn(t + i * 0.2, 0.9, d, 'sawtooth', f, f * 0.98, 0.18)); }
}
export const sfx = new Sfx();
try { sfx.muted = localStorage.getItem('bp_mute') === '1'; } catch { /* ignore */ }
