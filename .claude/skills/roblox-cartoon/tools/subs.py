"""Чистый текст озвучки + распознанные слова → субтитры с таймингами.

usage: python subs.py <project_dir> [--max-chars 44] [--max-dur 4.5]
Читает script.txt (точный текст, как его читали; абзацы — пустой строкой или переводом строки) и voice/asr.json
(transcribe.py). Выравнивает слова сценария со словами распознавания (difflib по нормализованным словам; несовпавшие
слова получают время по соседям). Режет на титры: конец предложения, запятая/тире при длине > 60 %, ≤ --max-chars,
пауза ≥ 0.45 с. Пишет subs.json [{t0, t1, text, words:[[w,t0,t1]…]}] (его читает сцена) и subs.srt (для YouTube)."""
import os, re, json, argparse, difflib
ap = argparse.ArgumentParser(); ap.add_argument('project'); ap.add_argument('--max-chars', type=int, default=44)
ap.add_argument('--max-dur', type=float, default=4.5); a = ap.parse_args(); P = a.project
asr = json.load(open(os.path.join(P, 'voice/asr.json'), encoding='utf-8'))['words']
text = open(os.path.join(P, 'script.txt'), encoding='utf-8').read()
toks = []
for w in text.split():                          # одиночное тире приклеиваем к предыдущему слову
    if w in ('—', '–', '-') and toks: toks[-1] += ' ' + w
    else: toks.append(w)
end_in = [0] * len(toks); c = 0                  # сколько слов осталось до конца предложения
for i in range(len(toks) - 1, -1, -1):
    c = 0 if re.search(r'[.!?…»]$', toks[i]) else c + 1; end_in[i] = c
norm = lambda w: re.sub(r'[^0-9a-zа-я]', '', w.lower().replace('ё', 'е'))
A = [norm(w) for w in toks]; B = [norm(w[0]) for w in asr]
T = [None] * len(toks)
for blk in difflib.SequenceMatcher(None, A, B, autojunk=False).get_opcodes():
    tag, i0, i1, j0, j1 = blk
    if tag == 'equal':
        for k in range(i1 - i0): T[i0 + k] = (asr[j0 + k][1], asr[j0 + k][2])
    elif tag == 'replace' and j1 > j0:          # распределяем отрезок распознанных слов по словам сценария
        s0, s1 = asr[j0][1], asr[j1 - 1][2]; n = i1 - i0
        for k in range(n): T[i0 + k] = (s0 + (s1 - s0) * k / n, s0 + (s1 - s0) * (k + 1) / n)
# дыры — интерполяция между соседями
for i in range(len(T)):
    if T[i] is None:
        p = next((T[j][1] for j in range(i - 1, -1, -1) if T[j]), 0.)
        q = next((T[j][0] for j in range(i + 1, len(T)) if T[j]), p + .3)
        T[i] = (p, max(p + .05, min(q, p + .3)))
subs, cur = [], []
def flush():
    if cur: subs.append({'t0': round(cur[0][1], 3), 't1': round(cur[-1][2], 3), 'text': ' '.join(w[0] for w in cur), 'words': [[w[0], round(w[1], 3), round(w[2], 3)] for w in cur]})
    cur.clear()
for i, w in enumerate(toks):
    if cur:
        L = len(' '.join(x[0] for x in cur)) + 1 + len(w)
        gap = T[i][0] - cur[-1][2]; prev = cur[-1][0]
        over = L > a.max_chars and (end_in[i] >= 2 or L > a.max_chars + 16)   # не оставляем 1–2 слова висеть
        if over or gap >= .45 or T[i][1] - cur[0][1] > a.max_dur or re.search(r'[.!?…»]$', prev) \
           or (re.search(r'[,:;—]$', prev) and L > a.max_chars * .6) or w in ('—',) and L > a.max_chars * .6: flush()
    cur.append([w, T[i][0], T[i][1]])
flush()
for k, s in enumerate(subs):                      # титр держится до следующего (но не дольше +0.6 с)
    nxt = subs[k + 1]['t0'] if k + 1 < len(subs) else s['t1'] + .8
    s['t1'] = round(max(s['t1'], min(nxt - .02, s['t1'] + .6)), 3)
json.dump(subs, open(os.path.join(P, 'subs.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
ts = lambda t: f'{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d},{int(round(t % 1 * 1000)) % 1000:03d}'
open(os.path.join(P, 'subs.srt'), 'w', encoding='utf-8').write('\n'.join(f"{k + 1}\n{ts(s['t0'])} --> {ts(s['t1'])}\n{s['text']}\n" for k, s in enumerate(subs)))
m = sum(1 for k in range(len(A)) if A[k] in B)
print(f'✓ {len(subs)} титров, {len(toks)} слов → subs.json, subs.srt')
