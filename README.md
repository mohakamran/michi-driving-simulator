<div align="center">

<img src="frontend/public/img/michi-badge-512.png" width="150" alt="MICHI badge">

# MICHI 道

**Drive in Japan. A free 3-D driving game for Windows and Mac.**

[**⬇ Download the game**](https://michi-driving-sim.vercel.app/downloads) · [**Website**](https://michi-driving-sim.vercel.app) · [**🎬 Trailer, 1 minute**](https://michi-driving-sim.vercel.app/video/michi-release.mp4) · [**Play in the browser**](https://michi-driving-sim.vercel.app/drive)

[![The trailer of MICHI](frontend/public/img/trailer.jpg)](https://michi-driving-sim.vercel.app/video/michi-release.mp4)

</div>

Four Japanese worlds, twenty vehicles, real road rules, and an instructor beside you when you want one.
MICHI is also a tool for road-safety education and traffic-psychology research: open source, with recorded data in the browser version.

| | |
| --- | --- |
| ![The big city](frontend/public/img/world/city.jpg)<br>**Minato Chuo, the big city** | ![The countryside](frontend/public/img/world/country.jpg)<br>**Midorisato valley, the countryside** |
| ![The town](frontend/public/img/world/town.jpg)<br>**Sakuragaoka town** | ![The driving school](frontend/public/img/world/school.jpg)<br>**The driving school** |
| ![The player walking in the city](frontend/public/img/film/walk.jpg)<br>**Get out, walk, and drive on** | ![A child on a zebra crossing](frontend/public/img/world/cross.jpg)<br>**Streets full of people** |
| ![The driver's view](frontend/public/img/world/cockpit.jpg)<br>**Mirrors that reflect, your hands on the wheel** | ![The instructor](frontend/public/img/world/lesson.jpg)<br>**An instructor who speaks to you** |

## The game for Windows and Mac

Written in C++ with its own modern graphics engine (Google Filament). One code for both systems, so every new feature reaches both.

| | |
| --- | --- |
| **20 vehicles** | 12 cars, 4 motorbikes and scooters, 4 bicycles, each with its own handling, dashboard and engine sound |
| **4 maps** | Driving school, town, countryside and big city |
| **A full driving course** | Lessons in two stages with a spoken instructor (English or Japanese), challenges and parking |
| **On foot** | Park, press **F** and walk: use the crossings, greet people, then get back in and drive on |
| **Jobs and money** | Take jobs on the way, earn yen, pay for new paint; real Japanese fines for mistakes |
| **Any weather** | Day, dusk and night, clear, rain, snow and fog |
| **Controls** | Keyboard, game controller, or a USB steering wheel with pedals; back camera with guide lines |

| Download | Needs |
| --- | --- |
| [**MICHI-Setup.exe**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Setup.exe) (about 105 MB) | Windows 10 or 11, 64-bit |
| [**MICHI-Mac.dmg**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Mac.dmg) (about 156 MB) | A Mac with Apple silicon (M1 or newer), macOS 13 or later |

Free, without an account, and without internet while you play. The [Download page](https://michi-driving-sim.vercel.app/downloads)
shows how to install it step by step, also when Windows or macOS warns about a new program. Not yet tried on many Windows
computers: please [report problems](https://github.com/mohakamran/michi-driving-simulator/issues).

Code and how to build it: [michi-cpp](michi-cpp/README.md). How one change reaches every version: [docs/ONE-PRODUCT.md](docs/ONE-PRODUCT.md).

## The browser version, for research

It runs in the browser with nothing to install, records every drive as data, and has some things the desktop game does not have yet
(shopping on foot, timed missions, police, CSV and PDF reports).

### Highlights

- **Recent additions** —
  - **New website and menus**: one look for both, dark and light; new
    tutorials, a reference generated from the code, and step-by-step pages for running and changing MICHI.
  - **Real vehicles and people**: 3-D models of Japanese-market cars, motorbikes and bicycles for you
    and for the traffic, drivers in the AI cars, and pedestrians of every age.
  - **Four larger maps**: driving school with a campus and a small town around it, town, a mega city of skyscrapers and a quiet
    countryside, with rivers, bridges, hills, a mountain road with a tunnel, and a light at every junction and corner.
  - **Every drive is different**: roadworks, broken-down cars, fallen cargo, slippery patches, children, animals, sudden braking
    and ambulances in new places each time, and a surprise mission with a new job, route, weather and special rule.
  - **A full driving course**: 22 lessons in two stages, from getting in to the graduation test. The
    instructor judges how you drove; a lesson opens when the one before it is passed, and a fault that
    keeps coming back means taking the lesson again.
  - **Get out, go shopping, drive on**: stop at a shop, press **F**, walk in, take things off the shelf,
    pay and get back in (seatbelt and start-up steps included). Three timed errand missions. Not
    possible in lessons and tests: there you stay with your instructor.
  - **Steering wheels**: Fanatec, Logitech, Thrustmaster and other USB wheels and pedals are recognised
    when plugged in; a message names the driver to install if one is missing, and a guided set-up covers
    any other wheel. (No force feedback.)
  - **Progress report (PDF)** for a driving school: lessons passed, tries, recurring faults and whether
    they are getting fewer.
  - **S-curve challenges**: four bends in a row, a narrow S, a tour of all of them and an S in the rain at night.
  - **Police** come only when you hit a pedestrian at 40 km/h or more. Fines and points follow the published Japanese schedule.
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

- **Four maps**
  - **教習所 Driving school** — an original course modelled on a Japanese designated
    driving school: outer loop, signalised crossroads, 止まれ junctions, 踏切 level crossing,
    S字, クランク, 坂道 hill start, 縦列駐車 and 方向変換 bays, numbered course boards and
    other 教習車 training cars.
  - **桜ヶ丘 Town** — a Japanese neighbourhood with three (fictional) konbini chains,
    vending machines (自販機) on every street, 公衆電話 phone booths, 〒 post boxes, a 交番,
    ramen and soba shops with noren and lanterns, vertical shop signs, AC units and
    rooftop water tanks, a shrine, a school zone, AI traffic and pedestrians.
  - **Mega city** — wide avenues between skyscrapers, with dense traffic, a canal and a bridge to 向島.
  - **Countryside** — narrow roads, fields, rivers, hamlets, a mountain road with a tunnel and a 道の駅 roadside station.
- **Lessons with an instructor** — spoken instructions (Japanese or English) and
  deduction scoring from 100 points (pass ≥ 70), like a 技能検定. The first lesson and the
  skill test start parked with the engine off: 乗車前の確認 — look round, seatbelt (F), brake,
  engine (I, brake held), P → D (Shift), parking brake (Space), signal and shoulder check.
- **Timed missions on every map** — twenty-three missions and a random surprise mission, each with a destination, an in-game deadline and a live countdown. Arriving on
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
  offences are named with their fine, and hitting a pedestrian hard brings the police.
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
- **Spoken instructor** — recorded in English and Japanese, so it sounds the same on every computer.
- **Engine sound** — synthesised in the browser from the engine speed: starter motor, idle,
  exhaust and intake, tyre scrub and squeal under hard braking.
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
- **Tablets** — on-screen steering wheel, pedals and buttons appear on touch screens. Phones
  are not supported: the screen is too small for the mirrors and signs.
- **Following distance (車間距離)** — live gap vs. the guideline (speed − 15 m, doubled when
  wet); a warning when too close, and 車間距離不保持 (1 point, ¥6,000) for real tailgating.
- **Curve mirrors (カーブミラー)** — live reflections in the roadside mirrors at blind
  junctions, with a warning when a car is coming.
- **Damage** — each hit fills the damage bar; at 100 % the car is out of action and the
  drive ends with Restart / Menu / Summary.
- **Town** — two rivers with bridges, hillside homes and rice fields, more and taller office towers, wider lanes and
  junction mouths for realistic turns.
- **Cameras** — chase, driver's eye (fixed realistic field of view, both door mirrors in
  view), bonnet, bumper, far chase, cinematic orbit and overhead; mirrors redraw every frame.

Many 3-D models are free models by other authors, used under their own licences (most CC BY; the
Alphard is CC BY-NC-SA, so no commercial use). Authors and licences are listed on the
[About page](https://michi-driving-sim.vercel.app/about) and in
[CREDITS.md](CREDITS.md). Roads, buildings and sounds are generated in code.

### The four maps

Rivers and bridges on every map, and traffic lights at the junctions. The road map is the game's own (press **M** while driving).

| Map | On the road | From the air | Road map |
| --- | --- | --- | --- |
| **桜ヶ丘 Driving school**<br>The training course and campus, with a small town and a river around them | ![桜ヶ丘 Driving school on the road](frontend/public/img/maps/school.jpg) | ![桜ヶ丘 Driving school from the air](docs/screenshots/air-school.jpg) | ![桜ヶ丘 Driving school road map](docs/screenshots/plan-school.jpg) |
| **桜ヶ丘 Town**<br>Homes, shops, offices, a hospital, two rivers and their bridges | ![桜ヶ丘 Town on the road](frontend/public/img/maps/town.jpg) | ![桜ヶ丘 Town from the air](docs/screenshots/air-town.jpg) | ![桜ヶ丘 Town road map](docs/screenshots/plan-town.jpg) |
| **Mega city**<br>Wide avenues between skyscrapers, a river and a canal | ![Mega city on the road](frontend/public/img/maps/mega-city.jpg) | ![Mega city from the air](docs/screenshots/air-mega-city.jpg) | ![Mega city road map](docs/screenshots/plan-mega-city.jpg) |
| **Countryside**<br>Rice fields, hamlets, rivers, hills and a mountain road | ![Countryside on the road](frontend/public/img/maps/countryside.jpg) | ![Countryside from the air](docs/screenshots/air-countryside.jpg) | ![Countryside road map](docs/screenshots/plan-countryside.jpg) |

### Screenshots of the browser version

Taken with `frontend/scripts/screenshots.mjs`.

| Driver’s view in the town | Driver’s view at the school |
| --- | --- |
| ![Driver’s view in the town](frontend/public/img/town-cockpit.jpg) | ![Driver’s view at the school](docs/screenshots/school-cockpit.jpg) |
| **Driving-school course** | **A mission: destination, countdown and navigation** |
| ![Driving-school course](frontend/public/img/school-course.jpg) | ![A mission: destination, countdown and navigation](frontend/public/img/guide/7-mission.jpg) |
| **Choose a car, motorbike or bicycle** | **Choose the place** |
| ![Choose a car, motorbike or bicycle](frontend/public/img/features/vehicle-picker.jpg) | ![Choose the place](frontend/public/img/guide/1-place.jpg) |
| **Big motorbike** | **Motorbike rider’s view** |
| ![Big motorbike](frontend/public/img/features/heavy-bikes.jpg) | ![Motorbike rider’s view](frontend/public/img/features/motorbike-rider-view.jpg) |
| **City bicycle** | **Bicycle rider’s view** |
| ![City bicycle](frontend/public/img/features/bicycle-ride.jpg) | ![Bicycle rider’s view](frontend/public/img/features/bicycle-rider-view.jpg) |
| **E-bike with battery gauge** | **E-bike battery empty: recharge or pedal on** |
| ![E-bike with battery gauge](frontend/public/img/features/ebike-ride.jpg) | ![E-bike battery empty: recharge or pedal on](frontend/public/img/features/ebike-battery-empty.jpg) |
| **AI cyclist in traffic** | **Pedestrians** |
| ![AI cyclist in traffic](frontend/public/img/features/ai-cyclists.jpg) | ![Pedestrians](frontend/public/img/features/pedestrians.jpg) |
| **River and bridges in the town** | **Roadworks: somewhere else in every drive** |
| ![River and bridges in the town](frontend/public/img/features/river-bridge.jpg) | ![Roadworks: somewhere else in every drive](frontend/public/img/features/roadworks.jpg) |
| **Get out and shop** | **Hospital and its car park** |
| ![Get out and shop](frontend/public/img/features/shop.jpg) | ![Hospital and its car park](frontend/public/img/features/hospital-parking.jpg) |
| **Mission complete: reward breakdown** | **Results after a drive** |
| ![Mission complete: reward breakdown](frontend/public/img/guide/8-mission-done.jpg) | ![Results after a drive](frontend/public/img/guide/9-results.jpg) |

## Quick start: run the browser version yourself

**Recommended device: a desktop PC or laptop (best) or a tablet.** Mobile
phones are not supported.

If the online demo lags, loads slowly or gets stuck, run MICHI on your own computer —
once installed it needs no internet. You need **Node.js 20.19 or newer** (LTS, from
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

The [install page](https://michi-driving-sim.vercel.app/install) explains every step for Windows, Mac and
Linux from an empty computer, with answers to common problems, tablets, offline use and building the game for Windows and Mac.

Still slow? Set Graphics quality to Low in ⚙ Settings and lower traffic and pedestrians.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `node scripts/headless-drive.mjs 60 1` | Example of a drive without a screen (seconds, seed); writes CSV files |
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
| F | Get out or off, only at 0 km/h (not in lessons or tests) · on foot: enter a shop, take, pay, get back in |
| On foot | W / S walk · A / D turn · Space run · C view |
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
the copyright notice. The 3-D models have licences of their own, listed in [CREDITS.md](CREDITS.md); one
(the Alphard minivan) is for non-commercial use only. Contributions are welcome through pull requests: fork the repository,
make your change on a branch, run `npm test` and `npm run build` in `frontend/`, and open a pull
request. Every pull request is reviewed and approved by the maintainer before it is merged, and
only merged changes reach the live site. See [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md); report security problems privately as described in
[SECURITY.md](SECURITY.md).

## More

The live site has pages for the [guide](https://michi-driving-sim.vercel.app/docs), [tutorials](https://michi-driving-sim.vercel.app/tutorials), [reference](https://michi-driving-sim.vercel.app/reference) (vehicles, rules, settings and data columns), [features](https://michi-driving-sim.vercel.app/features), [install](https://michi-driving-sim.vercel.app/install), [developers](https://michi-driving-sim.vercel.app/developers), [about](https://michi-driving-sim.vercel.app/about) and [contact](https://michi-driving-sim.vercel.app/contact).
