# Architecture (Phases 1–2)

## 1. Repository layout

```
frontend/
  src/
    app/                 App shell, router, global CSS
    pages/               Landing, Drive, Docs
    features/simulation/ React glue: Canvas, R3F scene bridge, HUD, overlays
    simulation/          Engine — NO React / DOM dependencies (except world/ and cameras/ rendering helpers)
      engine/            SimulationEngine: fixed-step loop, collisions, event emission
      maps/              Map data (MapDef) + RoadNetwork (derived geometry, lane queries)
      world/             Seeded layout generator (pure), Three.js scene builders, canvas textures
      vehicles/          Vehicle parameters, procedural car model
      physics/           Vehicle dynamics, 2-D collision (SAT + spatial hash)
      traffic-lights/    SignalController
      controls/          Keyboard adapter, input shaping
      cameras/           Camera rigs
      scenarios/         ScenarioConfig schema + free-drive scenario
      telemetry/         Recorder, event log, behaviour monitors, summary/CSV
    stores/              Zustand: UI snapshot (HUD), settings
    utils/               Math, seeded RNG, download
  tests/                 Vitest (headless engine tests)
backend/                 (Phase 3+, not yet created)
```

Dependency direction: `pages → features → simulation`. The engine (`SimulationEngine`,
`RoadNetwork`, `layout`, `physics`, `telemetry`, `traffic-lights`) imports neither React
nor Three.js, so every simulation behaviour is tested headless in Node. Rendering reads
engine state once per frame; React state is updated only at ~10 Hz for the HUD.

## 2. Coordinate system and units

- Three.js right-handed, **+Y up**, 1 unit = **1 m**. Ground plane = X/Z.
- **North = −Z, East = +X.** Overhead camera shows north up.
- Yaw ψ about +Y; forward = (sin ψ, cos ψ); ψ = 0 faces +Z (south), ψ = π/2 faces east.
- **Positive yaw rate / positive steer = left turn.** Vehicle body frame: x forward, y left.
- Left of a travel direction d = (d.z, −d.x). Left-hand traffic: vehicles travel on the
  left of the centreline; lanes are numbered from the kerb (lane 1 = kerb lane), as in Japan.
- SI internally (m, s, m/s, m/s², rad). km/h only for display and `_kmh` columns.
  Telemetry `heading_deg` is a compass heading (0 = north, 90 = east).

## 3. Map dimensions and road layout

Bounds x ∈ [−210, 210], z ∈ [−170, 170] (420 × 340 m).

| Element | Geometry | Limit |
| --- | --- | --- |
| Ring road (loop, 880 m) | x = ±150, z = ±110; 1 lane/dir × 3.0 m + 0.75 m shoulder; 2.5 m sidewalk | 40 km/h |
| Main road Sakura-dōri | z = 0, x ∈ [−150, 150]; 2 lanes/dir × 3.25 m + 0.75 m shoulder; 3.5 m sidewalk; yellow centre line | 50 km/h |
| Residential street | x = 0, z ∈ [−110, 110]; 1 lane/dir × 2.75 m | 30 km/h |
| Intersection C (0, 0) | Signalised; 24 s / 16 s green, 3 s yellow, 2 s all-red | |
| T-junctions N, S, W, E | 止まれ stop control on the terminating arm | |

Roads are data (`RoadDef` between intersection ids). `RoadNetwork` derives trimmed road
rectangles, intersection boxes, approaches/stop lines, crosswalks and city blocks;
`locate(p)` returns road / lane / side / speed limit for any point. Phase 1 limitation:
road segments must be axis-aligned.

## 4. Simulation loop

`SimulationEngine.advance(realDt)` accumulates real time (capped at 0.25 s/frame) and runs
fixed **120 Hz** steps. Each step: input shaping → vehicle dynamics → collision resolution
→ location lookup → behaviour monitors → telemetry sample (every 6th step = 20 Hz).
Rendering interpolates between the last two steps. The engine is deterministic for a
given scenario + input sequence (tested), and frame-rate independent (tested: 60 fps vs
30 fps produce identical state).

## 5. Vehicle physics

Planar **dynamic bicycle model** (body-frame vx, vy, yaw rate) with:
linear cornering stiffness saturating at the friction circle (μ·Fz) per axle; front-wheel
drive with power and traction limits; longitudinal load transfer; brake force capped by
μ·m·g; rolling resistance and aero drag; engine braking; handbrake that locks the rear
axle and cuts rear lateral grip. Below ~2–5 m/s the model blends into a **kinematic
bicycle model** to avoid the tyre-slip singularity at standstill. Steering is rate-limited
and speed-sensitive (max road-wheel angle ÷ (1 + v / 7 m/s)). Body pitch/roll/heave use
second-order spring–dampers driven by accelerations and kerb height.

