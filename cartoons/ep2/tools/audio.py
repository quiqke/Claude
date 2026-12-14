#!/usr/bin/env python3
"""audio.py — звук для мультика без сэмплов: синтез подложек, эффектов и мрачного эмбиента
по меткам сцены (window.__sfx), сведение с озвучкой (ducking) и нормализация громкости.

    node render.mjs index.html --cues cues.json            # 1) выгрузить метки
    python3 tools/audio.py cues.json voice/narration.wav mix.wav [--seed 7] [--no-loudnorm]

Нужны только numpy и ffmpeg (чтение/запись любых форматов идёт через ffmpeg).

Формат меток (массив sfx):
  {type:'bed', name, t0, t1, gain}    — подложка на отрезке (плавные края 0.6 с)
  {t, type, gain, ...}                — событие в момент t
Подложки: night hum room birds morning leak heart tense pad wind rain
События:  rewind ping step_out step_in door bell door_slow car_go car_arrive paper stick pop
          fridge_open fridge_close thud beep register whoosh flicker knock stinger hit riser
          rattle phone_ping squelch drip swing crash zap swipe silence(dur)
Неизвестный тип пропускается с предупреждением — добавляйте рецепты в EVENTS / BEDS.
"""
import json, subprocess, sys, argparse
import numpy as np

SR = 48000
rng = np.random.default_rng(7)


# ───────────────────────── ввод/вывод через ffmpeg ─────────────────────────
def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def save(path, st, loudnorm=True):
    af = ['-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000'] if loudnorm else []
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', *af,
                          '-c:a', 'pcm_s16le', path], stdin=subprocess.PIPE)
    p.stdin.write(st.astype(np.float32).T.copy().tobytes()); p.stdin.close(); p.wait()


# ───────────────────────── примитивы ─────────────────────────
def T(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR))


def onepole(x, fc, hp=False):
    """Однополюсный ФНЧ/ФВЧ (быстро, векторно через lfilter-эквивалент на cumsum нельзя — делаем рекурсию блоками)."""
    a = np.exp(-2 * np.pi * fc / SR)
    y = _iir1(x, a)
    return x - y if hp else y


def _iir1(x, a):
    # y[n] = (1-a) x[n] + a y[n-1]; решение через свёртку с экспонентой по блокам (длина ядра ~ 8 постоянных времени)
    n = int(min(len(x), max(16, 8 / max(1e-9, (1 - a)))))
    k = (1 - a) * a ** np.arange(n)
    return fftconv(x, k)[:len(x)]


def fftconv(a, b):
    n = len(a) + len(b) - 1
    N = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(a, N) * np.fft.rfft(b, N), N)[:n]


def bandpass(x, lo, hi): return onepole(onepole(x, hi), lo, hp=True)
def env_exp(d, tau, att=0.002):
    t = T(d); e = np.exp(-t / tau)
    a = int(att * SR)
    if a > 1: e[:a] *= np.linspace(0, 1, a)
    return e
def sine(f, d, ph=0.0):
    t = T(d)
    if callable(f): return np.sin(2 * np.pi * np.cumsum(f(t)) / SR + ph)
    return np.sin(2 * np.pi * f * t + ph)
def saw(f, d):
    t = T(d); ph = (np.cumsum(f(t)) / SR) if callable(f) else f * t
    return 2 * (ph % 1) - 1
def fade(x, a=0.01, b=0.05):
    x = x.copy(); na, nb = int(a * SR), int(b * SR)
    if na: x[:na] *= np.linspace(0, 1, na)
    if nb: x[-nb:] *= np.linspace(1, 0, nb)
    return x
def norm(x, peak=1.0):
    m = np.max(np.abs(x)) or 1
    return x / m * peak

_IR = {}
def reverb(x, size=0.9, wet=0.3):
    if size not in _IR:
        d = size
        ir = noise(d) * np.exp(-T(d) / (d / 5))
        ir = onepole(ir, 5000)
        _IR[size] = ir / np.sqrt(np.sum(ir ** 2))
    y = fftconv(np.concatenate([x, np.zeros(int(size * SR))]), _IR[size])[:len(x) + int(size * SR)]
    dry = np.concatenate([x, np.zeros(int(size * SR))])
    return dry * (1 - wet) + y * wet * 0.6


