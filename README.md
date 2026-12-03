# MICHI 道 — Japanese Driving & Traffic-Behaviour Simulator

A browser-based 3-D driving simulator for road-safety education and traffic-psychology
research, set in Japan: left-hand traffic, right-hand-drive cars, Japanese signs, signals
and rules. It runs entirely in the browser — no install, no back end.

**▶ Live demo: [michi-driving-sim.vercel.app](https://michi-driving-sim.vercel.app)** — best in desktop Chrome or Edge.

![Driver's view in the town](docs/screenshots/town-cockpit.jpg)

## Highlights

- **Two maps**
  - **教習所 Driving school** — an original course modelled on a Japanese designated
    driving school: outer loop, signalised crossroads, 止まれ junctions, 踏切 level crossing,
    S字, クランク, 坂道 hill start, 縦列駐車 and 方向変換 bays, numbered course boards and
    other 教習車 training cars.
  - **桜ヶ丘 Town** — a Japanese neighbourhood with three (fictional) konbini chains,
    vending machines (自販機) on every street, 公衆電話 phone booths, 〒 post boxes, a 交番,
    ramen and soba shops with noren and lanterns, vertical shop signs, AC units and
    rooftop water tanks, a shrine, a school zone, AI traffic and pedestrians.
- **Lessons with an instructor** — spoken instructions (Japanese or English) and
  deduction scoring from 100 points (pass ≥ 70), like a 技能検定. The first lesson and the
  skill test start parked with the engine off: 乗車前の確認 — look round, seatbelt (F), brake,
  engine (I, brake held), P → D (Shift), parking brake (Space), signal and shoulder check.
- **Timed missions on both maps** — eight missions (five in town, three on the school
  course), each with a destination, an in-game deadline and a live countdown. Arriving on
  time earns reward points: a time bonus for time left and a clean-run bonus for no
  violations and no collisions; every violation and collision costs points. Personal bests
  and a running total are kept in the browser.
- **Parking challenges** — six levels from easiest to hardest, chosen from the menu: nose-in,
  reverse garage (方向変換), parallel park (縦列駐車), a flawless garage, parallel parking at
  night in the rain, and a combined run — each timed and ranked S / A / B / C.
- **Challenges** — crank time attack, no-mistake S-curve, precision stops, night drive and a
  rainy hill start, ranked S / A / B / C on score and time, with personal bests.
- **12 Japanese-style cars** — kei wagon, kei van, 軽トラ, kei sports, hatchback, hybrid,
  sedan, taxi, minivan, SUV, wagon and coupé, each with its own handling and dashboard.
- **Step-by-step garage** — Place → What to do → Car → Conditions → Start, in Japanese or
  English.
- **Realistic cockpit** — RHD dashboard with live gauges and navigation, driver's hands on
  the wheel, live rear-view, door and curve mirrors, look-around.
- **Japanese rules & penalties** — demerit points (違反点数) and fines (反則金); serious
  offences in town bring a police pursuit that ends in arrest.
- **Living world** — AI traffic (car-following, signals, gap acceptance), pedestrians who
  use crossings, day / dusk / night, rain and fog with reduced grip.
- **Results dashboard** — after each drive: headline figures, driving-style meters, linked
  speed / pedal / acceleration charts, a route map coloured by speed with every event marked,
  and a one-click PDF report (Japanese or English) plus CSV and JSON downloads.
- **Research tooling** — 120 Hz physics, 20 Hz telemetry, behavioural event log, CSV/JSON
  export.
- **Input** — keyboard, or a USB steering wheel and pedals (Logitech G29/G923,
  Thrustmaster, …) with a calibration wizard.
- **Sound** — engine, signals (カッコー / ピヨピヨ), pedestrians and siren, all synthesised,
  each with its own switch.

All 3-D models, textures and sounds are generated in code — no third-party assets.

## Screenshots

| Driving-school course | Driver's view at the school |
| --- | --- |
| ![Driving school](docs/screenshots/school-course.jpg) | ![School cockpit](docs/screenshots/school-cockpit.jpg) |
| **Garage: choose your car** | **Town streets** |
| ![Garage](docs/screenshots/garage.jpg) | ![Town](docs/screenshots/town-street.jpg) |
| **Mission complete: reward breakdown** | **Results dashboard** |
| ![Mission complete](docs/screenshots/mission-complete.jpg) | ![Results](docs/screenshots/results.jpg) |

## Quick start

Requires Node.js 20+ and a WebGL2 browser (current Chrome, Edge, Firefox or Safari).

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run build` | Production build into `frontend/dist` |

## Controls

| Key | Action |
| --- | --- |
| W / S (↑ / ↓) | Accelerate / brake (hold brake at a stop for reverse) |
| A / D (← / →) | Steer |
| Q / E | Left / right indicator |
| Space | Handbrake |
| C | Camera: chase → driver's eye → overhead |
| Z / X / G | Look out of the left / right window / over the shoulder |
| M | Enlarge map |
| T / Y | Time of day / weather |
| B · V · H | Rules manual · violations · key help |
| N | Mute |
| F · I · Shift | Start-up routine: seatbelt · engine (brake held) · P → D |
| R | Reset car to the nearest lane |
| Esc | Pause |

## Tech stack

React 19 · TypeScript · Vite · three.js / React Three Fiber · Zustand · Tailwind CSS ·
Vitest. The simulation core (`frontend/src/simulation`) is framework-free TypeScript:
road network, vehicle dynamics, traffic, pedestrians, rules, lessons and telemetry.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## Notes

This is an independent, original project for education and research prototyping. The
rules and fines are a simplified reference for training feedback, not legal advice, and
the simulator has not been validated against real-world driving.
