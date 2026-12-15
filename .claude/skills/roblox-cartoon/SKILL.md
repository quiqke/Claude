---
name: roblox-cartoon
description: Делает 3D-мультики в блочном стиле R6 (Roblox-like) на Three.js и рендерит их в MP4 через Playwright + FFmpeg — короткие вертикальные 9:16 (TikTok/Reels/Shorts) и длинные 16:9 ролики на 5–15 минут под готовую озвучку (part1.wav…): распознавание речи, субтитры, режиссура по таймкодам, синтез звука и музыки, параллельный рендер. Используй, когда просят «мультик в стиле роблокс», «роблокс-анимацию», «скетч с блочными человечками», «roblox cartoon / meme video», «сделай ролик под эту озвучку в стиле роблокс».
---

# Roblox-style мультик → MP4

Два режима:
- **Короткий скетч 9:16** (8–60 с): `templates/scene.html` + Timeline — разделы 1–6 ниже.
- **Длинный ролик 16:9 под озвучку** (5–15 мин): раздел 7 «Длинный формат». Эталон — `cartoons/night-shift/`.

Пайплайн: **сюжет → сцена (scene.html + roblox_rig.js + fx.js) → проверочные кадры → рендер MP4**. Киношная графика (AO, bloom, ACES, PCSS-тени, отражения, PBR) включена по умолчанию — раздел 2.2.
Всё детерминированно: кадр — чистая функция от времени `t`, поэтому рендер не зависит от скорости машины.

## 0. Окружение (один раз на проект)

```bash
npm i three playwright
npx playwright install chromium
ffmpeg -version            # должен быть в PATH
# Для эмодзи в репликах на Linux: sudo apt install fonts-noto-color-emoji
```

Если `three` не установлен, render.mjs подтянет его с jsDelivr (нужен интернет).

## 1. Создать проект эпизода

```bash
mkdir -p cartoons/<slug>
cp .claude/skills/roblox-cartoon/templates/{scene.html,roblox_rig.js,fx.js,render.mjs} cartoons/<slug>/
```

Редактируй **только** блок `СЦЕНА — редактируйте ниже … конец сцены` в `scene.html`.
Блоки «Протокол рендера» и «Цикл / протокол» не трогай: на них опирается render.mjs
(`window.__ready`, `window.__duration`, `window.__setTime(t)`, параметры `?render=1&w=&h=`).
`roblox_rig.js` меняй только для новых поз/лиц/аксессуаров, и тогда добавляй их в общий стиль.

## 2. Сюжет → сценарий

Перед кодом распиши раскадровку таблицей: `время | кто | действие | реплика | лицо | камера`.
Правила формата для коротких видео:
- 8–20 с, первые 1–2 с — хук (субтитр сверху + движение в кадре).
- Одна реплика ≤ 22 символов в строке, ≤ 2 строк; держится ≥ 1.5 с.
- Смена плана камеры каждые 2–4 с; панчлайн — крупным планом.
- Главное действие держи в центральных 60% кадра (сверху и снизу его перекрывает интерфейс TikTok).

## 2.1 Стандарт визуала, света и камеры (применять ВСЕГДА, по умолчанию)

Каждая новая сцена и каждый рендер обязаны соответствовать этим правилам. Инструменты — в `templates/fx.js` и `templates/roblox_rig.js`.
(Пайплайн — Three.js + Playwright, без Remotion; «настроение из director.json» здесь = трек `MOOD` в сцене/script.js.)

**1. Свет и атмосфера — по настроению этапа истории**
- Никакого плоского яркого `AmbientLight`. Слабый hemi + ключевой с мягкими тенями (`PCFSoftShadowMap`, `shadow.radius`) + заполняющий + контровой.
  `castShadow/receiveShadow` — у персонажей, мебели, ключевых пропсов (в `roblox_rig` уже включено).