# ───────────────────────── события ─────────────────────────
def ev_step(g=1, wet=False):
    d = 0.16
    x = onepole(noise(d), 900) * env_exp(d, 0.025) * 0.8 + sine(lambda t: 90 - 200 * t, d) * env_exp(d, 0.03)
    if wet: x += bandpass(noise(d), 500, 2500) * env_exp(d, 0.06) * 0.6
    return reverb(x, 0.5, 0.25)

def ev_bell(g=1):
    d = 1.6
    x = sum(a * sine(f, d) * env_exp(d, tau) for f, a, tau in [(2093, 1, .5), (2637, .6, .35), (3520, .4, .25), (4186, .25, .15)])
    x2 = np.concatenate([np.zeros(int(.13 * SR)), x[:-int(.13 * SR)] * 0.7])
    return reverb(x + x2, 0.9, 0.3) * 0.5

def ev_door(g=1):
    d = 0.7
    x = onepole(noise(d), 600) * np.sin(np.pi * T(d) / d) ** 2 * 0.6
    x[int(.6 * SR):int(.6 * SR) + 200] += rng.standard_normal(200) * 0.8
    return reverb(x, 0.6, 0.25)

def ev_creak(g=1):
    d = 1.8
    f = lambda t: 260 + 120 * np.sin(2 * np.pi * 1.3 * t) + 60 * np.sin(2 * np.pi * 7 * t)
    x = bandpass(saw(f, d), 400, 2200) * np.sin(np.pi * T(d) / d) * 0.5
    x *= 0.6 + 0.4 * (np.sin(2 * np.pi * 23 * T(d)) > 0)
    return reverb(x, 0.9, 0.35)

def ev_car(g=1, arrive=False):
    d = 5.0; t = T(d)
    f = lambda t: 42 + 18 * (t / d if not arrive else 1 - t / d)
    x = onepole(saw(f, d), 300) * 0.6 + onepole(noise(d), 200) * 0.5
    e = (1 - t / d) ** 2 if not arrive else (t / d) ** 1.5 * (1 - np.clip((t - d + .5) / .5, 0, 1))
    return x * e

def ev_ping(g=1, hi=1.0):
    d = 0.5
    a = sine(880 * hi, .18) * env_exp(.18, .06); b = sine(1320 * hi, .3) * env_exp(.3, .1)
    x = np.zeros(int(d * SR)); x[:len(a)] += a; x[int(.12 * SR):int(.12 * SR) + len(b)] += b
    return x * 0.5

def ev_paper(g=1):
    d = 0.5; x = np.zeros(int(d * SR))
    for _ in range(25):
        s = int(rng.uniform(0, d - .04) * SR); n = int(rng.uniform(.005, .03) * SR)
        x[s:s + n] += bandpass(rng.standard_normal(n), 1500, 8000) * rng.uniform(.2, 1)
    return x * 0.5

def ev_pop(g=1): d = .12; return sine(lambda t: 500 - 3000 * t, d) * env_exp(d, .02) * 0.6
def ev_stick(g=1): d = .15; return onepole(noise(d), 2500) * env_exp(d, .015) * 0.6
def ev_thud(g=1):
    d = .6; return reverb(sine(lambda t: 70 - 40 * t, d) * env_exp(d, .12) + onepole(noise(d), 400) * env_exp(d, .03) * .5, .6, .2)
def ev_beep(g=1): d = .13; return np.sign(sine(2400, d)) * fade(np.ones(int(d * SR)), .003, .01) * 0.18
def ev_register(g=1):
    d = .9; slide = onepole(noise(.35), 1500) * np.sin(np.pi * T(.35) / .35) * .4
    x = np.zeros(int(d * SR)); x[:len(slide)] += slide
    bell = ev_bell()[:int(.6 * SR)] * .6; x[int(.3 * SR):int(.3 * SR) + len(bell)] += bell[:len(x) - int(.3 * SR)]
    return x
