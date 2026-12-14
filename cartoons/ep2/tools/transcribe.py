"""Озвучка → текст с таймингами слов (офлайн, sherpa-onnx + Vosk zipformer-ru).

usage: python transcribe.py <project_dir> [--gap 0.35] [--lang ru|en|…]
--lang ru (по умолчанию) — sherpa-onnx zipformer-ru; любой другой язык — faster-whisper (модель WHISPER_MODEL, по умолчанию
'small', кэш /root/opt/asr/whisper; первая загрузка — с huggingface.co, HF_HUB_DISABLE_XET=1). Для не-русской озвучки
дополнительно пишет voice/whisper.txt — текст с пунктуацией по частям: готовая основа для script.txt.
Берёт voice/part*.wav в естественном порядке (part1, part2, part2b …), склеивает их через --gap с тишины
в voice/narration.wav (48 кГц моно) и распознаёт. Пишет:
  voice/asr.json   — {"total": сек, "parts": [{file, t0, t1}], "words": [[слово, t0, t1], …]} на общей шкале narration.wav
  voice/asr.txt    — текст по фразам (разрез на паузах ≥ 0.5 с) с временем начала, для раскадровки.
Модель: tools/setup_asr.sh. Слова распознавания приблизительны — для сюжета и таймингов этого хватает."""
import os, re, sys, json, argparse, numpy as np, soundfile as sf, soxr, sherpa_onnx
ap = argparse.ArgumentParser(); ap.add_argument('project'); ap.add_argument('--gap', type=float, default=.35); ap.add_argument('--lang', default='ru'); a = ap.parse_args()
MODEL = os.environ.get('ASR_MODEL', '/root/opt/asr/sherpa-onnx-zipformer-ru-2024-09-18')
V = os.path.join(a.project, 'voice'); SR = 48000
nat = lambda s: [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', s)]
files = sorted([f for f in os.listdir(V) if re.match(r'part\d+[a-z]?\.wav$', f)], key=nat)
if not files: sys.exit('нет voice/part*.wav')
WH = None
if a.lang == 'ru':
    rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f'{MODEL}/encoder.int8.onnx', decoder=f'{MODEL}/decoder.onnx',
          joiner=f'{MODEL}/joiner.int8.onnx', tokens=f'{MODEL}/tokens.txt', num_threads=os.cpu_count() or 4)
else:
    os.environ.setdefault('HF_HUB_DISABLE_XET', '1')
    from faster_whisper import WhisperModel
    WH = WhisperModel(os.environ.get('WHISPER_MODEL', 'small'), device='cpu', compute_type='int8', download_root='/root/opt/asr/whisper')
wtxt = []
def load(p):
    y, sr = sf.read(p); y = (y if y.ndim == 1 else y.mean(1)).astype(np.float32)
    return soxr.resample(y, sr, SR) if sr != SR else y
out, words, parts, t_off = [], [], [], 0.
for f in files:
    x = load(os.path.join(V, f)); x16 = soxr.resample(x, SR, 16000).astype(np.float32)
    if WH is not None:   # whisper: слова с таймингами и пунктуацией
        segs, _ = WH.transcribe(x16, language=a.lang, word_timestamps=True, beam_size=5, condition_on_previous_text=True)
        wtxt.append(f'## {f}')
        for sg in segs:
            wtxt.append(sg.text.strip())
            for w in sg.words:
                t = re.sub(r"[^\w'’-]", '', w.word.strip().lower())
                if t: words.append([t, round(t_off + w.start, 3), round(t_off + w.end, 3)])
        parts.append({'file': f, 't0': round(t_off, 3), 't1': round(t_off + len(x) / SR, 3)})
        out += [x, np.zeros(int(a.gap * SR), np.float32)]; t_off += len(x) / SR + a.gap
        print(f'{f}: {len(x) / SR:.1f} c', file=sys.stderr); continue
    hop = 160; n = len(x16) // hop; e = np.sqrt((x16[:n * hop].reshape(n, hop) ** 2).mean(1))
    sil = e < max(e.max() * .02, np.percentile(e, 20) * 1.5)
    cuts, s = [0], 0
    while (n - s) / 100 > 18:
        win = sil[s + 1200:s + 1800]; run = np.zeros(len(win)); c = 0
        for i, v in enumerate(win): c = c + 1 if v else 0; run[i] = c
        k = int(np.argmax(run)); s = s + 1200 + k - int(run[k] // 2); cuts.append(s)
    cuts.append(n)
    for c0, c1 in zip(cuts[:-1], cuts[1:]):
        st = rec.create_stream(); st.accept_waveform(16000, x16[c0 * hop:c1 * hop]); rec.decode_stream(st); r = st.result
        ws = []
        for tok, ts in zip(r.tokens, r.timestamps):
            if tok.startswith(' ') or not ws: ws.append([tok.strip(), ts])
            else: ws[-1][0] += tok
        for i, (w, ts) in enumerate(ws):
            t0 = c0 / 100 + ts; t1 = c0 / 100 + (ws[i + 1][1] if i + 1 < len(ws) else (c1 - c0) / 100)
            j = int(t1 * 100) - 1
            while j > int(t0 * 100) + 8 and j < len(sil) and sil[j]: j -= 1
            words.append([w.lower(), round(t_off + t0, 3), round(t_off + min(t1, (j + 2) / 100), 3)])
    parts.append({'file': f, 't0': round(t_off, 3), 't1': round(t_off + len(x) / SR, 3)})
    out += [x, np.zeros(int(a.gap * SR), np.float32)]; t_off += len(x) / SR + a.gap
    print(f'{f}: {len(x) / SR:.1f} c', file=sys.stderr)
y = np.concatenate(out); sf.write(os.path.join(V, 'narration.wav'), y, SR)
json.dump({'total': round(len(y) / SR, 3), 'parts': parts, 'words': words}, open(os.path.join(V, 'asr.json'), 'w'), ensure_ascii=False)
lines, cur = [], []
for w in words:
    if cur and w[1] - cur[-1][2] >= .5: lines.append(cur); cur = []
    cur.append(w)
if cur: lines.append(cur)
pi = 0; txt = []
for l in lines:
    while pi < len(parts) and l[0][1] >= parts[pi]['t0'] - .01: txt.append(f"\n## {parts[pi]['file']} @ {parts[pi]['t0']:.2f}"); pi += 1
    txt.append(f"[{l[0][1]:7.2f}–{l[-1][2]:7.2f}] " + ' '.join(w[0] for w in l))
open(os.path.join(V, 'asr.txt'), 'w').write('\n'.join(txt).strip() + '\n')
if wtxt: open(os.path.join(V, 'whisper.txt'), 'w').write('\n'.join(wtxt) + '\n')
print(f'✓ {len(words)} слов, {len(y) / SR:.1f} c → voice/asr.json, voice/asr.txt', file=sys.stderr)
