# BREACH PROTOCOL: BLACK LEDGER

Tactical CQB (Door Kickers-style) in the browser. TypeScript + Vite + Three.js, all assets procedural. English UI, desktop + touch.

`npm install && npm run dev` · `npm run build` (typecheck + bundle to `dist/`, ready to zip for CrazyGames).

**Controls** — Desktop: click operator / floor, drag from operator to aim, RMB-click to aim, RMB/MMB-drag or WASD pan, wheel zoom, `1`/`2` select, `Tab` all, `E` breach, `Q` flashbang then click, `Space` plan/execute, `M` mute.
Mobile: tap operator/floor, drag from operator to aim, drag/pinch camera, HUD buttons.

CrazyGames: `src/sdk/crazygames.ts` (init, gameplayStart/Stop, happyTime, rewarded ad "Reinforce" on defeat). No-op outside the platform.