def ev_whoosh(g=1, d=.7, hi=False):
    t = T(d); f = 400 + 3000 * (t / d) if not hi else 2000 + 4000 * (t / d)
    x = noise(d); y = np.zeros_like(x)
    # «плавающий» полосовой фильтр — набор кусков
    n = 24; L = len(x) // n
    for i in range(n):
        seg = x[i * L:(i + 1) * L + 400]
        y[i * L:i * L + len(seg)] += bandpass(seg, f[min(i * L, len(f) - 1)] * .6, f[min(i * L, len(f) - 1)] * 1.6)[:len(y) - i * L]
    return y * np.sin(np.pi * t / d) ** 2 * 0.7
def ev_flicker(g=1):
    d = .35; x = (saw(120, d) * .5 + noise(d) * .3) * (rng.random(int(d * SR)) > .3)
    return onepole(x, 3000) * env_exp(d, .15) * 0.35
def ev_knock(g=1):
    d = .5
    x = (sine(140, d) * .8 + sine(310, d) * .4 + sine(720, d) * .2) * env_exp(d, .045) + onepole(noise(d), 1800) * env_exp(d, .008)
    return reverb(x, 1.2, 0.45) * 1.1
def ev_hit(g=1):
    d = 2.5; x = sine(lambda t: 55 - 20 * t / d, d) * env_exp(d, .7, .005) + onepole(noise(d), 150) * env_exp(d, .3)
    return reverb(x, 1.8, .35)
def ev_stinger(g=1):
    d = 3.5; t = T(d)
    cl = sum(sine(f * (1 + .004 * np.sin(2 * np.pi * 5 * t[0])), d) for f in (466.2, 493.9, 523.3, 987.8, 1046.5)) / 5
    cl = bandpass(saw(lambda t: 233.1 + 0 * t, d), 300, 4000) * .3 + cl
    x = cl * env_exp(d, 1.2, .01) + ev_hit()[:int(d * SR)]
    return reverb(x, 2.0, .4)
def ev_riser(g=1, d=4.9):
    t = T(d)
    x = sine(lambda t: 110 * 2 ** (2.5 * t / d), d) * .4 + bandpass(noise(d), 800, 6000) * .5
    x = x * (t / d) ** 2.2
    return fade(x, .01, .02)
def ev_rattle(g=1):
    d = .7; x = np.zeros(int(d * SR))
    for i in range(9):
        s = int((i * .07 + rng.uniform(0, .02)) * SR); k = ev_knock()[:int(.08 * SR)] * .3
        x[s:s + len(k)] += bandpass(k, 600, 5000)[:len(x) - s]
    return reverb(x, .8, .3)
def ev_drip(g=1):
    d = .25; x = sine(lambda t: 900 + 2400 * np.minimum(t, .04) / .04, d) * env_exp(d, .025)
    return reverb(x, .7, .4) * .5
def ev_squelch(g=1): return ev_step(wet=True) * 1.2
def ev_crash(g=1):
    d = 2.0; t = T(d)
    x = onepole(noise(d), 6000) * env_exp(d, .35, .001) + sum(sine(f, d) * env_exp(d, .5) * .15 for f in (1873, 2711, 3967, 5233))
    th = ev_thud()[:len(x)]; x[:len(th)] += th * 1.5
    return reverb(x, 1.4, .35)
def ev_zap(g=1):
    d = .6; x = saw(lambda t: 60 + 30 * np.sin(2 * np.pi * 15 * t), d) * .6 + noise(d) * (rng.random(int(d * SR)) > .85)
    return onepole(x, 4000) * env_exp(d, .2)
def ev_rewind(g=1):
    d = 1.0; t = T(d)
    x = sine(lambda t: 1600 * (1 - .8 * t / d) + 200 * np.sin(2 * np.pi * 9 * t), d) * .3 + ev_whoosh(d=d)
    return x * np.sin(np.pi * t / d)
def ev_fridge(g=1, close=False):
    d = .5; x = onepole(noise(d), 1200) * np.sin(np.pi * T(d) / d) ** 3 * .4
    if close: x += ev_thud()[:len(x)] * .8
    return x