- Трек настроения: `const MOOD = [[0,'calm'], [95,'tension'], [300,'climax'], [310,'dark'], [520,'dawn']]`;
  `const m = FX.moodAt(t, MOOD, { fade: 2 })` → `rig.apply(m.light, { t, target, camera })` (`FX.createMoodRig`) и `post.render(…, { t, ...m.post, … })`.
  | Этап | Пресет | Что даёт |
  |---|---|---|
  | спокойное начало / экспозиция | `calm` | сбалансированный свет, читаемые цвета |
  | напряжение / ночь / мистика | `tension` | холодный сине-зелёный, приглушённо, виньетка, лёгкая аберрация |
  | кульминация / скример / угроза | `climax` | общий свет резко вниз, мерцание ламп (`flicker`), сильный контровой; за антагонистом — `FX.createBacklight` (обводка силуэта) |
  | отключение света | `dark` | **никогда не 100% чёрный**: тёмно-синий контур, блики на полу, `lift` в постобработке держит тени тёмно-синими |
  | развязка / утро / финал | `dawn` | контрастный тёплый золотой. Ч/б-фильтры на финал не ставить (ч/б — только для коротких вставок-воспоминаний) |
  Скример — смена пресета с `fade: 0`; остальное — плавно 1.5–3 с. Как выглядят пресеты: `examples/mood-presets.jpg`.
- Локальные источники свечения: неон, экраны, лампы, фонари — `MeshBasicMaterial` с `toneMapped:false` и цветом ×2–3
  (`mat.color.setScalar(2.5)` / `createLabel({ emissive:true })` + `material.color.setScalar(2.5)`) → их подхватывает `bloom` (порог 1.4).
  Блики на полу — глянцевая плитка (`roughness ≈ 0.35`).

**2. Текстуры, детализация, текст на пропсах**
- Без стерильных однотонных поверхностей: `RIG.proceduralTexture('tile'|'wood'|'asphalt'|'brick'|'concrete'|'linoleum', { repeat:[u,v] })`
  (+ `tex.userData.roughness`). В каждой локации 2–3 фоновых элемента: постеры, таблички, мелкий мусор, провода, коробки.
- Текст на CanvasTexture — **только через вписывание**: `createLabel({ text })` делает это сам (перенос + уменьшение шрифта, отступ `pad` 10%);
  в своих `draw(g, W, H)` используй `RIG.fitText(g, text, x, y, w, h, { family, weight, max, min })`. Проверяй стоп-кадром крупно: ничего не обрезано и не налезает.

**3. Камера и пост-эффекты**
- Камера не стоит полностью статично дольше 3–4 с: медленный наезд внутри плана (`shot(…, P(a), P(b))` с разными точками), смена ракурса, перебивка на реакцию.
  `FX.lintShots(shots)` перечислит нарушения (CCTV-планы помечай `cctv:true` — им можно).
- В напряжённых сценах — «дыхание» с рук: `FX.applyCameraFx(camera, t, { sway: 0.6–1, hits })` после `lookAt`.
- Удары, падения, резкие звуки, скримеры — короткая тряска: `hits: [t, [t, силa]]` (`FX.shakeAt`, 0.45 с с затуханием). Время удара = время звука в `__sfx`.
- Сюжетные повороты, мистика, смена интонации — глитч + аберрация на 0.15–0.25 с: `glitch: FX.glitchAt(t, TURNS, 0.2)`; звук `glitch`.
- Плёночное зерно всегда (`grain` 0.035 по умолчанию в `createPost`).

**4. HUD и субтитры под мобильный YouTube**
- HUD (часы, миникарта, стикеры правил, счётчики) реагирует на сюжет: в критические моменты мигает, дрожит, подсвечивается красным —
  `FX.hudAlert(t, [[t0, t1], …], el)`. Только от `t`, **никаких CSS-анимаций и transition** (в рендере они идут по реальным часам и рвут склейку `--jobs`).
- Субтитры: крупный жирный шрифт (на 25–30% больше прежней базы: 16:9 — `font: 800 calc(var(--u) * 5.6)`; 9:16 — `calc(var(--h) * .046)`),
  плотная чёрная обводка (`-webkit-text-stroke` ≈ 12% кегля, `paint-order: stroke fill`) + тень; ключевые слова цветом (`.dng` красный, `.hot` жёлтый).
