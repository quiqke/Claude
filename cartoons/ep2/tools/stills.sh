#!/bin/bash
# stills.sh <project_dir> <out_dir> t1 t2 … — стоп-кадры 960×540 jpeg (4 параллельно) + контактный лист <out_dir>/sheet.jpg
# Пример: tools/stills.sh cartoons/night-shift /tmp/check 12 30 45.5
# Свою камеру/свет: QUERY="cam=0,5,10,0,3,0&light=store" tools/stills.sh …
P=$(cd "$1" && pwd); O=$(mkdir -p "$2" && cd "$2" && pwd); shift 2
W=${W:-960}; H=${H:-540}; J=${J:-4}
cd "$P"
for t in "$@"; do
  node render.mjs index.html --still "$t" --w $W --h $H --format jpeg ${QUERY:+--query "$QUERY"} --out "$O/st_$t.jpg" 2>&1 | grep -v "^✓" &
  while [ "$(jobs -r | wc -l)" -ge "$J" ]; do sleep 0.3; done
done
wait
cd "$O" && montage $(for t in "$@"; do echo "st_$t.jpg"; done) -tile 2x -geometry +4+4 -pointsize 22 -title "$*" sheet.jpg && echo "✓ $O/sheet.jpg"