def ev_thunder(g=1, d=4.5):
    """Гром: треск + низкий раскат с медленным спадом."""
    t = T(d)
    crack = onepole(noise(d), 5000) * env_exp(d, .08, .002) * .6
    roll = onepole(onepole(noise(d), 180), 120) * (1 - np.exp(-t / .15)) * np.exp(-t / 1.6) * 3.0
    roll *= 1 + .5 * np.sin(2 * np.pi * 1.3 * t + 1) * np.sin(2 * np.pi * .4 * t)
    return reverb(crack + roll, 2.0, .4)
def ev_glitch(g=1, d=.45):
    """Цифровой сбой: рваные куски тона и шума."""
    n = int(d * SR); x = np.zeros(n); i = 0
    while i < n:
        L = int(rng.uniform(.015, .06) * SR); k = rng.integers(3)
        seg = (np.sign(sine(rng.uniform(200, 2400), L / SR)) * .5 if k == 0 else noise(L / SR) * .6 if k == 1 else saw(rng.uniform(40, 120), L / SR) * .6)
        seg = seg[:min(L, n - i)]; x[i:i + len(seg)] += seg * (rng.random() > .2); i += L
    return onepole(x, 7000) * fade(np.ones(n), .005, .05)
def ev_static(g=1, d=3.0):
    """Телевизионный «снег»: широкополосный шум с гулом 50 Гц."""
    return (onepole(noise(d), 9000) * .5 + saw(50, d) * .08) * fade(np.ones(int(d * SR)), .01, .3)
def ev_stamp(g=1):
    """Удар печати: глухой хлопок + бумага."""
    d = .6; x = ev_thud()[:int(d * SR)]; p_ = ev_paper()[:int(d * SR)] * .5; x[:len(p_)] += p_
    return x
def ev_cctv(g=1):
    """Щелчок переключения камеры."""
    d = .2; return (np.sign(sine(1200, d)) * .3 + onepole(noise(d), 4000) * .5) * env_exp(d, .02)

# ── отель (The Pinewood Hotel): телефон, лифт, двери, лампы
def ev_ring(g=1):
    """Звонок старого телефона: два «трели» электромеханического звонка."""
    d = 2.0; t = T(d); x = np.zeros(int(d * SR))
    for k, (a, b) in enumerate(((0, .45), (.6, 1.05))):
        n = int((b - a) * SR); tt = T(b - a)
        tr = (sine(1150, b - a) * .6 + sine(1720, b - a) * .4) * (0.55 + 0.45 * np.sign(np.sin(2 * np.pi * 22 * tt)))
        x[int(a * SR):int(a * SR) + n] += tr * fade(np.ones(n), .005, .03)
    return reverb(x, 1.0, .3) * .7
def ev_tick(g=1):
    d = .12; return (sine(3200, d) * env_exp(d, .006) + onepole(noise(d), 6000, hp=True) * env_exp(d, .004)) * .6
def ev_receiver(g=1):
    d = .5; x = ev_thud()[:int(d * SR)] * .5; c = onepole(noise(.08), 3000) * env_exp(.08, .01); x[:len(c)] += c * .6; return x
def ev_whisper(g=1):
    d = 1.6; t = T(d); x = bandpass(noise(d), 1500, 6000) * (np.abs(np.sin(2 * np.pi * 2.3 * t)) ** 2) * np.sin(np.pi * t / d)
    return reverb(x, 1.2, .5) * .5
def ev_slam(g=1):
    d = 1.6; x = onepole(noise(d), 900) * env_exp(d, .06, .001) * 1.2 + sine(lambda t: 70 - 30 * t, d) * env_exp(d, .25, .002)
    return reverb(x, 1.4, .4)
def ev_run_upstairs(g=1):
    """Тяжёлый босой шаг этажом выше: глухо, без верхов."""
    d = .35; x = sine(lambda t: 60 - 40 * t, d) * env_exp(d, .06) + onepole(noise(d), 250) * env_exp(d, .04) * .8
    return reverb(onepole(x, 400), 1.0, .35) * 1.4
def ev_ding(g=1):
    d = 3.0
    x = sum(a * sine(f, d) * env_exp(d, tau, .002) for f, a, tau in [(1318.5, 1, 1.4), (2637, .35, .6), (3956, .15, .3), (659.3, .3, 1.8)])
    return reverb(x, 1.6, .35) * .6
