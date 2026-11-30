# NEON APEX — Futuristic City 3D Car Racing Game

A client-side 3D car racing game built with **Three.js** and **TypeScript**, set in a futuristic neon metropolis. All race records and lap times are saved in browser `localStorage` with **no backend server or API**—the production build outputs a single self-contained `dist/index.html` file that runs directly in any modern browser.

---

## Features

- **3 Selectable Cars**:
  - **Valkyrie X1** — Balanced Cyber-Hypercar
  - **Apex Titan** — Heavy High-Velocity Interceptor
  - **Volt Phantom** — Agile Neo-Track Sprint
- **4 AI Bot Rivals with Distinct Personalities**:
  - **Blitz** (*Aggressive Charger*) — Late braking and inside overtaking dives
  - **Vanguard** (*Precision Tactician*) — Smooth racing-line consistency and clean braking
  - **Glitch** (*Erratic Wildcard*) — Lane weaving and unpredictable pace bursts
  - **Shadow** (*Slipstream Opportunist*) — Drafts behind cars ahead before slingshotting past
- **3 Difficulty Tiers**: **Easy**, **Medium**, and **Hard** (scaling AI pace, cornering skill, reaction speed, and player grip assist)
- **~8.7 km Futuristic City Circuit**: Closed-loop track calibrated for **2–3 minutes per lap**, featuring an elevated orbital overpass, cyber-tunnel arches, boost pads, and an instanced skyscraper skyline
- **Configurable Race Length**: **1 to 10 laps** (default **5 laps**)
- **Mobile & Multi-Touch Ready**: Responsive smartphone/tablet layout with `env(safe-area-inset-*)` support, WebGL pixel-ratio capping (`1.5x` on coarse pointers), and auto-detected on-screen multi-touch driving controls
- **Zero-Server Persistence**: Best 5-lap/race times, best lap times, wins, and top-10 race history per difficulty stored in `window.localStorage`

---

## Controls

### Desktop (Keyboard)

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerate |
| `S` / `↓` | Brake / Reverse |
| `A` / `←` and `D` / `→` | Steer |
| `Space` | Handbrake / Drift |
| `R` | Reset car to track centerline |
| `P` / `Esc` | Pause / Resume |

### Mobile & Tablet (Multi-Touch)
On touch devices (`@media (pointer: coarse)`), on-screen controls appear automatically (or can be toggled via **📱 Touch: AUTO / ON / OFF** in the main menu):
- **Bottom-left**: **◀** / **▶** steering buttons
- **Bottom-right (2×2 grid)**: **GAS**, **BRAKE**, **DRIFT**, and **↺** (Reset to track)

Supports simultaneous multi-touch input (steer with your left thumb while holding Gas or Drift with your right thumb).

---

## Code Structure

```text
├── index.html                  # App shell, HUD, garage overlay, and native <dialog> modals
├── package.json                # Scripts and dependencies (three, vite, vitest)
├── vite.config.ts              # Vite + vite-plugin-singlefile config for standalone dist/index.html
├── tsconfig.json               # Strict TypeScript configuration
├── src/
│   ├── main.ts                 # UI wiring, menu/HUD updates, and modal dialog handlers
│   ├── styles/main.css         # Dark futuristic HUD, glassmorphism panels, and modal styles
│   ├── config/
│   │   ├── cars.ts             # Car specs (top speed, acceleration, braking, handling, paint)
│   │   ├── bots.ts             # 4 AI bot profiles and personality parameters
│   │   └── difficulty.ts       # Easy / Medium / Hard multipliers and assists
│   ├── track/
│   │   └── CircuitTrack.ts     # ~8.7 km closed CatmullRomCurve3, 2,000 samples, boost pads, tunnels
│   ├── world/
│   │   ├── CityEnvironment.ts  # Road ribbon, gantry, streetlights, and InstancedMesh skyscrapers
│   │   └── CarMeshFactory.ts   # Procedural lofted 3D car bodies, glass canopy, and multi-spoke wheels
│   ├── physics/
│   │   └── CarPhysics.ts       # Fixed-timestep vehicle physics, slipstream, collisions, lap/sector tracking
│   ├── ai/
│   │   └── BotController.ts    # Lookahead spline steering, curvature braking, and personality logic
│   ├── game/
│   │   └── GameController.ts   # Three.js scene, PMREM environment, camera rig, game loop, minimap
│   ├── storage/
│   │   └── ScoreStorage.ts     # localStorage persistence (key: neon_apex_racing_v1)
│   └── audio/
│       └── WebAudioSynth.ts    # Procedural Web Audio engine hum, countdown beeps, and SFX
└── tests/
    └── game.test.ts            # Vitest unit & 1-lap simulation tests
```

---

## Key Architecture

1. **Track & Spatial Queries (`CircuitTrack`)**:
   - Uses a closed `THREE.CatmullRomCurve3` scaled to `~8,700 m` and precomputes `2,000` evenly-spaced samples (`position`, `tangent`, `right`, `up`, `curvature`).
   - `projectPosition()` uses a local search window around the car's last known sample index (with global fallback) for fast lateral offset, elevation, and sector calculations.
2. **Fixed-Timestep Physics & Lap Validation (`CarPhysics`)**:
   - `GameController` steps physics on a `1/60s` fixed-timestep accumulator so handling and lap timing remain consistent across display refresh rates.
   - Sequential **8-sector** checkpoint tracking prevents shortcutting and records accurate lap splits, best lap, and race standings.
3. **Personality-Driven Bot AI (`BotController`)**:
   - Scans upcoming track curvature to compute safe cornering speeds and adjusts lookahead steering, lateral lane targets, slipstream drafting, and overtaking maneuvers per bot personality.
4. **3D Rendering & Reflections (`GameController` + `CarMeshFactory` + `CityEnvironment`)**:
   - Generates a procedural `RoomEnvironment` map via `THREE.PMREMGenerator` so `MeshPhysicalMaterial` automotive clearcoat paint and glass canopies render with realistic reflections.
   - Uses `THREE.InstancedMesh` for skyscrapers, streetlights, overpass pillars, and tunnel arches to keep frame rates smooth across the 8.7 km city.
5. **Single-File Zero-Server Build**:
   - `vite-plugin-singlefile` inlines all JS and CSS into `dist/index.html`, allowing the game to run directly via `file://` or any static host.

---

## Local Development, Testing & Build

### Prerequisites
- Node.js (v18+ recommended) and npm

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```
Open the local URL printed by Vite (typically `http://localhost:5173/`).

### Run Automated Tests
```bash
npm test
```
Runs Vitest (`tests/game.test.ts`), verifying track length, car/bot/difficulty configs, 1-lap physics simulation timing (120s–180s), and `localStorage` record persistence.

### Build Standalone Single-File Bundle
```bash
npm run build
```
Type-checks with `tsc` and builds `dist/index.html`. You can open `dist/index.html` directly in your browser without running a web server.
