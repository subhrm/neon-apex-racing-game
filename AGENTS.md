# AGENTS.md — NEON APEX Racing Game

## Project Overview
Client-side 3D car racing game built with **Three.js**, **TypeScript**, and **Vite** (`vite-plugin-singlefile`). Everything runs in the browser with **zero backend server or API**, and all scores are persisted in `window.localStorage`.

## Essential Commands
- `npm install` — Install dependencies
- `npm run dev` — Start local Vite dev server
- `npm test` — Run Vitest unit & lap-simulation tests (`tests/game.test.ts`)
- `npm run build` — Run `tsc && vite build`, outputting standalone `dist/index.html`

Always run `npm test` and `npm run build` after making code changes to verify TypeScript types, physics/AI invariants, and single-file bundling.

## Architecture & Invariants

### 1. Zero-Server Single-File Build
- `vite.config.ts` uses `viteSingleFile()` so `dist/index.html` is completely self-contained and opens directly via `file://`.
- Never introduce backend API calls, external runtime asset fetches, or server-only dependencies.

### 2. Circuit & Lap Time Calibration
- `src/track/CircuitTrack.ts` defines a closed `CatmullRomCurve3` scaled to `~8,700 m` (`8,200–9,200 m` invariant tested in `tests/game.test.ts`) so a competitive lap takes **2 to 3 minutes (120–180 s)**.
- Do not change track scale or car top speeds without re-verifying the 1-lap simulation test in `tests/game.test.ts`.
- `CarPhysics.ts` uses **8 sequential sectors** (`sectorCount = 8`) to prevent shortcutting and validate lap completion.

### 3. Cars, Bots & Difficulty
- **3 Player Cars** (`src/config/cars.ts`): `valkyrie`, `titan`, `phantom`.
- **4 Bot Personalities** (`src/config/bots.ts`): `Blitz` (aggressive), `Vanguard` (cautious), `Glitch` (erratic), `Shadow` (opportunist).
- **3 Difficulty Tiers** (`src/config/difficulty.ts`): `easy`, `medium`, `hard` (must preserve `easy < medium < hard` AI pace ordering).
- **Configurable Laps** (`src/game/GameController.ts`): `MIN_LAPS = 1`, `MAX_LAPS = 10`, `DEFAULT_LAPS = 5`.

### 4. 3D Rendering & Materials
- `src/world/CarMeshFactory.ts` builds lofted 3D car bodies using `MeshPhysicalMaterial` (`clearcoat: 1.0`, `metalness: 0.45`).
- `src/game/GameController.ts` provides a `RoomEnvironment` map via `THREE.PMREMGenerator` on `scene.environment`—do not remove this, or metallic car paint will render nearly black.
- `src/world/CityEnvironment.ts` uses `THREE.InstancedMesh` for skyscrapers, streetlights, overpass pillars, and tunnel arches; keep city geometry instanced for 60 FPS performance.

### 5. UI, Modals & LocalStorage
- `index.html` and `src/main.ts` use native `<dialog>` elements opened with `showModal()` for Leaderboard, Pause, and Results dialogs. Always reset `dialog.returnValue = ''` on `close`.
- `src/storage/ScoreStorage.ts` stores records under `localStorage` key `neon_apex_racing_v1` with safe JSON parsing and fallback recovery. Keep schema changes backward-compatible.