- Безопасная зона: блок субтитров не ниже **15% высоты кадра** от нижнего края (16:9 — `bottom: calc(var(--u) * 15)`; 9:16 — `bottom: 18%`),
  чтобы его не перекрывали плеер и полоса прокрутки YouTube на телефоне.

## 2.2 Киношная графика по умолчанию (стек)

> Та же графика на **React Three Fiber + Remotion** (`<CinematicEffects />`, drei `RoundedBox`/`SoftShadows`/`Environment`/`MeshReflectorMaterial`, `spring()`) — скилл **cinecode** (`.claude/skills/cinecode`, шаблон проверен рендером `remotion still`). Для длинных роликов под озвучку остаётся этот пайплайн.

Стек: **Three.js r170 (чистый, без React/R3F) + Playwright + FFmpeg**, рендер через `render.mjs` (не Remotion): кадр — функция от `t`,
`--jobs N` склеивается бесшовно. Всё ниже включается одной строкой и уже стоит в `templates/scene.html`:
```js
const cine = FX.createCinematic(THREE, renderer, scene, W, H, { env: 'night', envIntensity: 0.2 });   // до первого рендера
cine.render(camera, { t, ...FX.moodAt(t, MOOD).post, glitch, dof, focus });                          // в __setTime
```
| Что просили (R3F/drei) | Что используем здесь | Где |
|---|---|---|
| `EffectComposer multisampling={4}` | HDR-таргет HalfFloat, MSAA 4, глубина — `createPost` | fx.js |
| `<N8AO aoRadius={0.5} intensity={1.5}/>` | GTAO (three addons) в ½ разрешения по нашей глубине, `ao: 1.5`, `aoRadius` 1.6 studs (масштаб: персонаж ≈ 5.4) | `p.ao`, `aoDebug: 1` — показать карту |
| `<Bloom mipmapBlur luminanceThreshold={1} intensity={0.8}/>` | mip-цепочка 5 уровней, порог 1, `bloom: 0.8` | светящимся: `toneMapped:false` + цвет/`emissiveIntensity` ×2–3 |
| `<ToneMapping ACES_FILMIC/>` | ACES в финальном шейдере | всегда |
| `<Vignette offset={0.2} darkness={0.6}/>` | та же формула, `vignette` = darkness; MOODS: 0.45 спокойно … 0.75 кульминация | `p.vignette` |
| `<ChromaticAberration/>`, `<DepthOfField/>` по триггеру | `ca`/`glitch: FX.glitchAt(t, TURNS)`; `dof: 1, focus: FX.focusDistance(camera, [x,y,z])` на крупных планах | `p.*` |
| `<SoftShadows size={25} samples={16}/>` | PCSS-патч теней `FX.enableSoftShadows` (тень у контакта резкая, дальше мягкая) | `shadowMap.type = PCFShadowMap` |
| `<Environment preset="night" environmentIntensity={0.2}/>` | процедурный PMREM без скачивания HDRI: `night dawn sunset day city studio warehouse` | `FX.createEnvironment` |
| `<fogExp2>` | `FogExp2`; цвет и плотность из пресета настроения (`createMoodRig`) | `setupEnvironment` — 0.0035 |
| конусы объёмного света | `FX.createBeam` (мягкие края, Additive; `beam.pointAt()` — фонарик), `FX.createLightCones` | |
| `<Sparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.3}/>` | `FX.createSparkles({ … , height: H })`, `sparkles.update(t)` | пыль в луче |
| InstancedMesh дождь/снег | `FX.createSnow` (InstancedMesh), `FX.createRain` (штрихи) | |
| `<MeshReflectorMaterial>` | `FX.createReflectiveFloor({ mask: FX.puddleMask(THREE) })` — размытые отражения по Френелю поверх пола (лужи/плитка) | +1 рендер сцены в 960×540 |
| `<RoundedBox radius={0.04} smoothness={4}>` | `RoundedBoxGeometry` у всех частей персонажа и `createBlock` (4 сегмента) | roblox_rig.js |
| PBR: `MeshPhysicalMaterial` clearcoat / высокий roughness стен | `RIG.material('plastic'|'glass'|'wet'|'metal'|'wall'|'cardboard'|'fabric'|'rubber', color)`; риг и блоки — plastic (clearcoat 0.8), большие плиты > 12 studs — матовые | |
| `spring()` Remotion | `FX.spring(t, t0, {damping, stiffness, mass})`, `FX.springKeys`, `FX.springIn` (HUD), `RIG.lookSpring` (голова), `RIG.emotionPop` (смена эмоции) | вместо линейного lerp |
| процедурное дыхание | встроено в `animate`/`transition`: `char.breath` 0 / 1 / 2 (тяжёлое) | автоматически |

