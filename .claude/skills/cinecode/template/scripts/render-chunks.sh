#!/bin/bash
# Параллельный рендер кусками: N независимых процессов remotion (у swiftshader один GPU-процесс на браузер,
# поэтому --concurrency почти не ускоряет, а отдельные процессы — да), затем склейка без перекодирования.
# Использование: scripts/render-chunks.sh [Композиция] [кадров всего] [процессов] [выход]
#   scripts/render-chunks.sh VibrantDemo 900 4 out/vibrant-demo.mp4
# Повторный запуск пропускает готовые куски.
set -e
cd "$(dirname "$0")/.."
COMP=${1:-VibrantDemo}; TOTAL=${2:-900}; N=${3:-$(nproc)}; OUT=${4:-out/$COMP.mp4}
B="--browser-executable=/opt/pw-browsers/chromium_headless_shell --gl=swiftshader --concurrency=1 --log=error"
mkdir -p out/chunks; STEP=$(( (TOTAL + N - 1) / N )); : > out/chunks/list.txt
for ((i = 0; i < N; i++)); do
  a=$((i * STEP)); b=$((a + STEP - 1)); [ $b -ge $TOTAL ] && b=$((TOTAL - 1)); [ $a -gt $b ] && break
  f=out/chunks/$COMP-$i.mp4; echo "file '$COMP-$i.mp4'" >> out/chunks/list.txt
  [ -s "$f" ] || npx remotion render src/index.ts "$COMP" "$f" --frames=$a-$b $B > "out/chunks/$COMP-$i.log" 2>&1 &
done
wait
ffmpeg -y -loglevel error -f concat -safe 0 -i out/chunks/list.txt -c copy "$OUT" && echo "→ $OUT"