def ev_elev_door(g=1):
    d = 2.2; t = T(d)
    x = bandpass(noise(d), 200, 1500) * np.sin(np.pi * t / d) * .5 + saw(lambda t: 80 + 10 * t, d) * .08 * np.sin(np.pi * t / d)
    k = ev_thud()[:int(.6 * SR)]; i = int((d - .6) * SR); x[i:i + len(k)] += k[:len(x) - i] * .8
    return reverb(x, 1.3, .35)
def ev_drag(g=1):
    d = 3.5; t = T(d); x = bandpass(noise(d), 150, 1200) * (.4 + .6 * np.abs(np.sin(2 * np.pi * .7 * t))) * np.sin(np.pi * t / d)
    return reverb(x, 1.6, .5) * .9
def ev_growl(g=1):
    d = 3.0; t = T(d)
    x = onepole(saw(lambda t: 48 + 6 * np.sin(2 * np.pi * 3 * t), d) * (1 + .5 * np.sin(2 * np.pi * 23 * t)), 500) + onepole(noise(d), 300) * .4
    return reverb(x * np.sin(np.pi * t / d) ** .5, 1.8, .4) * 1.2
def ev_shatter(g=1):
    d = 2.2; x = np.zeros(int(d * SR))
    for i in range(40):
        s = int(rng.uniform(0, .9) * SR); f = rng.uniform(2500, 7000); dd = rng.uniform(.05, .2)
        c = sine(f, dd) * env_exp(dd, dd / 4) * rng.uniform(.2, .6); x[s:s + len(c)] += c[:len(x) - s]
    x += onepole(noise(d), 8000, hp=True) * env_exp(d, .25, .001) * .6
    return reverb(x, 1.4, .35)
def ev_deadbolt(g=1):
    d = .5; x = np.zeros(int(d * SR))
    for off, a in ((0, .6), (.12, 1)):
        c = (onepole(noise(.06), 5000) * .7 + sine(1800, .06) * .4) * env_exp(.06, .008); i = int(off * SR); x[i:i + len(c)] += c * a
    k = ev_thud()[:int(.3 * SR)] * .4; i = int(.12 * SR); x[i:i + len(k)] += k[:len(x) - i]
    return reverb(x, .6, .25)
def ev_knob(g=1):
    d = .6; t = T(d); x = bandpass(noise(d), 1500, 6000) * (np.sin(2 * np.pi * 9 * t) > .3) * np.sin(np.pi * t / d) * .5
    c = onepole(noise(.04), 5000) * env_exp(.04, .006); i = int(.5 * SR); x[i:i + len(c)] += c[:len(x) - i] * .8
    return reverb(x, .6, .3)
def ev_engine(g=1):
    d = 4.0; t = T(d)
    f = lambda t: 35 + 40 * np.clip((t - .6) / .8, 0, 1) - 10 * np.clip((t - 1.6) / 2, 0, 1)
    starter = saw(lambda t: 18 + 0 * t, .6) * .5
    x = onepole(saw(f, d), 400) * .7 * np.clip((t - .5) / .2, 0, 1) + onepole(noise(d), 300) * .3
    x[:len(starter)] += onepole(starter, 800)
    return x * fade(np.ones(len(x)), .01, .8)
def ev_curtain(g=1):
    d = 1.6; t = T(d); return bandpass(noise(d), 1200, 6000) * np.sin(np.pi * t / d) * .25

