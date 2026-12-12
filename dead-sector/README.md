# DEAD SECTOR // OUTBREAK

Isometric twin-stick horde shooter (Alien Shooter-style). TypeScript + Vite + Three.js, all assets procedural, English UI, desktop + touch.

`npm install && npm run dev` · `npm run build` → `dist/` (zip for CrazyGames).

- Mission 01 "SUB-LEVEL 04 // CONTAINMENT BREACH": 120×120 facility, 5 sectors behind blast doors (kill quota opens the next), extraction elevator, 3 secret rooms behind cracked walls.
- Weapons: dual pistols (∞), assault rifle, pump shotgun (map pickups). Drops: cash, medkits, ammo, armor (magnet pull).
- Desktop: WASD, mouse aim, LMB fire, 1/2/3 or wheel, P pause, M mute. Touch: left stick move, right stick aim + auto-fire.
- CrazyGames: `src/sdk/crazygames.ts` (gameplayStart/Stop, happyTime, rewarded-ad revive).

## Models
- Player: `public/models/Soldier.glb` (three.js examples repo; Mixamo "Vanguard" character with Idle/Walk/Run) — loaded via GLTFLoader + AnimationMixer, upper body re-aimed procedurally; falls back to a sculpted procedural marine if the file fails to load.
- Mutants (Stalker / Spitter / Brute), weapons, crates, bio-tanks, terminal, pipes: procedural, instanced (100+ enemies at 60 FPS).
