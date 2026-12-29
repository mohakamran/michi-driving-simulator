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
5. rules: what was broken, once per occasion, with points and fine (`drive.cpp`); the police (`police.cpp`)
6. lessons and the instructor (`lessons.cpp`, `coach.cpp`)

The same seed gives the same drive.

**Units.** Metres, seconds, kilograms. X points east, Z south, Y up. Yaw 0 looks along +Z; turning left is positive.

**Map.** `Map` holds roads, lanes, links between lanes, junctions with their signal phases, crossings, buildings and props.
Roads carry a height, a weight for traffic (`busy`) and a speed limit. All positions along a lane are distances `s` in metres.

**Signals.** Each junction has a list of phases: straight on, arrows, and at some junctions a phase for all walkers. No phase
gives green to roads that cross each other. The tests let traffic run on every map and allow nobody through on red.

**Trains.** One railway for each map: a closed loop (`maps/*.ts` → `railway`), one or two tracks, that turns round outside the
map. `railEnd()` in the workshop draws it and `Railway::init` runs the trains on it, so change both together. Trains are never
made or removed while you drive; they keep their distance and their colours come from `Railway::liveries()`. A crossing closes before the train by time, not by distance, and opens when the last
car has passed. Vehicles and people treat a closed crossing like a red light.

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
browser without a window and saves models and maps; `fix-packs.py` and `shape-land.mjs` finish them.