Collisions: the body is an oriented box; static obstacles (buildings, poles, signs,
fences, vending machines, parked cars, walls) are boxes or circles in a spatial hash.
SAT contact → positional correction + impulse at the contact point (restitution 0.15,
Coulomb friction 0.4), which also produces realistic yaw on glancing impacts.

**Deviation from the stack brief:** Rapier was not used in Phase 1. The world is flat and
all contacts are vehicle-vs-static, so a small custom 2-D solver gives deterministic,
headless-testable behaviour with no WASM payload. Rapier remains the plan once
vehicle-vs-vehicle contact and non-flat terrain are needed (Phase 2+), behind the same
`resolveCollisions` boundary.

Parameters (`vehicles/params.ts`) are engineering estimates for a generic compact car —
**not validated** against a real vehicle.

## 6. Telemetry architecture (current and planned)

Current (Phase 1, in-browser):

- `TelemetryRecorder` — samples on simulation steps (never wall-clock), stable column set
  (`TELEMETRY_COLUMNS`), `drain()` hands unsent rows to a future uploader.
- `EventLog` — append-only events with `seq`, `sim_time_s`, `sim_step`, position, speed
  and a typed payload; also `drain()`-able.
- Monitors (`telemetry/monitors.ts`) are independent of rendering and configurable through
  `ScenarioConfig.thresholds`:
  - Stop-line crossing: front-bumper point crosses the stop-line plane in the inbound
    direction, within the inbound lanes, heading within 60°.
  - Stop compliance: speed ≤ 0.5 m/s within 10 m before the line.
  - Hard braking / sudden acceleration: |a_long| ≥ 4.0 / 3.0 m/s² for ≥ 0.3 s.
  - Speeding: > limit + tolerance for ≥ 1 s (episode start/end with max speed).
- Export: telemetry CSV, events CSV (payload flattened to `data_*` columns), metadata JSON
  (scenario, seeds, versions, units, coordinate system).

Planned (Phase 3): a `SessionPersistence` service that periodically `drain()`s both
buffers and POSTs batches (with sequence numbers for idempotency) to FastAPI; a local
IndexedDB queue covers offline periods and page reloads; the session is closed with a
final flush. Reaction-time measurement will be an event-scoped monitor: a scenario event
declares its trigger and its response criterion (e.g. brake ≥ 0.2 or |steer| ≥ 0.15
sustained 100 ms) and the monitor records onset, first qualifying response and outcome.

## 7. Performance

~360 buildings and ~250 props. Building walls/roofs are merged per material, repeated
props (poles, lights, trees, signs, vending machines, parked cars) are instanced, cables
are a single line-segment buffer, all textures are small canvases. Typical cost:
~300 draw calls including the shadow pass, ~130 k triangles. The shadow camera follows
the car (110 m square). Quality presets change shadows, shadow-map size, pixel ratio,
antialiasing and draw distance. The 3-D bundle is lazy-loaded (≈ 280 kB gzip).

Suggested minimum: integrated GPU from ~2018 (Intel UHD 620 / Apple M1), 8 GB RAM, current
Chrome/Edge/Safari/Firefox. Use **Low** on older laptops. Frame-rate on the target
hardware still needs to be measured (see limitations).

## 8. Phase 2 systems

**Lane graph (`traffic/LaneGraph.ts`).** Every road side × lane becomes a lane element from
box edge to box edge; every legal movement through an intersection becomes a connector
(straight line or quadratic Bézier). Left turns only from lane 1 into lane 1, right turns
only from the inner lane. Connector conflicts are geometric crossings or merges; priority
rules mark which conflicts a connector must yield to (stop-controlled arms yield to the
major road; right turns yield to conflicting straight/left movements).

