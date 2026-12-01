# MICHI 道 — Traffic Behaviour Research Simulator

A browser-based 3-D driving simulator for traffic-psychology research and road-safety
education, set in a fictional Japanese urban neighbourhood (left-hand traffic,
right-hand-drive vehicle). Original, independent project.

**Status: Phase 2 — traffic, pedestrians, Japanese rules, navigation, day/night & weather.** No back end yet; data stays in the browser tab.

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
| Q / E | Left / right indicator (self-cancels after a turn) |
| C | Cycle camera: chase → driver's eye (RHD) → overhead |
| M | Enlarge / shrink the map |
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

## What Phase 2 adds

- **AI traffic** — 8 / 16 / 26 cars (low / medium / high): compacts, kei cars, sedans and
  taxis following a lane graph with left-hand traffic. Intelligent Driver Model car-following,
  stopping for red (yellow-light stop/go decision), full stops at 止まれ with gap acceptance,
  right turns yielding to oncoming traffic, yielding to pedestrians, indicators and brake
  lights. Three explicit parameter profiles: conservative / normal / aggressive. Seeded.
- **Pedestrians** — 14 / 28 / 48 walkers on sidewalks who cross at zebra crossings; at the
  signalised junction they obey pedestrian signals (walk / flashing / don't walk), at
  mid-block crossings they wait for a gap. Umbrellas in the rain.
- **Japanese traffic rules & penalties** — violations scored with demerit points (違反点数)
  and fines (反則金) for ordinary cars: red light, 止まれ, failing to yield to pedestrians,
  wrong side / sidewalk driving, speeding tiers, following too closely, turning or changing
  lane without indicating, collisions. On-screen notices (can be hidden as an experimental
  manipulation), running total and licence-suspension warning at 6 points.
- **Navigation map** — minimap (heading-up / north-up, zoom, enlarge with M) showing roads,
  live signal states, stop lines, AI cars, pedestrians, your car, and a route to a chosen
  destination with turn-by-turn instructions.
- **Time of day & weather** — day, dusk, night × clear, rain, fog. At night street lamps,
  pole lamps, lit windows, lanterns, vending machines and headlights come on; rain adds
  falling rain, a wet road and **reduced tyre grip (μ × 0.72)**; fog shortens visibility.
- **Clearer signals** — larger lamps with glow halos and bloom (medium/high quality).
- **More Japan** — Shinto shrine with torii and stone lanterns, sakura trees, pedestrian
  footbridge (歩道橋), blue overhead guide signs (案内標識), curve mirrors at T-junctions,
  concrete-block walls, red post box, izakaya lanterns, manhole covers.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for architecture, coordinate system,
physics, telemetry design and known limitations.