Цена на CPU (swiftshader, 1920×1080): ночная сцена со всем включённым ≈ **1.35 с/кадр** на процесс; из них AO ≈ 0.27, отражающий пол ≈ 0.16,
PCSS ≈ 0.14, тени точечной лампы ≈ 0.1. На 10-минутный ролик с `--jobs 4` закладывай ≈ **2.5–3 ч** (без киношного стека было ≈ 1.5 ч).
Черновики и контактные листы — `createCinematic(…, { quality: 'draft' })` (без AO и PCSS). Тени — только у активных источников,
точечным лампам `castShadow` давай только в кадре (каждая — 6 рендеров теней).
Пример: `examples/cinematic-night.html` (+ `examples/cinematic-night.jpg`).
Грабли: огромный белый блик на полу — глянцевый материал на большой плоскости (делай `wall`/матовый); «пятно» на мокром полу от
контрового — подними контровой; AO не видно — радиус мал для масштаба (смотри `aoDebug: 1`).

## 3. API roblox_rig.js

```js
import * as RIG from './roblox_rig.js';
const { COLORS, ease, progress, lerp, Timeline } = RIG;

// Окружение
RIG.setupEnvironment(scene, { sky: COLORS.sky, fog: true });   // свет, тени, небо
scene.add(RIG.createBaseplate({ size: 160, color: COLORS.grass }));
const b = RIG.createBlock({ w: 4, h: 1, d: 2, color: COLORS.red, studs: true }); // кирпич/платформа
const tree = RIG.createTree({ height: 6 });

// Персонаж (смотрит в +Z, т.е. в камеру; единицы — studs, рост ≈ 5.4)
const bob = RIG.createR6Character({
  skin: COLORS.skin, shirt: COLORS.blue, pants: COLORS.green,
  face: 'smile',            // smile | happy | sad | angry | surprised | scared | wink | blink | cool | neutral
  hat: 'cap',               // cap | tophat | crown | hair | null
  hatColor: COLORS.black,
  print: '★',               // символ/короткий текст на футболке, или null
  name: 'Bob_123',          // ник над головой, или null
});
scene.add(bob.group);       // двигай/вращай bob.group; bob.root занят анимациями

bob.animate('walk', t);     // idle | walk | run | wave | point | cheer | facepalm | tpose | dance | sit
bob.animate('jump', t, { t0: 5.4 });          // одноразовые: jump (~0.9 с), fall (~0.8 с) — нужен t0
bob.animate('run', t, { speed: 1.5 });
bob.setFace('surprised');
bob.say('Привет!');         // чат-пузырь; null — убрать
RIG.moveAlong(bob, t, start, end, {x,z}, {x,z}); // перемещение + разворот по ходу

// Таймлайн (основной способ режиссуры)
const tl = new Timeline();
tl.at(0, 3, (localT, p, t) => { RIG.moveAlong(bob, t, 0, 3, {x:-10,z:0}, {x:0,z:0}); bob.animate('walk', t); });
tl.say(bob, 3, 5, 'Привет!');
tl.face(bob, 3, 5, 'happy');
tl.update(t);               // вызывается в update(t) сцены
```

### Позы, переходы, одежда (новый API)

