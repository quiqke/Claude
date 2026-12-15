---
name: cinecode
description: Базовый 3D-шаблон на React Three Fiber + drei + @react-three/postprocessing + Remotion для блочных (Roblox-like R6) мультиков. Стиль по умолчанию — «Vibrant Roblox Style»: яркий, сочный, высококонтрастный YouTube-визуал (ACES ×1.4, hemisphere + тёплый ключ, Face Fill + цветной Rim на каждом герое, палитра Gold/Red/Sky Blue/Neon Green, пластик 0.4, мягкий AO, bloom только на неоне, заголовки Rubik 900 с градиентом, бейджи Montserrat, субтитры с цветными словами, пружины и дыхание). Тёмный NOIR — по запросу. Используй, когда просят сделать Roblox-мультфильм / 3D-ролик на R3F или Remotion, «киношную графику», «яркий роблокс-стиль», обновить «базовый 3D-шаблон» или упоминают cinecode.
---

# cinecode — R3F + Remotion, стиль «Vibrant Roblox Style» по умолчанию

Шаблон: `template/` (скопируй в новый проект целиком). Всё, что ниже, уже встроено — новые сцены собираются
из готовых компонентов, а не пишутся с нуля. **Каждая новая сцена по умолчанию в стиле Vibrant**; тёмный
«кино-нуар» (`style="noir"`) — только если пользователь прямо просит мрачный стиль.

> Есть и второй пайплайн: скилл **roblox-cartoon** (чистый Three.js + Playwright, `render.mjs`) — им сделаны длинные
> ролики под озвучку (10+ мин, параллельный рендер кусками, звук из `audio.py`). Правила визуала у обоих одинаковые;
> таблица соответствий R3F ↔ Three.js — в `roblox-cartoon/SKILL.md`, раздел «Кино-стек».

## Стиль: Vibrant Roblox Style (по умолчанию)

Яркий, сочный, высококонтрастный стилизованный 3D для YouTube: должен читаться на экране смартфона,
без «грязных» серых и провалов в чёрный. Все числа живут в одном месте — `template/src/cinematic/style.ts`
(`VIBRANT`, `PALETTE`); компоненты шаблона берут их оттуда, в сценах значения не дублировать.

### 1. Освещение и цветокоррекция
- Тон-маппинг **ACES Filmic**, экспозиция **1.35–1.45** (в пресете 1.4). Экспозиция и ACES делаются в пост-обработке
  (`ExposureEffect` → `ToneMapping`), поэтому у `ThreeCanvas` всегда `gl={{ toneMapping: THREE.NoToneMapping }}`.
- Базовый заполняющий: `<hemisphereLight args={['#87CEEB', '#FFE4B5', 1.3]} />` — небо голубое, «земля» тёплая,
  тени никогда не уходят в чёрный.
- Ключевой: тёплый `directionalLight` `#FFF0D6` (1.7) с мягкими тенями (`<SoftShadows>` = `CinematicShadows`).
  Готово одним компонентом: `<CinematicLights night target shadowBox />` (hemi + ключ с тенями + фон сцены, туман снимает).
- **Ночь** — не темнота, а цвет: фон глубокий синий/индиго (`background.night`), холодная среда + тёплое золото на
  персонажах (лампы, вывески, окна). На каждом герое **обязательно** мягкий фронтальный **Face Fill** и цветной
  **Rim** (контровой) — `<HeroLights heads={[[x, 4.7, z], …]} camera={camPos} rimColor? />`
  (голова R6 ≈ y 4.7 при scale 1; передавай ту же позицию камеры, что в кадре — свет ставится относительно неё;
  в опасности — `rimColor="#ff5a7a"`).

### 2. Палитра и материалы
| Роль | Цвет | Где |
|---|---|---|
| Fiery Gold | `#FFC814` | заголовки, награды, ключевые слова субтитров, тёплые акценты |
| Action Red | `#E62E2D` | опасность, слова-угрозы, бейджи правил |
| Bright Sky Blue | `#2D9CDB` | холодные акценты, рамки, рубашка героя по умолчанию |
| Neon Badge Green | `#2EE64B` | бейджи, счётчики, «успех» |
| Outline Ink | `#1A1A22` | все обводки и «чёрный» — чистый `#000` не используем |

