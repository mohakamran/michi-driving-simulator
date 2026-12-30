# How the game is built

```
workshop (TypeScript)  ──export──▶  assets/data  ──▶  game (C++)
maps, models, lessons, rules        read at start      src/sim: what happens · src: what you see and hear
```

## The simulation (`michi-cpp/src/sim`)

It has no graphics, sound or system code, so it can be tested alone. `Drive::step()` runs 120 times a second:

1. signals, trains and level crossings
2. other vehicles (`traffic.cpp`) and people (`people.cpp`)
3. the player's controls and vehicle (`vehicle.cpp`), slopes and kerbs
4. collisions, by outline and by height, so that a bridge does not touch the road below
5. rules: what was broken, once per occasion, with its fine; and the money for good driving (`drive.cpp`); the police (`police.cpp`)
6. lessons and the instructor (`lessons.cpp`, `coach.cpp`)

The same seed gives the same drive.

**Units.** Metres, seconds, kilograms. X points east, Z south, Y up. Yaw 0 looks along +Z; turning left is positive.

**Map.** `Map` holds roads, lanes, links between lanes, junctions with their signal phases, crossings, buildings and props.
Roads carry a height, a weight for traffic (`busy`) and a speed limit. All positions along a lane are distances `s` in metres.

**Signals.** Each junction has a list of phases: straight on, arrows, and at some junctions a phase for all walkers. No phase
gives green to roads that cross each other. The tests let traffic run on every map and allow nobody through on red.

**Push buttons.** `Signal::press()` remembers who waits; `Signal::serve()` cuts the cars' green short once they have had a fair share of it,
always through yellow, and turns the light on the button off when the walkers get green. The player presses with E at the kerb, and most
other people press too.

**Research data.** `src/sim/research.cpp` watches a drive from outside and changes nothing in it. `Research::table()` is the only list of
columns: one line there is one column in the CSV and one line in `columns.txt`. Lines are written to a temporary file while you drive, so
long drives need no memory; the game copies them when a name has been given, and deletes them otherwise. `pdf.cpp` writes the report without
a library. Sums for the whole drive go to `sessions.csv`.

**Trains.** Each map has several railways (`maps/*.ts` → `railways`). Every one is a closed loop of any shape with one or two tracks, on
the ground or, with `deck`, on a viaduct; no two may meet. `railPath()` in the workshop draws a loop and `Track::loop()` runs the
trains on it, so change both together. `withCrossings()` puts a level crossing wherever a road meets a line on the ground. Trains
are never made or removed while you drive; they keep their distance. Their kinds come from `Railway::liveries()`, their models from
`world/train.ts`, and `Railway::choose()` sends another one each time: kinds that are not on the map come first, and `change()` swaps a train far behind the player.
The loops are joined by single tracks (`railLinks` in the map; no train is timetabled on them). The bars are solid (`Drive::barStep()`): they stop a slow car,
break when hit fast, and give way from inside. A crossing closes before the train by time, not by distance, and opens when the last
car has passed. Vehicles and people treat a closed crossing like a red light.

**Petrol, shops and money.** `world/services.ts` holds the brands, the prices and the plan of a store (model and collisions both come from it).
`placeServices()` in `world/layout.ts` finds level plots beside straight roads, away from junctions and level crossings, and exports `services`
(pump, till, machine, phone) and `entrances` (ramps at the kerb; crossing the pavement there is no offence). `Drive::fuelStep()` empties and fills the tank,
`Drive::service()` says what the player can use, `Game::menuShop()` takes the money. Lessons and bicycles need no petrol.

**Weather and hours.** `Drive::skyStep()` changes them from the seed of the drive, so the same seed gives the same day; clouds come before rain, and
rain before a storm. The road gets wet or dry within 40 seconds. `Gfx::drift()` lets rain, mist and wet roads come and go little by little and makes the lightning.

**Fatal accidents.** `Drive::death` says how: by a train, struck on foot at 30 km/h or more, or in a crash of 70 km/h in a car or 45 km/h on two
wheels. Any slower crash only damages the vehicle. `Game::drawDeath()` and `Sound::fatal()` show it, and the drive starts again.

**Other drivers.** They keep a time gap, stop at signals, stop lines, crossings and trains, give way, and go round a bicycle or
broken-down vehicle when the oncoming lane is clear.

## Picture, sound and menus (`michi-cpp/src`)

| File | Does |
| --- | --- |
| `gfx.cpp` | Filament: light, sky, weather, mirrors, pictures to file |
| `world.cpp` | The map: ground, roads, buildings, signals |
| `actors.cpp`, `special.cpp`, `extras.cpp` | Vehicles and people; trains and police; cones, barriers, crossing arms |
| `hud.cpp`, `menus.cpp`, `ui.cpp` | The driving screen, the menus, and their parts |
| `game.cpp` | What the player is doing now, cameras, keys, settings |
| `mixer.h`, `audio*.cpp` | All sounds, made live, and the recorded instructor |
| `script.cpp` | Plays a script: tests, pictures and the trailer |
| `*_mac.mm`, `*_win.cpp` | Window, wheel, speech and pictures of each system |

## The workshop (`michi-cpp/workshop`)

Maps are written as short definitions (`src/simulation/maps`). The workshop lays out lanes, buildings and props, and its tests
check that roads join, crossings are square and nothing stands on a road. `tools/export.mjs` opens the workshop page in a
browser without a window and saves models and maps; `fix-packs.py`, `shape-land.mjs` and `flicker.py` finish them.