EVENTS = {
    'step_out': lambda g: ev_step(g), 'step_in': lambda g: ev_step(g) * .8, 'squelch': ev_squelch, 'drip': ev_drip,
    'bell': ev_bell, 'door': ev_door, 'door_slow': ev_creak, 'car_go': lambda g: ev_car(g), 'car_arrive': lambda g: ev_car(g, True),
    'ping': ev_ping, 'phone_ping': lambda g: ev_ping(g, 1.5) * 1.3, 'paper': ev_paper, 'stick': ev_stick, 'pop': ev_pop,
    'fridge_open': ev_fridge, 'fridge_close': lambda g: ev_fridge(g, True), 'thud': ev_thud, 'beep': ev_beep, 'register': ev_register,
    'whoosh': ev_whoosh, 'swing': lambda g: ev_whoosh(d=.35), 'swipe': lambda g: ev_whoosh(d=.25, hi=True) * .6,
    'flicker': ev_flicker, 'knock': ev_knock, 'hit': ev_hit, 'stinger': ev_stinger, 'riser': ev_riser, 'rattle': ev_rattle,
    'crash': ev_crash, 'zap': ev_zap, 'rewind': ev_rewind,
    'thunder': ev_thunder, 'thunder_far': lambda g: onepole(ev_thunder(g), 600) * .8, 'glitch': ev_glitch, 'static': ev_static,
    'stamp': ev_stamp, 'cctv': ev_cctv,
    'ring': ev_ring, 'tick': ev_tick, 'receiver': ev_receiver, 'whisper': ev_whisper, 'slam': ev_slam, 'run_upstairs': ev_run_upstairs,
    'creak': ev_creak, 'ding': ev_ding, 'elev_door': ev_elev_door, 'drag': ev_drag, 'growl': ev_growl, 'shatter': ev_shatter,
    'deadbolt': ev_deadbolt, 'knob': ev_knob, 'engine': ev_engine, 'curtain': ev_curtain,
}


# ───────────────────────── подложки (генерируются на длину d) ─────────────────────────
def bed_hum(d):
    t = T(d)
    x = sum(a * sine(f, d) for f, a in [(100, .5), (200, .25), (300, .12), (50, .3)])
    x *= 1 + .1 * np.sin(2 * np.pi * .13 * t)
    return x * .25 + onepole(noise(d), 300) * .15
def bed_night(d):
    t = T(d); x = onepole(noise(d), 250) * .4 * (1 + .4 * np.sin(2 * np.pi * .07 * t))   # ветер
    # сверчки: пачки 4.6 кГц
    chirp = (np.sin(2 * np.pi * 4600 * t) * (np.sin(2 * np.pi * 30 * t) > .2) * (np.sin(2 * np.pi * 1.1 * t + 1) > .5))
    chirp2 = (np.sin(2 * np.pi * 4100 * t) * (np.sin(2 * np.pi * 26 * t) > .3) * (np.sin(2 * np.pi * .8 * t) > .6))
    return x + (chirp * .05 + chirp2 * .035)
def bed_room(d):
    t = T(d); city = onepole(noise(d), 180) * (.6 + .4 * np.sin(2 * np.pi * .05 * t))
    return city * .5 + onepole(noise(d), 1200) * .03
def _birds(d, dens):
    x = np.zeros(int(d * SR))
    for _ in range(int(d * dens)):
        s = rng.uniform(0, max(.01, d - .5)); n = rng.integers(2, 6); f0 = rng.uniform(2500, 4500)
        for k in range(n):
            dd = rng.uniform(.05, .12); c = sine(lambda t: f0 + rng.uniform(-800, 800) * t / dd * 4, dd) * np.sin(np.pi * T(dd) / dd)
            i = int((s + k * .14) * SR); x[i:i + len(c)] += c[:len(x) - i] * rng.uniform(.1, .3)
    return x
def bed_birds(d): return _birds(d, .9) + onepole(noise(d), 300) * .15
def bed_morning(d): return _birds(d, .35) * .7 + onepole(noise(d), 200) * .2
def bed_leak(d):
    t = T(d); beat = .5
    x = np.zeros(int(d * SR))
    for k in range(int(d / beat * 2)):
        h = onepole(noise(.05), 6000, hp=True) * env_exp(.05, .01); i = int(k * beat / 2 * SR); x[i:i + len(h)] += h[:len(x) - i] * .4
    for k in range(int(d / beat)):
        kk = sine(lambda t: 120 - 300 * t, .12) * env_exp(.12, .04); i = int(k * beat * SR); x[i:i + len(kk)] += kk[:len(x) - i] * .3
    chord = sum(sine(f, d) for f in (440, 554, 659)) * (.5 + .5 * np.sin(2 * np.pi * 1 / beat / 4 * t))
    x += chord * .05
    return bandpass(x, 700, 5000)   # «тонко», как из наушников