Фоны и поверхности — глубокие цветные (`indigo #2B2F7A`, `emerald #17765A`, `burgundy #7A2230`, `warmWood #B0642C`,
`cream #F4ECDC`), **никаких серых бетонов и чёрных стен**.
- Геометрия — `<RoundedBox radius={0.04} smoothness={4}>` (голова 0.12): блики на гранях, блочный, но «дорогой» вид.
- Пластик — `<Plastic>`: **roughness 0.35–0.45 (0.4), metalness 0.05**, лёгкий clearcoat 0.5.
- Лица — 2D-эмоции на canvas-текстуре (`BlockyRig emotions`: neutral/happy/scared/surprised/angry/grin).
- Вывески, меню, табло — `useCanvasTexture()` (см. «Текст на 3D-объектах»), неон — `emissive` + текстура букв.

### 3. Пост-обработка (`<CinematicEffects director style="vibrant" />`, значения из пресета)
`N8AO intensity 0.4, aoRadius 0.35` (мягко, без грязи в стыках) → `DepthOfField` (только по director.json) →
`Bloom mipmapBlur luminanceThreshold 1.8 intensity 0.3` (светятся **только** неон, лампы, экраны — `Glow`
с `emissiveIntensity > 1.8`) → `ChromaticAberration` (глитчи) → экспозиция 1.4 → `ToneMapping ACES_FILMIC` →
`HueSaturation saturation 0.18` → `BrightnessContrast brightness 0.05, contrast 0.08` → `Vignette 0.15`
(или `vignette: 0` — выкл.). В Vibrant виньетка постоянная, настроение (`moods`) её не утяжеляет.

### 4. Типографика, HUD и субтитры (`template/src/hud/Hud.tsx`)
Шрифты — `@fontsource/rubik` (900) и `@fontsource/montserrat` (700), импортируются в `Hud.tsx`, сеть не нужна.
- **Заголовки** — `<Title text sub from to y size />`: Rubik 900, заливка-градиент жёлтый → оранжевый
  (`#FFC814 → #FF7A1A`), толстая обводка Outline Ink и тень; появление `popIn` (пружина: масштаб + лёгкий поворот).
- **UI-бейджи и счётчики** — `<Badge label value color from to x y anchor />`: Montserrat 700, неоновая рамка и
  свечение цвета бейджа (`neonGreen` — счётчики, `actionRed` — правила/угрозы).
- **Субтитры** — `<Subtitles cues={[{from, to, text}]} />`: крупный белый Rubik 900 с толстой чёрной обводкой,
  низ блока ровно **15 %** от нижнего края (безопасная зона мобильных плееров). В тексте `*слово*` → золото
  со свечением (ключевое), `!слово!` → красный (опасность).

### 5. Анимация (Juice)
- Камера, повороты головы, появление HUD — пружины Remotion (`spring`, `springKeys`, `popIn`, `SPRING.camera|head|pop`),
  а не линейный `interpolate`. План камеры = пружина от позиции `a` к `b` (см. `useShot()` в `VibrantDemo.tsx`).
- Персонаж никогда не стоит статуей: `BlockyRig` всегда дышит (торс ±1.8 %, плечи, руки, кивок), `breath={1.6–1.8}` —
  страх/после бега; `walk={0…1.4}` — шаг/бег (ноги и руки маятником + подскок); `seed` — разная фаза дыхания.
- Эмоции меняются с «попом» головы; испуг = эмоция + толчок камеры + красный rim + короткий глитч и вспышка.

## Стек (зафиксирован, проверен рендером)