Анимация = **поза-данные** `{ rootPos, rootRot, hipL, hipR, shL, shR, neck }` (углы в радианах), а не жёсткий код:
```js
const P = RIG.poseOf('crouch', t, { speed, t0, tremble });   // получить позу
RIG.applyPose(ch, RIG.blendPose(P1, P2, k));                  // смешать две позы (0..1) и применить
RIG.transition(ch, t, 10, 10.6, 'idle', 'sit');               // плавный переход между позами за [a,b]
ch.animate('scan', t);                                        // = applyPose(poseOf(...))
ch.look(yaw, pitch);  // поворот головы ПОСЛЕ animate
ch.hold(obj, 'R');    // вложить предмет в кисть (handL/handR); null — убрать
ch.parts.vest.visible = true;   // одежда-оверлеи: vest | jacket | coat | headphones
ch.faceMat / ch.headMat         // материалы лица и головы (затенить лицо под капюшоном и т.п.)
RIG.hop(ch, t, t0, from, to, { dur, height }); RIG.faceTo(ch, x, z); RIG.blinkAt(t, period, phase)
```
Позы: `idle walk stiffWalk run wave point cheer facepalm tpose dance headbob sit relax phone crouch carry reach
scan lean coverMouth checkWatch give hang lookAround flail air jump throw fall`.
Лица: + `smirk tired closed terrified stare void`. Шапки: + `hood headphones`.
Опции персонажа: `vest, jacket, coat` (цвет оверлея), `sleeves`, `height` (масштаб роста), `extras: ['headphones']`.
Реквизит: `createLabel({w,h,text,bg,color,…})` (вывески — делай двусторонние двумя метками, иначе зеркалятся),
`createBurst({...}).update(t,t0)` (искры/брызги), `createCar({color}).update(dist)`, `createLampPost().setOn(k)`,
`setOpacity(obj,k)`, `hash(n)` — детерминированный «случайный» 0..1.

Также: `createTextSprite(text, {fontSize, color, stroke, bg})`, `createChatBubble(text)`,
`createStudsTexture(color, rx, ry)`, `createFaceTexture(expr)`, `ease.{linear,inOut,in,out,back,bounce}`,
`progress(t, start, end, easeFn)` → 0..1.

В scene.html дополнительно есть:
- `cameraKeys([{ t, pos:[x,y,z], look:[x,y,z] }, …])` — камера по ключам с плавной интерполяцией;
- массив `captions` — HTML-субтитры поверх кадра (хук, панчлайн); попадают в видео;
- `DURATION` — длина ролика в секундах.

### Правила, чтобы рендер был корректным
- Каждое свойство, которое анимируешь, должно задаваться **на каждом кадре** из `t` (никаких `+=` и накоплений между кадрами): render.mjs может запросить любой `t`.
- Интервалы `tl.at` для одной и той же кости одного персонажа не должны пересекаться, иначе побеждает последний добавленный.
- Не используй `Math.random()` в `update`; для разброса декора — детерминированные формулы.
- Тяжёлые объекты (текстуры, меши) создавай один раз при построении сцены, а не в `update`.

## 4. Превью и проверка кадров

```bash
node cartoons/<slug>/render.mjs cartoons/<slug>/scene.html --preview            # открыть URL в браузере
node cartoons/<slug>/render.mjs cartoons/<slug>/scene.html --still 4.5 --out /tmp/f.png
```

**Обязательно** перед полным рендером сними 3–5 стоп-кадров по ключевым моментам (хук, каждая реплика, панчлайн) и посмотри их (Read на PNG). Проверь:
лица видны и смотрят куда надо, пузыри не обрезаны и не перекрывают лица, субтитр читается, персонажи не проваливаются в пол и не висят в воздухе, кадр не пустой.
Для быстрых проверок можно уменьшить размер: `--w 540 --h 960`.

## 5. Финальный рендер

```bash
node cartoons/<slug>/render.mjs cartoons/<slug>/scene.html --out cartoons/<slug>/out.mp4
# опции: --fps 30|60  --w 1080 --h 1920  --audio voice.mp3  --crf 18  --start 0 --duration 12
#        --format jpeg (быстрее)  --gl gpu (если есть видеокарта; по умолчанию программный swiftshader)
```

