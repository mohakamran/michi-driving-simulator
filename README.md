# MICHI 道 — Japanese Driving & Traffic-Behaviour Simulator

A browser-based 3-D driving simulator for road-safety education and traffic-psychology
research, set in Japan: left-hand traffic, right-hand-drive cars, Japanese signs, signals
and rules. It runs entirely in the browser — no install, no back end.

**A Muhammad Kamran production** — designed and developed by [Muhammad Kamran](https://kamranweb.vercel.app/) ([GitHub](https://github.com/mohakamran)).

**▶ Live demo: [michi-driving-sim.vercel.app](https://michi-driving-sim.vercel.app)** — best in desktop Chrome or Edge.
**⬇ No-install download: [michi-driving-sim.vercel.app/downloads](https://michi-driving-sim.vercel.app/downloads)** — unzip and double-click *Play MICHI*; rebuilt automatically on every push.
**🎬 Release trailer:** [frontend/public/video/michi-release.mp4](frontend/public/video/michi-release.mp4) (recorded in the simulator with `frontend/trailer.html`).

![Driver's view in the town](docs/screenshots/town-cockpit.jpg)

## Highlights

- **New in this release** —
  - **Test my driving** — choose the school or the town, 2 or 5 minutes and any vehicle; every
    mistake costs points from 100 and you get a grade (A+ to F) and a verdict on whether you could
    drive that vehicle in Japan, with the list of where you lost points.
  - All website screenshots re-taken in HD (1920 × 1080); the cyclist now pedals forwards.
  - **Rider's view** for every motorbike and bicycle: gloved (or bare) hands on the grips,
    a speedometer or e-bike assist display, and **live bar mirrors** on motorbikes.
  - **Japanese signals as they really are**: lamps with hoods, **right-turn arrow phase (右折矢印)**
    at main junctions, pedestrian heads hung from the vehicle-signal pole with a lit LED figure,
    a **押ボタン式** plate and a yellow push-button box on the pole.
  - **Town sites**: KURA WAREHOUSE (a fictional warehouse store), Sakuragaoka University and
    Sakuragaoka General Hospital, each with a car park where **AI drivers turn in, park, then
    reverse out and drive off**.
  - **Police**: fines alone never start a chase below ¥300,000; a pursuit starts at ¥300,000 in
    fines or after striking a pedestrian at 40 km/h or more. Riding across a zebra crossing
    on red is a violation for cyclists and motorcyclists; riders apologise (「すみません！」).
  - **Driving school**: canal with bridges, a wide curve, ~270 trees and flower beds; mixed AI
    traffic (training cars, motorbikes, scooters, cyclists) whatever you ride.
  - Lean-limited two-wheeler steering (no more slipping), damage messages that name your
    vehicle, and the mouse pointer hides while you are moving.
  - **Website**: redesigned pages with one shared background, a light/dark theme switch and a
    **Downloads** page with a step-by-step guide for non-technical players.
- **Car, motorbike or bicycle** — choose from right-hand-drive cars, a 50 cc 原付 scooter, a
  250 cc motorcycle or a ママチャリ city bicycle (three tabs in the menu). Each follows its own
  Japanese rules: bicycles may use the pavement slowly (blue-ticket fines, no points, since
  April 2026), 原付 are limited to 30 km/h everywhere, motorbikes pay their own fine scale.
  Riders lean into turns, the cyclist pedals, motorbikes have indicators and lights.
- **Electric-assist bicycle (電動アシスト自転車)** — the legal Japanese assist (2× below 10 km/h,
  none from 24 km/h), a battery that drains with assist, a 20 % warning, and when it is empty:
  recharge, pedal on without assist, or end the ride (J swaps the battery when stopped).
- **Big motorbikes (大型二輪)** — a 1000 cc full-fairing sports bike and a 1300 cc V-twin cruiser,
  for the player and in AI traffic.
- **Developer guide and CARLA comparison** — a [developers page](https://michi-driving-sim.vercel.app/developers)
  explains the code and how to add vehicles, maps, rules and research events; the
  [features page](https://michi-driving-sim.vercel.app/features#carla) compares MICHI with CARLA.
- **Mixed AI traffic** — AI cars, cyclists, scooters and motorbikes on both sides of the road
  whatever you ride. AI cyclists use the pavement (slowly, giving way to pedestrians), the 路側帯
  strip outside the white line or the lane; cars slow down and move out to pass them.
- **Every kind of pedestrian** — children, teenagers, adults and older people, women and men,
  each with traits (walking speed, patience at red lights, accepted gaps, phone distraction,
  children running out). Risky pedestrian behaviour near the driver is logged for research.
- **Refresh-safe** — reloading the page during a drive puts you straight back into the drive.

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
  use crossings, signals at every junction on the town's main roads, bus stops and vending
  machines on both maps.
- **Weather and lighting you can dial in** — morning / day / afternoon / dusk / night (a moving
  sun, a clear blue midday sky, first stars in the evening) with a *darkness* slider and
  a *street-lighting* slider (off → bright), and clear / rain / snow / fog with a strength
  slider. Night is lit physically: pools of light under lamps that fall off with distance,
  dark gaps between them, and your own headlight beam. Rain and snow lower tyre grip
  (wet ≈ 0.72, heavy snow ≈ 0.28 of dry); the dashboard shows *Slippery road* / *Icy road*,
  and a *SKID*, *ABS* or *Wheelspin* lamp when the car slides, with tyre marks on the road.
- **Lights and indicators like a real car** — headlights start off; L switches them on
  (tail lamps too) and K toggles high beam. Driving in the dark without lights is 無灯火
  (1 point, ¥6,000); high beam toward oncoming cars gets a warning. The indicator lamps
  show their keys (Q left, E right), and turning without signalling triggers a reminder
  in free drives, missions and lessons.
- **Japanese driving-school habits** — 巻き込み確認: look over your left shoulder (Z)
  before a left turn, and toward the side before a lane change; lessons score it. If the
  pre-drive checklist holds the car, the instructor says what is next, and Enter does the
  checklist for you.
- **Back monitor (バックモニター)** — switch it on with **O** (or **0**) (on by default in parking
  challenges) and a rear-camera view appears when reversing, like a Japanese navigation screen, with red / yellow / green distance lines
  (0.5 / 1 / 2–3 m) and path lines that bend with the steering.
- **Push-button crossings (押しボタン式信号)** — pedestrians press the button; the driver gets a
  notice that the light will turn red and must wait at the line. AI cars obey it too.
- **Fines by severity** — ¥6,000 / 1 point for minor offences up to criminal cases (no fine) for
  hitting a pedestrian; each notice is tagged minor / standard / serious.
- **Traffic and pedestrian sliders** — on / off, then Low / Medium / High.
- **Automatic or manual gearbox** — pick AT or MT in the garage. AT has P R N D; MT has R N 1–6,
  shifted with **.** (up) and **,** (down), a rev counter and up / down shift hints. The clutch is
  automatic, so the car never stalls; a downshift that would over-rev the engine is refused.
- **Engine sound** — synthesised in the browser from the engine speed: starter motor, idle,
  exhaust and intake, tyre scrub and squeal under hard braking (no recorded samples).
- **City landmarks** — glass office towers on the main roads, a general hospital, bank branches
  with ATM corners and public phone booths (公衆電話) in town; the driving school keeps its low
  scenery, with one phone booth by the school building and a short level-crossing track with
  buffer stops.
- **Visible rear indicators** — amber rear turn-signal lamps blink on every car.
- **Live mirrors** — rear-view and door mirrors render the scene live in every camera view.
- **Organised menu** — at the school, lessons (by stage), challenges, parking and missions
  each have their own tab.
- **Full screen** — F2 or the ⛶ button; Esc pauses with *Exit to garage* and *Exit to home
  page*.
- **Results dashboard** — after each drive: headline figures, driving-style meters, linked
  speed / pedal / acceleration charts, a route map coloured by speed with every event marked,
  and a one-click PDF report (Japanese or English) plus CSV and JSON downloads.
- **Research tooling** — 120 Hz physics, 20 Hz telemetry, behavioural event log, CSV/JSON
  export. Enter a participant ID, condition and notes in the garage; every finished drive
  adds one row to a session log you download as one CSV (ready for R, SPSS, Excel or
  Python), with a codebook that explains every column and unit. Telemetry includes the
  lighting and weather settings, road friction, grip use, sideslip, ABS, headlight state,
  head-turn angle and an *estimated* road illuminance in lux (an inverse-square street-lamp
  model, not a measurement of the rendered image). Nothing is uploaded.
- **Input** — keyboard, a gamepad, or a sim wheel and pedals with a calibration wizard.
  Recognised automatically with recommended settings: Logitech G29 / G920 / G923 / G PRO
  and older G27 / G25 / Driving Force; Thrustmaster T150 / T300 / T248 / TX / T-GT;
  Fanatec CSL DD / ClubSport / Podium; MOZA R5 / R9 / R12 / R16 / R21; Simagic, Cammus;
  HORI and PXN wheels; standalone pedal sets. Set the wheel to 900° in its own software
  and use Chrome or Edge. The wheel screen has a step-by-step connection guide and
  troubleshooting.
- **Sound** — engine, signals (カッコー / ピヨピヨ), pedestrians and siren, all synthesised,
  each with its own switch.
- **Phones and tablets** — on-screen steering wheel, pedals and buttons appear on touch
  screens; phones get a minimal HUD (map behind 🗺, extra buttons behind ⋯), upright or
  sideways. The desktop layout is unchanged.
- **Following distance (車間距離)** — live gap vs. the guideline (speed − 15 m, doubled when
  wet); a warning when too close, and 車間距離不保持 (1 point, ¥6,000) for real tailgating.
- **Curve mirrors (カーブミラー)** — live reflections in the roadside mirrors at blind
  junctions, with a warning when a car is coming.
- **Damage** — each hit fills the damage bar; at 100 % the car is out of action and the
  drive ends with Restart / Menu / Summary.
- **Town** — 桜川 river with three bridges, more and taller office towers, wider lanes and
  junction mouths for realistic turns.
- **Cameras** — chase, driver's eye (fixed realistic field of view, both door mirrors in
  view), bonnet, bumper, far chase, cinematic orbit and overhead; mirrors redraw every frame.

All 3-D models, textures and sounds are generated in code — no third-party assets.

## Screenshots

| Choose a car, motorbike or bicycle | Riding the city bicycle |
| --- | --- |
| ![Vehicle picker](frontend/public/img/features/vehicle-picker.jpg) | ![Bicycle](frontend/public/img/features/bicycle-ride.jpg) |
| **AI cyclist in traffic** | **Cycling slowly on the pavement among pedestrians** |
| ![AI cyclist](frontend/public/img/features/ai-cyclists.jpg) | ![Pedestrians](frontend/public/img/features/pedestrians.jpg) |
| **Electric-assist bicycle** | **Battery empty: recharge or pedal on** |
| ![E-bike](frontend/public/img/features/ebike-picker.jpg) | ![Battery empty](frontend/public/img/features/ebike-battery-empty.jpg) |
| **Big motorbikes: 1000 cc sports and 1300 cc cruiser** | **E-bike battery gauge while riding** |
| ![Big bikes](frontend/public/img/features/heavy-bikes.jpg) | ![E-bike ride](frontend/public/img/features/ebike-ride.jpg) |

| Driving-school course | Driver's view at the school |
| --- | --- |
| ![Driving school](docs/screenshots/school-course.jpg) | ![School cockpit](docs/screenshots/school-cockpit.jpg) |
| **Garage: choose your car** | **Town streets** |
| ![Garage](docs/screenshots/garage.jpg) | ![Town](docs/screenshots/town-street.jpg) |
| **Mission complete: reward breakdown** | **Results dashboard** |
| ![Mission complete](docs/screenshots/mission-complete.jpg) | ![Results](docs/screenshots/results.jpg) |

## Quick start (also: run it offline)

**Recommended device: a desktop PC or laptop (best) or a tablet.** On a mobile phone the
full 3-D simulator may lag, heat up or show missing details.

If the online demo lags, loads slowly or gets stuck, run MICHI on your own computer —
once installed it needs no internet. You need **Node.js 20+** (LTS, from
[nodejs.org](https://nodejs.org/); npm comes with it), **Git** ([git-scm.com](https://git-scm.com/),
or use *Code → Download ZIP* on GitHub) and a WebGL2 browser (current Chrome or Edge recommended).

```bash
git clone https://github.com/mohakamran/michi-driving-simulator.git
cd michi-driving-simulator/frontend
npm install        # once, needs internet
npm run dev        # http://localhost:5173
```

For the smoothest play, build once and serve the optimised build:

```bash
npm run build
npm run preview    # http://localhost:4173
```

Still slow? Set Graphics quality to Low in ⚙ Settings and lower traffic and pedestrians.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run build` | Production build into `frontend/dist`, plus the offline zip at `dist/downloads/michi-offline.zip` |
| `npm run build:offline` | Only the offline zip (classic script, relative paths, opens from a file) |

## Controls

| Key | Action |
| --- | --- |
| W / S (↑ / ↓) | Accelerate / brake (hold brake at a stop for reverse) |
| A / D (← / →) | Steer |
| Q / E | Left / right indicator |
| L / K | Headlights on / off · high beam |
| O / 0 | Rear camera (バックモニター) on / off — shows while reversing |
| , / . | Manual gearbox: shift down / up (R N 1–6) · in AT, , and . step through R N D |
| ↓ / S (hold) | **Reverse, every car:** stop, keep holding ↓ / S and the car backs up · ↑ / W stops it and drives forward again |
| Backspace | Select reverse (R) directly when stopped · press again for D / 1st |
| Space | Handbrake |
| C | Camera: chase → driver's eye → bonnet → bumper → far → cinematic → overhead |
| Z / X / G | Look out of the left / right window / over the shoulder |
| M | Enlarge map |
| T / Y | Time of day / weather (clear → rain → snow → fog) |
| B · V · H | Rules manual · violations · key help |
| N | Mute |
| F · I · Shift | Start-up routine: seatbelt · engine (brake held) · P → D |
| Enter | Do the pre-drive checklist for me (lessons) |
| F2 | Full screen |
| R | Reset car to the nearest lane |
| Esc | Pause / exit |

## Tech stack

React 19 · TypeScript · Vite · three.js / React Three Fiber · Zustand · Tailwind CSS ·
Vitest. The simulation core (`frontend/src/simulation`) is framework-free TypeScript:
road network, vehicle dynamics, traffic, pedestrians, rules, lessons and telemetry.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## Notes

This is an independent, original project for education and research prototyping. The
rules and fines are a simplified reference for training feedback, not legal advice, and
the simulator has not been validated against real-world driving.

## Contributing and licence

MICHI is open source under the [MIT licence](LICENSE): you may use, change and share it, keeping
the copyright notice. Contributions are welcome through pull requests: fork the repository,
make your change on a branch, run `npm test` and `npm run build` in `frontend/`, and open a pull
request. Every pull request is reviewed and approved by the maintainer before it is merged, and
only merged changes reach the live site. See [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md); report security problems privately as described in
[SECURITY.md](SECURITY.md).

## Author

**Muhammad Kamran** — design and development.
MICHI 道 is a Muhammad Kamran production · Website: [kamranweb.vercel.app](https://kamranweb.vercel.app/) · GitHub: [github.com/mohakamran](https://github.com/mohakamran)

The live site has pages for the [guide](https://michi-driving-sim.vercel.app/docs), [features](https://michi-driving-sim.vercel.app/features), [install](https://michi-driving-sim.vercel.app/install), [developers](https://michi-driving-sim.vercel.app/developers), [about](https://michi-driving-sim.vercel.app/about) and [contact](https://michi-driving-sim.vercel.app/contact).
