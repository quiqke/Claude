---
name: cinecode
description: Базовый 3D-шаблон на React Three Fiber + drei + @react-three/postprocessing + Remotion для блочных (Roblox-like R6) мультиков с киношной графикой по умолчанию — AO, bloom, ACES, виньетка по настроению, глитчи и DOF из director.json, RoundedBox + PBR, мягкие тени, окружение, туман, конусы света, пыль, дождь/снег, пружинная анимация и дыхание персонажа. Используй, когда просят сделать Roblox-мультфильм / 3D-ролик на R3F или Remotion, «киношную графику», обновить «базовый 3D-шаблон» или упоминают cinecode.
---

# cinecode — R3F + Remotion, киношная графика по умолчанию

Шаблон: `template/` (скопируй в новый проект целиком). Всё, что ниже, уже встроено — новые сцены собираются
из готовых компонентов, а не пишутся с нуля.

> Есть и второй пайплайн: скилл **roblox-cartoon** (чистый Three.js + Playwright, `render.mjs`) — им сделаны длинные
> ролики под озвучку (10+ мин, параллельный рендер кусками, звук из `audio.py`). Правила визуала у обоих одинаковые;
> таблица соответствий R3F ↔ Three.js — в `roblox-cartoon/SKILL.md`, раздел «Кино-стек».

## Стек (зафиксирован, проверен рендером)

| Пакет | Версия | Зачем |
|---|---|---|
| `remotion`, `@remotion/cli`, `@remotion/three` | 4.0.550 | композиции, кадр → `useCurrentFrame()`, `<ThreeCanvas>`, рендер в mp4 |
| `three` | 0.170 | движок |
| `@react-three/fiber` | 9.x | React-рендерер для three (нужен ≥ 9.7 для postprocessing 3) |
| `@react-three/drei` | 10.x | `RoundedBox`, `SoftShadows`, `Environment`/`Lightformer`, `MeshReflectorMaterial`, `PerspectiveCamera` |
| `@react-three/postprocessing` + `postprocessing` | 3.x + 6.x | `EffectComposer`, `N8AO`, `Bloom`, `ToneMapping`, `Vignette`, `ChromaticAberration`, `DepthOfField` |
| `react`, `react-dom` | 19 | |

```bash
cd template && npm install          # всё из package.json (если ставишь с нуля:
# npm i remotion @remotion/cli @remotion/three three@0.170 @react-three/fiber@9 @react-three/drei @react-three/postprocessing postprocessing react@19 react-dom@19)
npm run still                       # один кадр (frame 60) → out/still.png — проверка WebGL/headless
npx remotion render src/index.ts RobloxScene out/video.mp4 --gl=swiftshader
npx remotion studio src/index.ts    # превью в браузере
```

**Headless-браузер.** В облачном контейнере Remotion берёт предустановленный Chromium:
`--browser-executable=/opt/pw-browsers/chromium_headless_shell --gl=swiftshader` (так в `npm run still`).
На своей машине флаг `--browser-executable` не нужен (Remotion скачает Chrome Headless Shell сам);
с GPU можно `--gl=angle`. `remotion.config.ts`: swiftshader, jpeg-кадры, concurrency 1.

**Проверено:** `remotion still` кадров 5/60/122 и `remotion render --frames=0-11` (1920×1080) — без ошибок WebGL;
один и тот же кадр дважды → побайтно одинаковый PNG (детерминизм). Кадр 1920×1080 на CPU (swiftshader) — несколько секунд (+ ~15 с на сборку бандла при первом запуске).

## Структура шаблона

```
template/src/
  index.ts, Root.tsx              — регистрация композиции RobloxScene (1920×1080, 30 fps)
  director.json                   — трек настроения, глитчи, DOF крупных планов (в кадрах)
  cinematic/CinematicEffects.tsx  — <CinematicEffects director quality /> — вся пост-обработка
  cinematic/CinematicWorld.tsx    — CinematicShadows, CinematicEnvironment, CinematicFog, LightCone, DustSparkles, Precipitation
  cinematic/materials.tsx         — Plastic, Glass, Wet, Wall, Cardboard, Metal, Glow, ReflectiveFloor
  cinematic/director.ts           — MOODS, moodAt(), glitchAt(), dofAt()
  cinematic/springs.ts            — SPRING (head/pop/camera), springKeys(), popIn()
  rig/BlockyRig.tsx               — R6-персонаж: RoundedBox, PBR-пластик, дыхание, взгляд/эмоции на пружинах
  scenes/RobloxScene.tsx          — тестовая сцена: ночь, неон, лампа с конусом, мокрый пол, дождь, пыль
```

## Правила по умолчанию (каждая новая сцена)

### 1. Пост-обработка — только через `<CinematicEffects />`
Внутри `<ThreeCanvas>` последним элементом: `<CinematicEffects director={D} quality="final" />`. Он собирает
`<EffectComposer multisampling={4}>` с цепочкой:
- `<N8AO aoRadius={0.5} intensity={1.5} />` — мягкие тени в стыках, углах, между блоками персонажей (в `quality="draft"` выключен);
- `<Bloom mipmapBlur luminanceThreshold={1} intensity={0.8} />` (× сила bloom настроения) — светится **только** то,
  что ярче 1: неон, экраны, лампы, глаза → материал `<Glow>` (`emissiveIntensity > 1`, `toneMapped={false}`);
