# MICHI C++ — the 3-D game for the desktop

The game, written in C++ with a modern graphics engine: five maps (driving school, town, countryside, big city, old town).
One code for Mac and Windows. How a change reaches both: `../docs/ONE-PRODUCT.md`.

## Play

Get the finished game from the [download page](https://michi-driving-sim.vercel.app/downloads): for Windows 10 and 11, and for every Mac
with macOS 11 or newer. Or build it yourself, as described below.

| Key | Does |
| --- | --- |
| W A S D or arrows | Drive and steer (S when stopped: reverse) |
| Space | Parking brake |
| Q / E | Turn signals |
| Z / X / G | Look left, right, behind |
| C | Change camera (11 views; on foot: from behind or your own eyes) |
| E on foot | Use what is in front of you: petrol pump, shop till, vending machine, phone booth, button at a crossing |
| F | Get out or in (only at 0 km/h) |
| P | Parking camera with guide lines; goes off when you drive on |
| F, I, Shift, Space | Before you drive: belt or helmet, key and engine, D or side stand, parking brake or first gear. Enter: all at once |
| I | Engine off and on when you stand still |
| Shift | Your own clutch, if switched on (Options › Driving) |
| J | Take or give up a job |
| L / K / U | Lights, high beam, horn (on foot, U says hello) |
| T / Y | Time of day, weather (free drive) |
| H / Esc | All keys / menu |
| Esc / F in the menu | One page back / forward (also the arrows at the top left, and B / Y on a controller) |

A game controller works too, and so do steering wheels: Logitech (G25, G27, G29, G920, G923, Driving Force GT), Fanatec,
Thrustmaster, MOZA and HORI. Options › Steering wheel picks the model, sets up wheel and pedals in four steps and puts
any action on any button. The wheel code is tested with a pretend G29 and a pretend Fanatec, not yet with real ones.

## What is in it

- 22 lessons and 30 challenges with an instructor beside you, start-up routine, scoring, quiz, and the licence tests
- The instructor tells you what you did wrong and how to do it right, warns you before a red light, a stop sign or people at a crossing, and keeps quiet in a test. Sound, notices, both or neither: Options › Instructor, separately for free driving and lessons
- A driving exam on every map: a different route each time, marked like the Japanese road test, 20 theory questions out of more than 100, and a certificate (PDF)
- Footbridges: other people cross them, and so can you
- Belt or helmet, key, engine and gear before every drive, with a moving picture of each step (Options › Driving to switch it off)
- A clutch of your own with a manual gearbox, on a pedal or Shift: the engine can stall
- Simulator hardware, on this computer only: head tracking from OpenTrack (UDP 4242), OutGauge (4444) and OutSim (4123) for dashboards and motion platforms, vibration in the controller. Tested with test programs, not yet with real devices
- A beep and a flashing sign while you are over the speed limit
- On foot, pedestrian rules apply instead of car rules: the walking signal is shown, and crossing on red goes on your record
- People are solid: they stop, look at you and answer when you greet or bump into them
- Jobs in free driving (passengers, parcels, medicine): earn yen, rise in rank, buy paint; fines are taken from your money
- Kerbs you feel, bend markers on the S-curve, roadworks with cones and barriers you can knock over
- 20 vehicles: 12 cars and 8 two-wheelers, right- or left-hand drive, automatic or manual
- Petrol for cars and motorbikes in free driving: a gauge, a warning at 15 %, two or more stations on every map; get out, choose how much to pay, and the tank fills. A full tank lasts 20 km; an empty one ends the drive
- Convenience stores you walk into, vending machines and phone booths on every map; a snack keeps you fresh, and careful driving then pays more
- Every drive begins with at least ¥2,000,000; good driving pays, fines and repairs cost
- Sunny, cloudy, rain, storm (wind, lightning), fog and snow; five times of day; both can change by themselves (Free drive › While you play); traffic and pedestrians from none to many
- Three or more railway loops of different shape on every map, that never cross each other and are joined by connecting tracks, with trains of up to 16 carriages that change while you drive: Shinkansen, JR locals and expresses, diesel railcars, a steam train and freight; level crossings that ring, close and open again, with bars that stop a slow car and break when hit fast; viaducts in the town and the city
- A big map of the whole area with you on it: M
- A fatal accident (a train, or a crash at a speed nobody survives) turns the picture black, says what to learn from it, and starts again; other crashes damage the vehicle
- Push buttons at crossings with signals: E at the kerb; other people press them too, and green comes sooner
- Research data (Options › Research data): each drive or walk as CSV with 126 columns and as a PDF report. Files in `MICHI Data` in your home folder; columns in `src/sim/research.cpp`
- Police in the town, countryside and city: they chase you after a serious accident; an arrest ends the game
- 130 junctions with LED signals of three to six lamps: 56 have one, two or three green arrows (← ↑ →) under the round ones; scramble crossings where all walkers go together; flyovers, slopes, busy main roads, broken-down vehicles
- Tyre grip, weight and steering of each vehicle; Japanese rules, points and fines for each class of vehicle
- English and Japanese

## Build it yourself

**Mac.** Install the tools once, then three commands. `tools/setup.sh` fetches Filament 1.82.0, Dear ImGui 1.92.5 and the maps,
models, skies and voices; it skips what is already there.

```bash
xcode-select --install
brew install cmake ninja
tools/setup.sh && ./build.sh && mac/package.sh
open dist/MICHI.app
```

This makes a game for Macs with an Apple chip. For one file that runs on Intel Macs too: `tools/filament-intel.sh` once, then
`./build.sh both` and `mac/package.sh`.

**Windows.** Install [Git](https://git-scm.com), [Python 3](https://www.python.org) and Visual Studio 2022 with “Desktop development with C++”
and “C++ Clang tools for Windows” (CMake and Ninja come with it). Then, in Git Bash:

```bash
tools/setup.sh
```

and in the Command Prompt, in the same folder:

```bat
windows\build.bat
dist\MICHI\MICHI.exe
```

You need no Windows computer to change the game: GitHub builds and plays the Windows game. `../release.sh` publishes both games in
one command, and players get them with CHECK FOR UPDATES (`src/update.cpp`; say what is new in `news.txt`) (see [One product](../docs/ONE-PRODUCT.md)).

| Folder | Holds |
| --- | --- |
| `src/sim` | The simulation, 120 steps a second: vehicles, traffic, people, rules, lessons. No graphics. |
| `src` | Picture, sound and menus, shared. `*_mac.mm` and `*_win.cpp` hold what each system needs of its own |
| `shaders/gen.py` | All materials |
| `tools/logo` | Makes the badge and name (`logo.html` in a browser) |
| `assets` | Map, models, surfaces, skies, voices |
| `workshop` | Builds the maps, models and lessons in TypeScript; it runs only while exporting (`npm install`, `npx vite`) |
| `tools/setup.sh` | Fetches the libraries and the maps, models, skies and voices |
| `tools/filament-intel.sh` | Builds the graphics engine for Intel Macs |
| `tools/export.mjs` | Makes `assets/data` from the workshop |
| `tools/shape-land.mjs` | Puts hills, slopes and bridges into the picture of the map |
| `tools/site-data.mjs` | Writes the website's tables of vehicles, maps, lessons and rules |
| `tools/fix-packs.py` | Repairs the exported models and map: wheels, bends, river banks (run by the export) |
| `tools/flicker.py` | Finds surfaces that lie in the same place and would flicker, and moves one 2 mm forward (`--fix`, run by the export) |
| `tools/record-voice.py` | Records new sentences of the instructor |
| `tests/run.sh` | Checks of the simulation |
| `tests/play.sh` | Plays a script without a window and takes pictures |
| `tests/look.sh` | The check run on every system: drives, opens the menus, keeps the pictures |
| `tools/put-assets.sh` | Publishes changed maps, models, skies or voices |

Makers and licences of everything used: `assets/credits.txt`, also under Options → Credits. The minivan model may only be used non-commercially.