После рендера проверь результат: `ffprobe -v error -show_entries stream=width,height,nb_frames,duration -of csv out.mp4`.
Ориентир скорости на CPU: 0.2–1 с на кадр 1080×1920 с тенями. Для черновика: `--fps 15 --w 540 --h 960`.

## 6. Звук

Озвучку/музыку собирай отдельно и подавай через `--audio` (видео обрежется по короткому из потоков).
Тайминги реплик в `tl.say` подгоняй под озвучку. Если есть несколько дорожек — сначала смешай их ffmpeg'ом
(`-filter_complex amix`), затем передай одним файлом.

Без сэмплов звук синтезирует `tools/audio.py` (нужны только numpy и ffmpeg): сцена публикует метки
`window.__sfx = [{type:'bed', name, t0, t1, gain} | {t, type, gain, pan?}]`, затем
```bash
node render.mjs index.html --cues cues.json
python3 tools/audio.py cues.json voice/narration.wav mix.wav     # подложки + эффекты + эмбиент, ducking, −14 LUFS
```
Подложки: `night hum room birds morning leak heart tense pad wind rain`; события: `step_out step_in squelch drip bell door
door_slow car_go car_arrive ping phone_ping paper stick pop fridge_open fridge_close thud beep register whoosh swing swipe
flicker knock hit stinger riser rattle crash zap rewind silence(dur)`. Новый звук = новая функция в `EVENTS`/`BEDS`.
Проверка баланса: фон в паузах речи должен быть на 9–15 дБ тише речи (в кульминации можно ближе) — меряй RMS по
окнам 0.5 с (mix против voice), а не на слух по одному месту.

## 7. Длинный формат 16:9 под озвучку (5–15 мин)

Структура проекта (эталон `cartoons/night-shift/`):
```
voice/part1.wav … partN.wav   — озвучка частями (как прислал пользователь)
script.txt                    — исправленный текст озвучки (для субтитров)
index.html                    — 16:9 страница: протокол рендера + HTML-слои (субтитры, часы, HUD правил, стикер,
                                телефон, титры, вспышки/тинт, CCTV, схема, штамп); импортирует story.js и fx.js
fx.js                         — постобработка (CCTV, сбой, сепия, смаз, зерно) + пыль/конусы/дождь (templates/fx.js)
story.js                      — движок: персонажи/реквизит, треки (seg), камера (shot), свет, субтитры, слои
sets.js                       — локации (магазин, улица, комната…) — строятся один раз, разнесены по координатам
script.js                     — режиссура: позиции, сегменты персонажей, world(t), ~150 планов, звук, overlay(t)
fonts/                        — woff2 с кириллицей (Rubik, Oswald, Caveat, JetBrains Mono)
```

### 7.1 Озвучка → таймкоды → субтитры
```bash
python -I tools/transcribe.py <project>   # part*.wav → voice/narration.wav (48 кГц, паузы 0.35 с) + voice/asr.json (слова с t0,t1)
#   офлайн ASR: sherpa-onnx + vosk zipformer-ru; venv с sherpa-onnx, soxr, soundfile, numpy
# поправь ошибки распознавания в script.txt (имена, редкие слова), затем
python -I tools/subs.py <project> --max-chars 46 --max-dur 4.5   # → subs.json / subs.srt (выравнивание текста по словам ASR)
```
Режиссируй **по словам asr.json**: каждое действие/план привязан к моменту слова (`grep` по asr.txt), а не «на глаз».

### 7.2 Архитектура сцены
- **Треки**: `seg(ch, t0, t1, fn)` — вне сегментов персонаж скрыт; внутри fn ставит позицию/позу/лицо от `t`.
  Хелпер `path(ch, t, [[t,x,z,ry?],…], {anim, speed, idle, ry})` — ходьба по ключам с разворотом по ходу.
- **Камера**: `shot(t0, t1, P(pos, look, fov), P(pos2, look2, fov2), {shake})` — жёсткие склейки + медленный наезд
  внутри плана. Смена плана каждые 2–6 с, крупные планы на эмоциях, общий план при смене места.
