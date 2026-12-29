# MICHI C++ — the 3-D game for the desktop

The game, written in C++ with a modern graphics engine: four maps (driving school, town, countryside, big city).
One code for Mac and Windows. How a change reaches both: `../docs/ONE-PRODUCT.md`.

## Play

Open `dist/MICHI.app`. It needs macOS 13 or later and a Mac with Apple silicon.

| Key | Does |
| --- | --- |
| W A S D or arrows | Drive and steer (S when stopped: reverse) |
| Space | Parking brake |
| Q / E | Turn signals |
| Z / X / G | Look left, right, behind |
| C | Change camera (11 views) |
| F | Get out or in (only at 0 km/h) |
| O | Back camera with guide lines |
| J | Take or give up a job |
| L / K / U | Lights, high beam, horn (on foot, U says hello) |
| T / Y | Time of day, weather (free drive) |
| H / Esc | All keys / menu |
| Esc / F in the menu | One page back / forward (also the arrows at the top left, and B / Y on a controller) |

A game controller works too, and so do steering wheels: Logitech (G25, G27, G29, G920, G923, Driving Force GT), Fanatec,
Thrustmaster, MOZA and HORI. Options › Steering wheel picks the model, sets up wheel and pedals in four steps and puts
any action on any button. The wheel code is tested with a pretend G29 and a pretend Fanatec, not yet with real ones.

## What is in it

- 22 lessons and 15 challenges with an instructor beside you, start-up routine, scoring, quiz, and the licence tests
- The instructor tells you what you did wrong and how to do it right, warns you before a red light, a stop sign or people at a crossing, and keeps quiet in a test. Sound, notices, both or neither: Options › Instructor, separately for free driving and lessons
- A beep and a flashing sign while you are over the speed limit
- On foot, pedestrian rules apply instead of car rules: the walking signal is shown, and crossing on red goes on your record
- People are solid: they stop, look at you and answer when you greet or bump into them
- Jobs in free driving (passengers, parcels, medicine): earn yen, rise in rank, buy paint; fines are taken from your money
- Kerbs you feel, bend markers on the S-curve, roadworks with cones and barriers you can knock over
- 20 vehicles: 12 cars and 8 two-wheelers, right- or left-hand drive, automatic or manual
- Clear, rain, fog and snow; five times of day; traffic and pedestrians from none to many
- Trains on every map, always running round closed loops, in many colours and lengths, with level crossings that ring, close and open again
- Police in the town, countryside and city: they chase you after a serious accident; an arrest ends the game
- Signals with arrows, and scramble crossings where all walkers go together; flyovers, slopes, busy main roads, broken-down vehicles
- Tyre grip, weight and steering of each vehicle; Japanese rules, points and fines for each class of vehicle
- English and Japanese

## Build it yourself

1. Install the Xcode Command Line Tools, CMake and Ninja.
2. Unpack [Filament 1.82.0 for Mac](https://github.com/google/filament/releases/tag/v1.82.0) into `third_party/filament`
   and [Dear ImGui 1.92.5](https://github.com/ocornut/imgui/releases/tag/v1.92.5) into `third_party/imgui`.
3. `tools/get-assets.sh` fetches the maps, models, skies and voices (about 140 MB).
4. `./build.sh`, then `mac/package.sh`.

On Windows: the Windows package of Filament, Visual Studio 2022 with clang, then the build commands in
`../.github/workflows/game.yml`. You need no Windows computer to change the game: GitHub builds and plays
the Windows game. `../release.sh` publishes both games in one command (see [One product](../docs/ONE-PRODUCT.md)).

| Folder | Holds |
| --- | --- |
| `src/sim` | The simulation, 120 steps a second: vehicles, traffic, people, rules, lessons. No graphics. |
| `src` | Picture, sound and menus, shared. `*_mac.mm` and `*_win.cpp` hold what each system needs of its own |
| `shaders/gen.py` | All materials |
| `tools/logo` | Makes the badge and name (`logo.html` in a browser) |
| `assets` | Map, models, surfaces, skies, voices |
| `workshop` | Builds the maps, models and lessons in TypeScript; it runs only while exporting (`npm install`, `npx vite`) |
| `tools/export.mjs` | Makes `assets/data` from the workshop |
| `tools/shape-land.mjs` | Puts hills, slopes and bridges into the picture of the map |
| `tools/site-data.mjs` | Writes the website's tables of vehicles, maps, lessons and rules |
| `tools/fix-packs.py` | Repairs the exported models and map: wheels, bends, river banks (run by the export) |
| `tools/record-voice.py` | Records new sentences of the instructor |
| `tests/run.sh` | Checks of the simulation |
| `tests/play.sh` | Plays a script without a window and takes pictures |
| `tests/look.sh` | The check run on every system: drives, opens the menus, keeps the pictures |
| `tools/put-assets.sh` | Publishes changed maps, models, skies or voices |

Makers and licences of everything used: `assets/credits.txt`, also under Options → Credits. The minivan model may only be used non-commercially.