def bed_heart(d):
    x = np.zeros(int(d * SR)); per = .82
    beat = sine(lambda t: 55 - 20 * t, .18) * env_exp(.18, .05)
    for k in range(int(d / per) + 1):
        for off, a in ((0, 1), (.22, .7)):
            i = int((k * per + off) * SR)
            if i < len(x): x[i:i + len(beat)] += beat[:len(x) - i] * a
    return onepole(x, 160) * 2.2
def bed_tense(d):
    t = T(d)
    x = onepole(saw(55, d) + saw(55.4, d) + saw(82.6, d) * .6, 220) * (.6 + .4 * np.sin(2 * np.pi * .05 * t))
    hi = sine(lambda t: 1244.5 * (1 + .006 * np.sin(2 * np.pi * 5.5 * t)), d) * (.5 + .5 * np.sin(2 * np.pi * .031 * t + 1)) * .05
    return x * .35 + hi + onepole(noise(d), 120) * .2
def bed_pad(d):
    """Мрачный эмбиент: медленная смена минорных аккордов, мягкие синусы+пила через ФНЧ."""
    chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (52, 56, 59)]   # Am F C E (midi)
    L = 9.0; x = np.zeros(int(d * SR)); t = T(L + 3)
    for k in range(int(d / L) + 1):
        notes = chords[k % len(chords)]; s = int(k * L * SR)
        seg = sum(sine(440 * 2 ** ((m - 69) / 12), L + 3) * .6 + saw(440 * 2 ** ((m - 69 - 12) / 12) * 1.003, L + 3) * .25 for m in notes)
        seg *= np.minimum(1, t / 2.5) * np.minimum(1, np.maximum(0, (L + 3 - t) / 3))
        x[s:s + len(seg)] += seg[:len(x) - s]
    return onepole(x, 900) * .25
def bed_wind(d): t = T(d); return onepole(noise(d), 400) * (.5 + .5 * np.sin(2 * np.pi * .09 * t)) * .6
def bed_rain(d): return onepole(noise(d), 5000) * .25 + onepole(noise(d), 600) * .2

def bed_buzz(d):
    t = T(d); return (saw(120, d) * .3 + sine(240, d) * .3) * (.8 + .2 * (np.sin(2 * np.pi * 3.1 * t) > .9)) * .4
def bed_breath(d):
    t = T(d); r = .5 + .5 * np.sin(2 * np.pi * .42 * t)
    return (bandpass(noise(d), 300, 2500) * r ** 3 * .8 + onepole(noise(d), 9000) * .25) * (.7 + .3 * (rng.random(int(d * SR)) > .02))
def bed_elevator(d):
    t = T(d); x = onepole(saw(46, d) + saw(46.3, d) * .7, 250) * .5 + bandpass(noise(d), 80, 600) * .4
    return x * (.8 + .2 * np.sin(2 * np.pi * .3 * t))
def bed_cold(d):
    t = T(d); return bandpass(noise(d), 300, 2500) * (.5 + .5 * np.sin(2 * np.pi * .11 * t + 1)) * .6
def bed_alarm(d):
    t = T(d); return bandpass(saw(lambda t: 440 + 0 * t, d), 400, 2000) * (np.sin(2 * np.pi * .5 * t) > .6) * .25 + bed_hum(d) * .5

BEDS = {'hum': bed_hum, 'night': bed_night, 'room': bed_room, 'birds': bed_birds, 'morning': bed_morning, 'leak': bed_leak,
        'heart': bed_heart, 'tense': bed_tense, 'pad': bed_pad, 'wind': bed_wind, 'rain': bed_rain,
        'buzz': bed_buzz, 'breath': bed_breath, 'elevator': bed_elevator, 'cold': bed_cold, 'alarm': bed_alarm}
