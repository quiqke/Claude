// Процедурный звук на Web Audio API: мушкеты, пушки, сабли, топоры, барабан.

export class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode;
  comp!: DynamicsCompressorNode;
  reverb!: ConvolverNode;
  revGain!: GainNode;
  noiseBuf!: AudioBuffer;
  listenX = 0; listenZ = 0; zoom = 100;
  muted = false;
  private shots: { x: number; z: number }[] = [];
  private last: Record<string, number> = {};
  private ambient: AudioBufferSourceNode | null = null;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 6; this.comp.attack.value = 0.003; this.comp.release.value = 0.25;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.comp).connect(ctx.destination);
    // шум
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // реверберация (поле, далёкое эхо)
    const rl = ctx.sampleRate * 2.6;
    const ir = ctx.createBuffer(2, rl, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < rl; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 3.2) * (i < 800 ? i / 800 : 1);
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.revGain = ctx.createGain();
    this.revGain.gain.value = 0.32;
    this.reverb.connect(this.revGain).connect(this.master);
    this.startAmbient();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.8;
  }

  private startAmbient() {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.value = 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.08;
    const lg = ctx.createGain();
    lg.gain.value = 0.02;
    lfo.connect(lg).connect(g.gain);
    lfo.start();
    src.connect(f).connect(g).connect(this.master);
    src.start();
    this.ambient = src;
  }

  /** Громкость и панорама в зависимости от положения источника относительно камеры. */
  private spatial(x: number, z: number): [number, number] {
    const d = Math.hypot(x - this.listenX, z - this.listenZ);
    const ref = 30 + this.zoom * 0.6;
    const vol = Math.max(0, 1 / (1 + (d / ref) * (d / ref) * 1.5)) * (1.25 - Math.min(0.55, this.zoom / 320));
    const pan = Math.max(-0.85, Math.min(0.85, (x - this.listenX) / (ref * 1.3)));
    return [vol, pan];
  }

  private out(vol: number, pan: number, wet = 0.4): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.value = vol;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(this.master);
    const s = ctx.createGain();
    s.gain.value = wet;
    p.connect(s).connect(this.reverb);
    return g;
  }

  private noise(t: number, dur: number, dest: AudioNode, type: BiquadFilterType, freq: number, q: number, vol: number, attack = 0.002, f2?: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private tone(t: number, dur: number, dest: AudioNode, type: OscillatorType, f0: number, f1: number, vol: number, attack = 0.003) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private ok(key: string, gap: number): boolean {
    if (!this.ctx || this.muted) return false;
    const now = this.ctx.currentTime;
    if ((this.last[key] ?? -9) + gap > now) return false;
    this.last[key] = now;
    return true;
  }

  /** Выстрел мушкета — копится за кадр, потом звучит как залп. */
  musket(x: number, z: number) { if (this.ctx) this.shots.push({ x, z }); }

  flush() {
    if (!this.ctx || !this.shots.length) return;
    const shots = this.shots;
    this.shots = [];
    if (this.muted) return;
    let sx = 0, sz = 0;
    for (const s of shots) { sx += s.x; sz += s.z; }
    sx /= shots.length; sz /= shots.length;
    const [vol, pan] = this.spatial(sx, sz);
    if (vol < 0.01) return;
    const n = Math.min(shots.length, 9);
    const t0 = this.ctx.currentTime;
    const dest = this.out(Math.min(1.3, vol * (0.55 + Math.sqrt(shots.length) * 0.22)), pan, 0.55);
    for (let i = 0; i < n; i++) {
      const t = t0 + Math.random() * (shots.length > 3 ? 0.14 : 0.03);
      // треск: резкий шумовой удар + хлопок
      this.noise(t, 0.09, dest, 'highpass', 1400 + Math.random() * 900, 0.7, 0.9);
      this.noise(t, 0.35 + Math.random() * 0.2, dest, 'bandpass', 600 + Math.random() * 300, 0.9, 0.7, 0.002, 180);
      this.tone(t, 0.12, dest, 'triangle', 160, 50, 0.6);
    }
  }

  cannon(x: number, z: number) {
    if (!this.ok('cannon', 0.06)) return;
    const [vol, pan] = this.spatial(x, z);
    const t = this.ctx!.currentTime;
    const dest = this.out(Math.min(1.6, vol * 1.5), pan, 0.9);
    this.tone(t, 1.0, dest, 'sine', 95, 28, 1.0, 0.004);
    this.tone(t, 0.35, dest, 'triangle', 70, 30, 0.6);
    this.noise(t, 1.6, dest, 'lowpass', 1800, 0.5, 1.0, 0.003, 120);
    this.noise(t, 0.12, dest, 'highpass', 2500, 0.5, 0.6);
  }

  impact(x: number, z: number) {
    if (!this.ok('impact', 0.05)) return;
    const [vol, pan] = this.spatial(x, z);
    const t = this.ctx!.currentTime;
    const dest = this.out(vol * 1.1, pan, 0.6);
    this.tone(t, 0.5, dest, 'sine', 70, 30, 0.9);
    this.noise(t, 0.7, dest, 'lowpass', 900, 0.6, 0.9, 0.004, 150);
  }

  clang(x: number, z: number) {
    if (!this.ok('clang', 0.07)) return;
    const [vol, pan] = this.spatial(x, z);
    if (vol < 0.02) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(vol * 0.5, pan, 0.3);
    const base = 1800 + Math.random() * 1600;
    for (const r of [1, 2.76, 5.4]) this.tone(t, 0.25 / r + 0.08, dest, 'sine', base * r, base * r * 0.99, 0.35 / r, 0.001);
    this.noise(t, 0.04, dest, 'highpass', 4000, 0.7, 0.5);
  }

  chop(x: number, z: number) {
    if (!this.ok('chop', 0.12)) return;
    const [vol, pan] = this.spatial(x, z);
    if (vol < 0.03) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(vol * 0.5, pan, 0.35);
    this.tone(t, 0.09, dest, 'triangle', 420 + Math.random() * 120, 180, 0.8, 0.001);
    this.noise(t, 0.06, dest, 'bandpass', 1500, 2, 0.6);
  }

  pick(x: number, z: number) {
    if (!this.ok('pick', 0.15)) return;
    const [vol, pan] = this.spatial(x, z);
    if (vol < 0.03) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(vol * 0.35, pan, 0.3);
    this.tone(t, 0.12, dest, 'square', 1200 + Math.random() * 300, 900, 0.25, 0.001);
    this.noise(t, 0.05, dest, 'highpass', 3000, 1, 0.5);
  }

  /** Дробь военного барабана при приказе атаковать. */
  drum() {
    if (!this.ok('drum', 1.2)) return;
    const t0 = this.ctx!.currentTime;
    const dest = this.out(0.55, 0, 0.35);
    const pattern = [0, 0.09, 0.18, 0.27, 0.36, 0.42, 0.48, 0.54, 0.6, 0.66, 0.84];
    pattern.forEach((dt, i) => {
      const t = t0 + dt;
      const acc = i === 0 || i === pattern.length - 1 ? 1 : 0.55;
      this.noise(t, 0.12, dest, 'bandpass', 1900, 0.8, 0.7 * acc);
      this.tone(t, 0.1, dest, 'triangle', 210, 120, 0.5 * acc);
    });
    this.tone(t0 + 0.84, 0.35, dest, 'sine', 90, 50, 0.7);
  }

  /** Сигнал тревоги — враг наступает. */
  horn() {
    if (!this.ok('horn', 3)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.35, 0, 0.8);
    for (const [dt, f, d] of [[0, 220, 0.5], [0.55, 220, 0.25], [0.85, 330, 1.1]] as const) {
      this.tone(t + dt, d, dest, 'sawtooth', f, f * 0.995, 0.25, 0.05);
      this.tone(t + dt, d, dest, 'sawtooth', f * 1.005, f, 0.15, 0.05);
    }
  }

  click() {
    if (!this.ok('click', 0.03)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.25, 0, 0.05);
    this.tone(t, 0.05, dest, 'triangle', 900, 600, 0.5, 0.001);
  }

  ack() {
    if (!this.ok('ack', 0.25)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.18, 0, 0.1);
    this.tone(t, 0.07, dest, 'triangle', 520, 500, 0.5, 0.002);
    this.tone(t + 0.07, 0.09, dest, 'triangle', 700, 690, 0.4, 0.002);
  }

  bell() {
    if (!this.ok('bell', 0.4)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.3, 0, 0.6);
    for (const [f, v] of [[660, 0.5], [660 * 2.4, 0.2], [660 * 3.9, 0.1]]) this.tone(t, 1.4, dest, 'sine', f, f, v, 0.002);
  }

  capture() {
    if (!this.ok('capture', 0.3)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.3, 0, 0.4);
    [523, 659, 784].forEach((f, i) => this.tone(t + i * 0.08, 0.3, dest, 'square', f, f, 0.15, 0.005));
  }

  error() {
    if (!this.ok('error', 0.3)) return;
    const t = this.ctx!.currentTime;
    const dest = this.out(0.25, 0, 0.1);
    this.tone(t, 0.18, dest, 'square', 180, 140, 0.25);
  }

  collapse(x: number, z: number) {
    if (!this.ok('collapse', 0.3)) return;
    const [vol, pan] = this.spatial(x, z);
    const t = this.ctx!.currentTime;
    const dest = this.out(Math.max(0.2, vol), pan, 0.8);
    this.noise(t, 2.2, dest, 'lowpass', 700, 0.5, 1.0, 0.02, 90);
    for (let i = 0; i < 8; i++) this.tone(t + Math.random() * 1.2, 0.15, dest, 'triangle', 200 + Math.random() * 200, 80, 0.4);
  }
}

export const sfx = new Sfx();