**AI traffic (`traffic/TrafficSystem.ts`).** Kinematic motion along the path at the physics
rate (120 Hz, deterministic). Longitudinal control is the Intelligent Driver Model taking
the most restrictive of: vehicle ahead on the path, the participant's car if it lies on
the path, stop lines (red; yellow if the stop needs ≤ the profile's yellow-stop
deceleration; 止まれ until stopped for the profile's dwell and the junction is clear),
pedestrians on/at crosswalks, and intersection-entry blocking (occupied conflicts, yield
gaps, blocked exit). Profiles (`traffic/profiles.ts`) are explicit model parameters, not
psychological classifications. AI cars never leave their lane (no lane changes yet).

**Pedestrians (`pedestrians/PedestrianSystem.ts`).** Sidewalk centreline paths per block;
crosswalk ends are linked to those paths. Signalised crossings use pedestrian signals
derived from the vehicle controller (walk while the parallel group is green with > 6 s
remaining, flashing for the last 6 s). Unsignalised crossings use gap acceptance.

**Rules (`rules/`).** `PenaltySystem` maps behavioural events to the rule table
(`japaneseRules.ts`) and emits a `penalty` event referencing the source event's `seq`.
Speeding is assessed per episode from its maximum excess, with a configurable tolerance
(default 5 km/h). The table follows the published schedule for ordinary cars on general
roads and must be verified against current law before being presented as authoritative.

**New monitors.** Turns (heading change > 35° across an intersection; signalled if the
matching indicator was on at entry or within 3 s before), lane changes with indicator
check, following too closely (time headway < 1.0 s above 30 km/h for ≥ 3 s), pedestrian
encounters (≤ 30 m from a crossing with pedestrians; onset and minimum speed), failure to
yield (front bumper enters a crosswalk band at > 1 m/s while pedestrians are on it or
waiting at an unsignalised one) and pedestrian near misses (< 1.0 m clearance at > 2 m/s).

**Navigation (`navigation/Navigator.ts`).** Dijkstra on the intersection graph starting at
the end of the current road in the direction of travel; re-planned every 0.25 s.

**Environment.** Time of day / weather live in `EnvironmentConfig`; the engine applies wet
friction and AI speed/headway changes; rendering applies presets (`EnvironmentRig.tsx`).
Changes are logged as `environment_change` events and in every telemetry sample.

New telemetry columns: `indicator`, `lead_gap_m`, `lead_time_headway_s`,
`nearest_pedestrian_m`, `time_of_day`, `weather`, `destination_id`, `route_remaining_m`,
`penalty_points`.

## 9. Later systems

- **Player on foot (`player/`)** — `OnFoot.ts` is the walker (street collisions, shop room, basket, till),
  `shops.ts` finds the shops of a map and holds the products and the room plan. The engine's
  `interact()` runs the action key; `stayReason()` keeps the driver in the car in lessons, tests and
  while moving. Getting back in starts a new `StartupRoutine`. `world/FootRenderer.ts` and
  `world/shopRoom.ts` draw it. Errands are missions with an `errand` list (`missions/missions.ts`).
- **Road situations (`situations/`)** — `SituationSystem` places roadworks, broken-down cars, cargo and slippery
  patches along the kerb lanes at the start and starts live ones (child, animal, braking leader, ambulance) while
  driving, all from `spawnSeed`. AI traffic goes round what stands on the road (`setObstructions`) and pulls over for the
  siren. `texts.ts` holds the words, `world/SituationRenderer.ts` draws them, and each ends in a `situation_result` event.
- **Surprise mission (`missions/randomMission.ts`)** — a `MissionDef` built from the seed; the engine picks the start
  and a deadline that fits the route.
- **Map helpers (`maps/junctions.ts`)** — signals, flashing lights and corner lights; `rivers` and `tunnels` in `MapDef`.
- **Wheels (`controls/`)** — `wheelLink.ts` decides what to tell the player (ready, wrong mode, driver
  missing), `calibrate.ts` learns an unknown wheel, `pads.ts` merges browser gamepads with the devices
  the desktop game reports.
- **Learner record (`features/results/learnerLog.ts`, `learnerPdf.ts`)** — one entry per finished drive in
  localStorage, and the PDF written from it.
- **Desktop game (`desktop/`)** — thin native windows around the same web build.

## 10. Known limitations

- Physics simplified and unvalidated; not suitable for claims about real-world driving.
- Keyboard input is digital: pressing W always ramps to full throttle, so the
  sudden-acceleration event fires on most full-throttle launches. Interpret with care or
  raise the threshold; a wheel/pedal device is recommended for research.
- 2-D collisions only; driving onto kerbed areas is allowed (logged as off-road).
- AI cars are kinematic path followers: no lane changes, no overtaking, no AI-to-AI
  collision physics (rare overlaps at merges are possible). When the participant hits an
  AI car the AI car is treated as immovable for the impulse and then stops for 4 s.
- A pedestrian hit by the car stops for 8 s (no injury
  model). Injury-related demerit points are not modelled.
- Wet friction (μ × 0.72) and all AI parameters are engineering estimates.
- No persistence: data lives in the tab until downloaded. Reloading loses the session.
- Japanese glyphs depend on locally installed fonts.
- Measured only in a development browser pane; FPS on the 8 GB Apple Silicon target and
  on Windows laptops has not been benchmarked yet.