- `<ToneMapping mode={ToneMappingMode.ACES_FILMIC} />` — поэтому у Canvas `gl={{ toneMapping: THREE.NoToneMapping }}`
  (иначе тон-маппинг применится дважды);
- `<Vignette eskil={false} offset={0.2} darkness={…} />` — тёмность из настроения: calm 0.45 → tension 0.6 →
  climax 0.75 → dark 0.85 (`vignetteBoost` — добавка вручную);
- по director.json: `glitch` → короткая `<ChromaticAberration />` с резкой атакой; `dof` → `<DepthOfField worldFocusDistance … />`
  на крупных планах (фокус в мировых единицах = расстояние камера → лицо).

### 2. Геометрия и PBR
- Персонажи, мебель, ключевые пропсы — `<RoundedBox radius={0.04} smoothness={4}>`, не `<Box>`/`boxGeometry`
  (голова — радиус 0.12). Голые `planeGeometry` — только для стен/пола/табличек.
- Пластик персонажей — `<Plastic>` (MeshPhysicalMaterial, clearcoat 0.8, roughness 0.32); стекло — `<Glass>`;
  мокрое — `<Wet>` (clearcoat 1, roughness 0.15); металл — `<Metal>`; стены — `<Wall>` (roughness 0.9);
  картон — `<Cardboard>` (0.95).
- Полы (плитка, асфальт, лужи) — `<ReflectiveFloor>` = `MeshReflectorMaterial` с размытием `blur={[300,100]}`.

### 3. Свет, тени, воздух
- `<ThreeCanvas shadows>` + `<CinematicShadows />` (= `<SoftShadows size={25} samples={16} />`), ключевой свет — `castShadow`.
- `<CinematicEnvironment preset="night" environmentIntensity={0.2} />` — preset по времени суток
  (night / dawn / sunset / city / studio). По умолчанию `offline` — окружение собирается из `Lightformer`'ов
  внутри `<Environment frames={1}>`: не зависит от сети (HDR-preset'ы drei качаются с CDN) и детерминировано.
  `offline={false}` — настоящий HDR preset, если сеть есть.
- `<CinematicFog color={m.tint} density={m.fog} />` — FogExp2 из настроения; `<color attach="background">` того же цвета.
- `<LightCone position rotation length radius opacity />` — аддитивный объёмный конус для фонарей, ламп, фонариков
  (вершина в `position`, раструб вниз; ставь в ту же точку, что и spotLight).
- `<DustSparkles count={40} scale={10} size={1.5} speed={0.2} opacity={0.3} />` — пыль в воздухе;
  `<Precipitation kind="rain"|"snow" count area center />` — дождь/снег на InstancedMesh.

### 4. Детерминизм — главное правило Remotion + R3F
При рендере `@remotion/three` ставит `frameloop="never"` и вызывает `advance(performance.now())` —
**время `useFrame`/`clock` реальное, а не кадровое**. Поэтому:
- всё анимированное считается из `useCurrentFrame()` / `frame / fps` (так сделаны DustSparkles, Precipitation, дыхание, неон);
- drei `<Sparkles>`, `<Float>`, `<Cloud>` и прочее, что крутится от clock, в рендер не брать (или задавать им время из кадра);
- никаких `Math.random()` в рендере — только сиды/хеши.

### 5. «Живая» анимация (Juice)
- Повороты головы, смена эмоций, появление HUD, движения камеры — `spring()` Remotion, а не линейный `interpolate`:
  `springKeys(frame, fps, [{at, v}…], SPRING.head|pop|camera)` и `popIn(frame, fps, at)`.
- `BlockyRig` дышит всегда: торс масштабируется по Y на ±1.8%, плечи поднимаются, руки отходят, голова чуть кивает —
  синусоида от кадра; `breath={1.6}` — после бега/в страхе, `seed` — сдвиг фазы для разных персонажей.
- Эмоции: `emotions={[{at, e}]}` (neutral/happy/scared/surprised/angry/grin) с «попом» головы на смене;
  взгляд: `look={[{at, yaw, pitch}]}`; взмах: `wave={{from, to}}`.

### 6. Контроль перед сдачей
`npm run still` (или `remotion still … --frame=N`) на 3–5 ключевых кадрах: AO в стыках есть, светятся только
Glow-материалы, лица читаются, виньетка/туман соответствуют настроению, нет ошибок в логе. Для длинного ролика
рендерить кусками `--frames=a-b` параллельно и склеивать ffmpeg concat.

## Оригинальность
Персонажи — собственный блочный риг (цвета по умолчанию не повторяют чужих аватаров); без логотипов, официальных
ассетов и названий брендов, реальных ников и персонажей франшиз.

Пример проверочных кадров (5 / 60 / 122 — calm, DOF крупного плана, climax с глитчем): `examples/test-frames.jpg`.
