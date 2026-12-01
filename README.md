# MICHI 道 — Traffic Behaviour Research Simulator

A browser-based 3-D driving simulator for traffic-psychology research and road-safety
education, set in a fictional Japanese urban neighbourhood (left-hand traffic,
right-hand-drive vehicle). Original, independent project.

**Status: Phase 1 — functional 3-D MVP.** No back end yet; data stays in the browser tab.

## Quick start

Requirements: Node.js ≥ 20 (developed on Node 26 / npm 11), a WebGL2 browser
(Chrome, Edge, Firefox or Safari, current versions).

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and choose **Start practice drive**.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm test` | Unit/integration tests (Vitest, headless — no browser needed) |
| `npm run typecheck` | TypeScript type check |
| `npm run build` | Production build into `frontend/dist` |
| `npm run preview` | Serve the production build locally |

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake; hold at a standstill to engage reverse |
| A / ← · D / → | Steer left / right |
| Space | Handbrake |
| R | Reset vehicle to the nearest lane |
| C | Cycle camera: chase → driver's eye (RHD) → overhead |
| Esc / P | Pause (the pause button on screen does the same) |
| F3 | Debug overlay (FPS, position, recent events) |

## What Phase 1 contains

- **Map** — "Sakuragaoka", 420 × 340 m, built from data (`maps/japaneseUrban.ts`) by a
  reusable road-network module: 4-lane arterial (50 km/h), 2-lane ring road forming an
  880 m loop (40 km/h), residential Zone-30 street (30 km/h), a signalised four-way
  intersection, four stop-controlled T-junctions, zebra crossings (signalised and
  mid-block with advance ◇ markings), stop lines, 止まれ road text, lane-use arrows,
  painted speed numerals, speed-limit / stop / crossing signs.
- **Japanese street dressing** — procedurally placed (seeded) houses with gable roofs,
  apartment blocks with balconies, offices and shops with signage; the fictional
  *HIKARI MART* convenience store with car park; coin-parking lot; vending machines;
  utility poles with overhead cables and street lamps; streetlights; white pedestrian
  guard fences; bus stop; bicycle parking; street and garden trees; a park.
  All assets are procedural (code-generated geometry and canvas textures): no third-party
  models or images.
- **Vehicle** — right-hand-drive compact hatchback with a dynamic bicycle model, speed-
  sensitive steering, load transfer, tyre saturation, rolling resistance, aero drag,
  engine braking, automatic D/R, handbrake, suspension pitch/roll/heave, wheel spin,
  kerb climbing, collision response with damage indicator.
- **Traffic signals** — fixed-time controller (green/yellow/all-red per phase group),
  Japanese horizontal signal heads (green–yellow–red, left to right).
- **Cameras** — chase, driver's eye at the right-hand seat, overhead debug.
- **Instrumentation (in-browser)** — 120 Hz fixed-step simulation, 20 Hz telemetry,
  immediate behavioural events (collisions, red-light violations, entering on yellow,
  stopping at red with wait time, stop-sign compliance/violation, speeding episodes,
  hard braking, sudden acceleration, off-road, wrong-side, lane changes). End-of-session
  summary with CSV/JSON download.
- **UI** — landing page, documentation page, pre-drive briefing, HUD, pause menu,
  session summary, graphics quality presets (low / medium / high).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture, coordinate system,
physics, telemetry design and known limitations.