| Пакет | Версия | Зачем |
|---|---|---|
| `remotion`, `@remotion/cli`, `@remotion/three` | 4.0.550 | композиции, кадр → `useCurrentFrame()`, `<ThreeCanvas>`, рендер в mp4 |
| `three` | 0.170 | движок |
| `@react-three/fiber` | 9.x | React-рендерер для three (нужен ≥ 9.7 для postprocessing 3) |
| `@react-three/drei` | 10.x | `RoundedBox`, `SoftShadows`, `Environment`/`Lightformer`, `MeshReflectorMaterial`, `PerspectiveCamera` |
| `@react-three/postprocessing` + `postprocessing` | 3.x + 6.x | `EffectComposer`, `N8AO`, `Bloom`, `ToneMapping`, `HueSaturation`, `BrightnessContrast`, `Vignette`, `ChromaticAberration`, `DepthOfField` |
| `@fontsource/rubik`, `@fontsource/montserrat` | 5.x | шрифты заголовков/субтитров и UI, офлайн |
| `react`, `react-dom` | 19 | |

```bash
cd template && npm install
npm run still          # кадр 380 VibrantDemo → out/still.jpg — проверка WebGL/headless
npm run still:noir     # кадр 60 RobloxScene (пресет NOIR)
npm run render         # 30-секундный VibrantDemo → out/vibrant-demo.mp4
npm run render:chunks  # то же, но 4 параллельных процесса по 225 кадров + склейка (в облаке в ~3 раза быстрее)
npx remotion studio src/index.ts
```

**Headless-браузер.** В облачном контейнере: `--browser-executable=/opt/pw-browsers/chromium_headless_shell --gl=swiftshader`
(уже в скриптах). На своей машине `--browser-executable` не нужен (Remotion скачает Chrome Headless Shell сам);
с GPU можно `--gl=angle`. `remotion.config.ts`: swiftshader, jpeg-кадры.

## Структура шаблона

```
template/src/
  index.ts, Root.tsx              — композиции: VibrantDemo (30 с, 900 кадров) и RobloxScene (NOIR, 5 с), 1920×1080, 30 fps
  director.json                   — трек настроения, глитчи, DOF крупных планов (в кадрах)
  cinematic/style.ts              — PALETTE, VIBRANT (по умолчанию), NOIR, STYLES, DEFAULT_STYLE
  cinematic/CinematicEffects.tsx  — <CinematicEffects director style quality /> — вся пост-обработка
  cinematic/CinematicWorld.tsx    — CinematicLights, HeroLights, CinematicShadows, CinematicEnvironment, CinematicFog,
                                    LightCone, DustSparkles, Precipitation
  cinematic/materials.tsx         — Plastic, Glass, Wet, Wall, Cardboard, Metal, Glow, ReflectiveFloor (map — для плитки)
  cinematic/labels.ts             — useFontsReady(), useCanvasTexture() — текст на 3D-объектах
  cinematic/director.ts           — MOODS, moodAt(), glitchAt(), dofAt()
  cinematic/springs.ts            — SPRING (head/pop/camera), springKeys(), popIn()
  rig/BlockyRig.tsx               — R6-персонаж: RoundedBox, пластик Vibrant, дыхание, шаг, взгляд/эмоции на пружинах
  hud/Hud.tsx                     — Title, Badge, Subtitles
  scenes/VibrantDemo.tsx          — ЭТАЛОН стиля: «Night Diner», 30 с, 4 сцены, планы камеры по кадрам
  scenes/RobloxScene.tsx          — пример пресета NOIR
```

## Правила сборки сцены

1. **Скелет кадра** (копируй из `VibrantDemo.tsx`):
   ```tsx
   const fontsReady = useFontsReady();               // до монтирования Canvas — шрифты для canvas-текстур
   <AbsoluteFill style={{ background: PALETTE.nightBlue }}>
     {fontsReady && <ThreeCanvas width={width} height={height} shadows gl={{ toneMapping: THREE.NoToneMapping, antialias: false, preserveDrawingBuffer: true }}>
       <PerspectiveCamera makeDefault position={pos} fov={34} ref={c => c?.lookAt(...look)} />
       <CinematicShadows /><CinematicEnvironment preset="city" environmentIntensity={VIBRANT.env.intensity} />
       <CinematicLights night target={[x, 2, z]} />
       <HeroLights heads={[[hx, 4.7, hz]]} camera={pos} />
       {/* декорации, персонажи */}
       <CinematicEffects director={D} quality="final" />   {/* последним */}
     </ThreeCanvas>}
     <Title … /> <Badge … /> <Subtitles cues={CUES} />
   </AbsoluteFill>
   ```