BED_LEVEL = {'hum': .04, 'night': .06, 'room': .05, 'birds': .05, 'morning': .04, 'leak': .06, 'heart': .22, 'tense': .08, 'pad': .07, 'wind': .05, 'rain': .05, 'buzz': .03, 'breath': .07, 'elevator': .08, 'cold': .05, 'alarm': .04}
# ориентир: фон в паузах речи на 12–15 дБ тише голоса (проверка — см. SKILL.md, «Звук»)
MUSIC = {'tense', 'pad', 'leak'}      # «музыка» — сильнее приглушается под голосом
EV_LEVEL = .28


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('cues'); ap.add_argument('voice'); ap.add_argument('out')
    ap.add_argument('--seed', type=int, default=7); ap.add_argument('--no-loudnorm', action='store_true')
    ap.add_argument('--voice-gain', type=float, default=1.0)
    a = ap.parse_args()
    global rng; rng = np.random.default_rng(a.seed)
    C = json.load(open(a.cues)); dur = float(C['duration']); N = int(dur * SR) + SR
    voice = load(a.voice); voice = norm(voice, .9) * a.voice_gain
    v = np.zeros(N); v[:min(N, len(voice))] = voice[:N]

    amb = np.zeros((2, N)); mus = np.zeros((2, N)); fx = np.zeros((2, N))
    silences = [(c['t'], c['t'] + c.get('dur', 4.6)) for c in C['sfx'] if c.get('type') == 'silence']
    for c in C['sfx']:
        if c.get('type') != 'bed': continue
        name = c['name']
        if name not in BEDS: print('⚠ нет подложки', name); continue
        t0, t1 = float(c['t0']), min(float(c['t1']), dur); d = t1 - t0
        if d <= 0.05: continue
        L = BEDS[name](d + 0.01)
        R = BEDS[name](d + 0.01) if name in ('night', 'birds', 'morning', 'room', 'wind', 'rain') else L   # декорреляция для «широких»
        f = min(.6, d / 3)
        for ch, s in enumerate((L, R)):
            s = norm(s, 1) * BED_LEVEL[name] * c.get('gain', 1)
            s = fade(s[:int(d * SR)], f, f)
            i = int(t0 * SR); (mus if name in MUSIC else amb)[ch, i:i + len(s)] += s
    for c in C['sfx']:
        typ = c.get('type')
        if typ in ('bed', 'silence'): continue
        if typ not in EVENTS: print('⚠ нет эффекта', typ); continue
        s = EVENTS[typ](c.get('gain', 1))
        s = norm(s, 1) * EV_LEVEL * c.get('gain', 1)
        pan = float(np.clip(c.get('pan', rng.uniform(-.35, .35)), -1, 1))
        i = int(c['t'] * SR); s = s[:max(0, N - i)]
        fx[0, i:i + len(s)] += s * np.sqrt((1 - pan) / 2) * 1.41
        fx[1, i:i + len(s)] += s * np.sqrt((1 + pan) / 2) * 1.41

    # «тишина»: гасим подложки и музыку (резкий провал, мягкий возврат)
    gate = np.ones(N)
    for t0, t1 in silences:
        i0, i1 = int(t0 * SR), int(t1 * SR)
        gate[i0:i1] = 0
        k = int(.04 * SR); gate[max(0, i0 - k):i0] = np.linspace(1, 0, min(k, i0))
        k = int(1.2 * SR); gate[i1:i1 + k] = np.linspace(0, 1, len(gate[i1:i1 + k]))
    # ducking под голос
    e = np.abs(v); w = int(.05 * SR)
    e = np.convolve(e, np.ones(w) / w, mode='same')
    act = np.clip(e / (np.percentile(e[e > 1e-4], 60) if np.any(e > 1e-4) else 1), 0, 1)
    act = _iir1(act, np.exp(-1 / (.25 * SR)))            # плавное восстановление
    duck_m = 1 - .55 * act; duck_a = 1 - .3 * act
    mix = np.vstack([v, v]) + amb * duck_a * gate + mus * duck_m * gate + fx * (1 - .15 * act)
    mix = mix[:, :int(dur * SR)]
    peak = np.max(np.abs(mix)); mix = mix / max(1, peak / .98)
    save(a.out, mix, not a.no_loudnorm)
    print(f'✓ {a.out}  ({dur:.1f} с, подложек {sum(1 for c in C["sfx"] if c.get("type") == "bed")}, событий {sum(1 for c in C["sfx"] if c.get("type") not in ("bed",))})')


if __name__ == '__main__':
    main()
