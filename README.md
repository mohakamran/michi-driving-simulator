<div align="center">

<img src="frontend/public/img/michi-badge-512.png" width="150" alt="MICHI badge">

# MICHI 道

**Drive in Japan. A free 3-D driving game for Windows and Mac.**

[**⬇ Download the game**](https://michi-driving-sim.vercel.app/downloads) · [**Website**](https://michi-driving-sim.vercel.app) · [**🎬 Trailer, 1 minute**](https://michi-driving-sim.vercel.app/video/michi-release.mp4)

[![The trailer of MICHI](frontend/public/img/trailer.jpg)](https://michi-driving-sim.vercel.app/video/michi-release.mp4)

</div>

Five Japanese worlds, twenty vehicles, real road rules, and an instructor beside you when you want one.
Shinkansen and local trains, level crossings that close, police, flyovers, jobs and all kinds of weather. Free and open source.

| | |
| --- | --- |
| ![The big city](frontend/public/img/world/city.jpg)<br>**Minato Chuo, the big city** | ![The countryside](frontend/public/img/world/country.jpg)<br>**Midorisato valley, the countryside** |
| ![The town](frontend/public/img/world/town.jpg)<br>**Sakuragaoka town** | ![The driving school](frontend/public/img/world/school.jpg)<br>**The driving school** |
| ![The player walking in the city](frontend/public/img/film/walk.jpg)<br>**Get out, walk, and drive on** | ![A child on a zebra crossing](frontend/public/img/world/cross.jpg)<br>**Streets full of people** |
| ![The driver's view](frontend/public/img/world/cockpit.jpg)<br>**Mirrors that reflect, your hands on the wheel** | ![The instructor](frontend/public/img/world/lesson.jpg)<br>**An instructor who speaks to you** |

## What is in the game

Written in C++ with a modern graphics engine (Google Filament). One code for both systems, so every new feature reaches both.

| | |
| --- | --- |
| **Five maps** | Driving school, town, countryside with a mountain road, a big city with six-lane avenues, and an old town of wooden houses with bar streets and food stalls. Flyovers and footbridges you can walk over on all of them |
| **20 vehicles** | 12 cars, 4 motorbikes and scooters, 4 bicycles, each with its own weight, tyre grip, dashboard and engine sound |
| **Lessons** | 22 lessons in the order of a Japanese driving school, 30 challenges, a speaking instructor and questions as in the written test |
| **Driving exam** | On every map, by car or motorbike: a different route each time, marked like the Japanese road test (70 of 100 points), then 20 theory questions (18 right). Pass both and save a certificate as a PDF |
| **Trains** | Three railway loops of different shape, six tracks, joined by connecting tracks, on every map, with trains of up to 16 carriages that change while you drive: Shinkansen, JR locals and expresses, diesel railcars, a steam train, freight. On the ground, bells ring and solid barriers close; in the town and the city some lines run on bridges above the road |
| **Junctions** | 130 junctions with LED signals of three to six lamps: 56 have green arrows (← ↑ →) under the round ones, and scramble crossings where all walkers go together |
| **Accidents** | Most crashes damage your vehicle. A train, or a crash at a speed nobody survives, ends in black, with what you can learn from it |
| **Japanese rules** | Fines as published by the police, for cars, motorcycles, scooters and bicycles |
| **Police** | Hurt somebody in the town, countryside or city and a patrol car comes after you. Arrested: game over |
| **On foot** | In a free drive: stop, get out and walk. Then the rules for pedestrians apply. Press the button at a crossing (E) and the signal lets you go sooner |
| **Research** | Switch on “Collect data” and each drive or walk is saved as CSV (126 columns, up to 60 lines a second) and as a PDF report with advice: [how it works](https://michi-driving-sim.vercel.app/docs#research), [add your own columns](https://michi-driving-sim.vercel.app/developers#data) |
| **Updates** | CHECK FOR UPDATES in the main menu finds the newest version, downloads it and restarts the game |
| **Money** | Every drive begins with at least ¥2,000,000. A good act (a full stop, giving way) pays ¥5,000, a minute without a mistake ¥10,000, and jobs pay too. Fines and repairs are taken from it. There are no points |
| **Petrol** | Cars and motorbikes need it. Stop beside a pump, get out, choose how much to pay. An empty tank ends the drive |
| **Shops** | Walk into a convenience store (konbini), use vending machines and phone booths, on every map |
| **Weather** | Sunny, cloudy, rain, storm with lightning, fog and snow, from morning to night. They stay as you choose them, or change by themselves if you like |
| **Getting ready** | Seatbelt or helmet, key, engine, gear: every drive begins as in real life (can be switched off) |
| **Controls** | Keyboard, game controller (with vibration), or steering wheel with pedals, clutch and shifter |
| **Simulator hardware** | Head tracking through OpenTrack; OutGauge and OutSim data for dashboards and motion seats |
| **Languages** | English and Japanese |

![A train at a closed level crossing](frontend/public/img/world/train.jpg)

## Download

| Download | Needs |
| --- | --- |
| [**MICHI-Setup.exe**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Setup.exe) (about 110 MB) | Any PC with Windows 10 or 11 (64-bit) and 8 GB of memory |
| [**MICHI-Mac.dmg**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Mac.dmg) (about 175 MB) | Any Mac with macOS 11 Big Sur or newer and 8 GB of memory, Intel or Apple chip |

Free, without an account, and without internet while you play. The [Download page](https://michi-driving-sim.vercel.app/downloads)
shows how to install it step by step, also when Windows or macOS warns about a new program. Not yet tried on many Windows
computers: please [report problems](https://github.com/mohakamran/michi-driving-simulator/issues).

## Get the code

Everything is in this one repository: **the game** (`michi-cpp`, C++) and **the website** (`frontend`).

| You want | Do this |
| --- | --- |
| To play | Use the downloads above. You do not need the code |
| Everything: game and website | **Code → Download ZIP** at the top of this page, or `git clone https://github.com/mohakamran/michi-driving-simulator.git` |
| Only the game | The three lines below. They leave out the website |

```bash
git clone --filter=blob:none --sparse https://github.com/mohakamran/michi-driving-simulator.git
cd michi-driving-simulator
git sparse-checkout set michi-cpp
```

The maps, models and voices are too big for Git. One command fetches them together with the two libraries (Filament and
Dear ImGui), and two more build and pack the game. On a Mac:

```bash
cd michi-cpp
tools/setup.sh && ./build.sh && mac/package.sh
open dist/MICHI.app
```

On Windows, with what to install first: [step by step](https://michi-driving-sim.vercel.app/install). How to change the game, with
a first example: [for developers](https://michi-driving-sim.vercel.app/developers).

## Controls

| Key | Action |
| --- | --- |
| W / S (↑ / ↓) | Accelerate / brake; when stopped, hold S to reverse |
| A / D (← / →) | Steer |
| Q / E | Signal left / right; on foot, E uses a petrol pump, shop till, vending machine, phone or crossing button |
| L / K / U | Headlights · high beam · horn or bell |
| Z / X / G | Look left / right / behind |
| C / P | Camera (11 views) · parking camera |
| I / Shift | Key and engine · select D, side stand, or your own clutch |
| Space · , / . | Parking brake · gear down / up |
| F · J | Get out or in (at 0 km/h) · take a job |
| T / Y | Time of day / weather in a free drive |
| M · N · H · Esc | Big map · mute · all keys · menu |

## What is where

| Folder | Holds |
| --- | --- |
| [`michi-cpp`](michi-cpp/README.md) | The game, its tests, and the workshop that builds the maps and models |
| `frontend` | The website: guide, rules, downloads. There is no game in it, and the game does not need it |
| [`docs`](docs/ARCHITECTURE.md) | How the game is designed, and [how one change reaches every version](docs/ONE-PRODUCT.md) |

## Notes

MICHI is an independent project for learning. The rules and fines are a simplified reference, not legal advice, and the
game has not been validated against real driving.

## Contributing and licence

Open source under the [MIT licence](LICENSE). The 3-D models have licences of their own, listed in [CREDITS.md](CREDITS.md);
one (the Alphard minivan) is for non-commercial use only. Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md)
and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems as described in [SECURITY.md](SECURITY.md).