- **Свет по режимам** (`store/outside/room/dark/dawn/day`) и тени **только у активных** источников.
- **Слои HTML** поверх WebGL (`overlay(t)`): субтитры (с `noSubs`-окнами под пузыри реплик), HUD часов/правил,
  стикер-список, телефон с чатом, крупные титры-удары («ТУК», «ПИК»), вспышки/красный пульс/затемнение.
- Отладка камеры без правки кода: `--still 440 --query "cam=x,y,z,lx,ly,lz"` и `light=store`.

### 7.2.1 Визуальные эффекты — `templates/fx.js`
Скопируй `fx.js` в проект. Один проход постобработки + атмосфера; всё детерминировано от `t` (склейка `--jobs` бесшовна),
а рендер даже **быстрее**, чем `antialias:true` на канвасе (сглаживание — MSAA в таргете, сам канвас `antialias:false`).
```js
// index.html
import { createPost } from './fx.js';
const post = createPost(THREE, renderer, W, H);
window.__setTime = async (t) => { story.update(t); post.render(scene, camera, story.fx(t)); … };
// story.fx(t) → { t, grain, vignette, cctv, glitch, ca, sepia, bw, whip, noSignal, exposure, bloom, temp, sat, lift }
// база кадра — FX.moodAt(t, MOOD).post (раздел 2.1), поверх — эффекты событий
```
| Эффект | Параметр | Где применять |
|---|---|---|
| Плёнка: зерно + виньетка | `grain` 0.035, `vignette` 0.6 (darkness, offset 0.2; по умолчанию) | всегда; CSS-зерно/виньетку тогда скрыть |
| Камера наблюдения | `cctv: 1` + HTML-слой `#cctv` (REC, «КАМ 01 · ЗАЛ», таймкод, уголки) | 4–6 статичных планов из угла под потолком (y≈8.5, fov 50–58); прячь часы/HUD на это время |
| Нет сигнала | `noSignal: 1` + плашка «НЕТ СИГНАЛА» | после удара/обрыва света, 2–3 с, звук `static` |
| Цифровой сбой | `glitch` 0…1 (огибающая `pulse(t, t0, dur)`) | 0.2–0.6 с на стингерах, скримерах, перемотке; звук `glitch` |
| Аберрация | `ca` 0.3–0.5 | фоном в самых напряжённых сценах |
| Воспоминание | `sepia: 1` / `bw: 1` + `S.remap(t)` | вставки 0.6–2.5 с: мир/камера/персонажи берутся из момента `remap(t)`, а слои и субтитры — из настоящего `t` |
| Быстрый поворот | `whip` ±1 в окне ±0.2 с вокруг склейки | смена места/сцены; звук `swing` |
| Молния | `exposure: 1 + 0.35·L` + подсветка луны/фона в `world` | дождь, раз в 10–20 с; гром `thunder`/`thunder_far` через 0.5–1 с |
| «Удар» зумом | `S.camFx(t) → { fov: 1-0.12e, shake }` | хиты/стингеры (не на CCTV-планах) |
| Свечение | `bloom` 0.15–0.5 (из пресета) | неон, экраны, лампы, фонари (emissive ×2–3) |
| Температура / насыщенность | `temp` −1…1, `sat` | задаёт пресет настроения; руками — только для особых вставок |
| «Пол» темноты | `lift: [r,g,b]` | тёмно-синие тени, кадр никогда не 100% чёрный |

Атмосфера (сцены): `createDust(THREE, box, n)` — пыль в зале (`update(t, opacity)`), `createLightCones(THREE, [[x,y,z]…])` —
конусы под лампами (только когда лампы горят; днём выключать), `createRain(THREE, box, n)` — штрихи дождя снаружи (видны в окнах).
Инфографика HTML-слоями: SVG-схема локации с точками персонажей из `ch.group.position` (трекер угрозы),
карточка правила со штампом «ВЫПОЛНЕНО ✓ / НАРУШЕНО ✗» (звук `stamp`), цветные слова в субтитрах (`S.colorSubs`: опасность — красным, числа/деньги — жёлтым).
Звуки к эффектам в `tools/audio.py`: `thunder`, `thunder_far`, `glitch`, `static`, `stamp`, `cctv`; подложка `rain`.

