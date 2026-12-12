# DEAD SECTOR // OUTBREAK

Isometric twin-stick horde shooter (Alien Shooter-style). TypeScript + Vite + Three.js, all assets procedural, English UI, desktop + touch.

`npm install && npm run dev` · `npm run build` → `dist/` (zip for CrazyGames).

- Mission 01 "SUB-LEVEL 04 // CONTAINMENT BREACH": 120×120 facility, 5 sectors behind blast doors (kill quota opens the next), extraction elevator, 3 secret rooms behind cracked walls.
- Weapons: dual pistols (∞), assault rifle, pump shotgun (map pickups). Drops: cash, medkits, ammo, armor (magnet pull).
- Desktop: WASD, mouse aim, LMB fire, 1/2/3 or wheel, P pause, M mute. Touch: left stick move, right stick aim + auto-fire.
- CrazyGames: `src/sdk/crazygames.ts` (gameplayStart/Stop, happyTime, rewarded-ad revive).

## Models (all real rigged .glb, skeletal animation via AnimationMixer)
- `public/models/marine.glb` — three.js examples `Soldier.glb` (Mixamo "Vanguard", Idle/Walk/Run); upper body re-aimed per frame, rifle/laser/flashlight/muzzle flash attached.
- `public/models/mutant.glb` — Quaternius *Ultimate Space Kit* `Enemy_Large` (CC0; Idle/Walk/Run/Punch/Death/HitReact) — Stalker (dark green) and Brute (1.45×, dark red).
- `public/models/zombie.glb` — Quaternius *Ultimate Space Kit* `Enemy_Small` (CC0; Flying_Idle/Fast_Flying/Headbutt/Death) — floating acid Spitter.
- Enemies are cloned with `SkeletonUtils.clone`, pooled, and far ones animate at a reduced rate.