2. **Несколько локаций в одном ролике** — разнеси их по X (интерьер на `x = 100`) и монтируй только текущую
   (`sh.set === 'in' ? <Interior/> : <Exterior/>`); склейки — жёсткие смены плана, внутри плана — пружина.
3. **Свет локаций** — практические источники (фонари, подвесные лампы) = `pointLight` тёплого цвета + `Glow`-шар +
   `<LightCone>`; окна и двери — `emissive` 0.5–0.7 (не больше, иначе пересвет в белое после ×1.4).
4. **Мигание света** в «страшный» момент — не ниже 0.35 от нормы: темнее, но без провала в чёрный.

### Текст на 3D-объектах
При рендере `@remotion/three` рисует кадр один раз (`frameloop="never"`), текстуру нельзя «дорисовать» потом —
получится чёрная вывеска. Поэтому: `useFontsReady()` в корне композиции (delayRender до загрузки шрифтов), Canvas
монтируется только после этого, а `useCanvasTexture(w, h, (g, w, h) => { … })` рисует синхронно.

### Детерминизм — главное правило Remotion + R3F
При рендере `@remotion/three` ставит `frameloop="never"` и вызывает `advance(performance.now())` —
**время `useFrame`/`clock` реальное, а не кадровое**. Поэтому:
- всё анимированное считается из `useCurrentFrame()` / `frame / fps` (так сделаны DustSparkles, Precipitation, дыхание, шаг, неон);
- drei `<Sparkles>`, `<Float>`, `<Cloud>` и прочее, что крутится от clock, в рендер не брать;
- никаких `Math.random()` в рендере — только сиды/хеши.

### Окружение и воздух
- `<CinematicEnvironment preset environmentIntensity>` — по умолчанию `offline`: окружение из `Lightformer`'ов
  (HDR-preset'ы drei качаются с CDN). Vibrant: `city`/`studio`, интенсивность 0.7.
- Туман в Vibrant выключен (`fog: null`); `<CinematicFog>` — только для NOIR или явно «туманной» сцены, и лёгкий.
- `<DustSparkles>` — пыль/звёзды; `<Precipitation kind="rain"|"snow">` — дождь/снег на InstancedMesh.
- Полы — `<ReflectiveFloor>` (`MeshReflectorMaterial`), плитка — `map={checkerTexture}`.

### Контроль перед сдачей
`remotion still … --frame=N` на 4–8 ключевых кадрах (по одному на план), склеить в контактный лист и проверить:
нет чёрных провалов и пересвета в белое, лица читаются (Face Fill + Rim есть), светятся только неон/лампы,
вывески не чёрные, субтитры не налезают на лица, голова героя не закрывает собеседника в OTS.
Потом `npm run render:chunks` (`scripts/render-chunks.sh Композиция кадров процессов выход`): на CPU/swiftshader у браузера
один GPU-процесс, поэтому `--concurrency` почти не ускоряет — быстрее несколько независимых процессов `--frames=a-b` + ffmpeg concat.

**Проверено:** `VibrantDemo` — 900 кадров 1920×1080 рендерятся без ошибок WebGL (swiftshader, 4 процесса × 225 кадров);
кадры 40/170/280/380/470/640/730/850 — в `examples/vibrant-frames.jpg`. Один и тот же кадр дважды → побайтно одинаковый
(детерминизм). `RobloxScene` (NOIR) — кадры 5/60/122 в `examples/test-frames.jpg`.

## Пресет NOIR (по запросу)
`style="noir"` в `<CinematicEffects>`/`<CinematicLights>`/`<HeroLights>`/`<Title>`/`<Subtitles>`: экспозиция 1.0, тусклый hemi,
туман 0.03, AO 1.5, bloom с порога 1, виньетка 0.6 (+ настроение из director.json). Пример — `RobloxScene.tsx`.

## Оригинальность
Персонажи — собственный блочный риг (цвета не повторяют чужих аватаров); без логотипов, официальных
ассетов и названий брендов, реальных ников и персонажей франшиз.