### 7.3 Проверка — контактные листы
Рендерь пачки стоп-кадров 960×540 jpeg по 10–16 моментов (4 параллельно) и склеивай в один лист:
`tools/stills.sh <project> <scratch> 12 30 45.5 …` → `<scratch>/sheet.jpg`, смотри Read'ом. Пройди **весь** ролик с шагом 4–6 с. Типичные дефекты и лечение:
| Дефект | Причина → решение |
|---|---|
| Огромное пятно цвета / «пустой» кадр | камера внутри персонажа, полки, стойки, вывески → считай габариты (рост ≈ 5.4×height, плечи ±1.5), отодвинь камеру или сдвинь персонажа в сторону |
| Лицо закрыто кассой/монитором/рукой | сдвинь камеру по X так, чтобы луч к лицу проходил мимо предмета; или подними камеру |
| Импост окна/двери посреди кадра | вычисли, где луч камера→цель пересекает плоскость окна, и отведи его от импостов |
| Пузырь реплики обрезан сверху | смотри выше головы (look.y + 1…1.5) и шире fov |
| «Раскрытие» видно заранее | спрячь деталь до момента (затемни `headMat`/`faceMat`, держи предмет вне кадра) |
| Персонаж утоплен/висит | проверь `rootPos.y` позы и высоту мебели (сиденье, кровать) |
| Надписи зеркальные | у плоской вывески видна изнанка → две метки спиной к спине |

### 7.4 Финальный рендер
```bash
node render.mjs index.html --cues cues.json && python3 tools/audio.py cues.json voice/narration.wav mix.wav
node render.mjs index.html --w 1920 --h 1080 --fps 24 --format jpeg --jobs 4 --crf 20 --preset medium \
     --audio mix.wav --out renders/<slug>.mp4      # фоном; без киношного стека ≈ 75–90 мин на 10 мин ролика, с ним ≈ 2.5–3 ч (2.2)
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,nb_frames -of compact renders/<slug>.mp4
```
`--jobs N` режет ролик на N кусков по кадрам, рендерит параллельно и склеивает без перекодирования.
Звук при муксе проходит лимитер (`AUDIO_LIMIT` в render.mjs): AAC иначе даёт выбросы true-peak до +2…+3 dBTP. Проверка громкости готового файла: `ffmpeg -nostats -i out.mp4 -vn -af loudnorm=print_format=summary -f null - 2>&1 | grep Input` → цель ≈ -15 LUFS, TP ≤ -1 dBTP.
После рендера вытащи кадры на стыках кусков (`ffmpeg -ss t -frames:v 1`) — склейка должна быть бесшовной.
Скорость swiftshader упирается в задержки, а не в ядра: 4 процесса дают ×3; jpeg быстрее png; тени — только активным лампам.
Тяжёлые файлы (`mix.wav`, `voice/narration.wav`, `renders/`) не коммить — см. `.gitignore`.

## Ограничения стиля

Это **оригинальные** блочные персонажи «в духе» R6: не добавляй логотипы и названия Roblox, официальные ассеты,
настоящие ники игроков и узнаваемых персонажей из чужих франшиз. Ники и принты — выдуманные.

## Типичные проблемы

| Симптом | Причина / решение |
|---|---|
| `Сцена не сообщила window.__ready` | Ошибка JS в сцене — смотри `[page error]` в выводе; или нет `three` и нет интернета → `npm i three` |
| Чёрный кадр | Камера внутри объекта или смотрит в пустоту — проверь `cameraKeys`, сними `--still` |
| Квадратики вместо эмодзи | Нет эмодзи-шрифта в системе → `fonts-noto-color-emoji` или убери эмодзи |
| Дёрганая анимация в видео | Где-то состояние копится между кадрами — переведи на функции от `t` |
| Персонаж спиной к камере | Персонаж смотрит в +Z; камера с +Z видит лицо. Разворот: `group.rotation.y` |
