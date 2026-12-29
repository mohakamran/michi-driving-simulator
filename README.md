<div align="center">

<img src="frontend/public/img/michi-badge-512.png" width="150" alt="MICHI badge">

# MICHI 道

**Drive in Japan. A free 3-D driving game for Windows and Mac.**

[**⬇ Download the game**](https://michi-driving-sim.vercel.app/downloads) · [**Website**](https://michi-driving-sim.vercel.app) · [**🎬 Trailer, 1 minute**](https://michi-driving-sim.vercel.app/video/michi-release.mp4)

[![The trailer of MICHI](frontend/public/img/trailer.jpg)](https://michi-driving-sim.vercel.app/video/michi-release.mp4)

</div>

Four Japanese worlds, twenty vehicles, real road rules, and an instructor beside you when you want one.
Trains with closing level crossings, police, flyovers, jobs and all kinds of weather. Free and open source.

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
| **Four maps** | Driving school, town, countryside with a mountain road, and a big city with six-lane avenues, flyovers and slopes |
| **20 vehicles** | 12 cars, 4 motorbikes and scooters, 4 bicycles, each with its own weight, tyre grip, dashboard and engine sound |
| **Lessons** | 22 lessons in the order of a Japanese driving school, 15 challenges, a speaking instructor and questions as in the written test |
| **Trains** | A railway loops round every map, with trains of many colours and lengths: bells ring, barriers close, everybody waits |
| **Junctions** | Signals with arrows, and scramble crossings where all walkers go together |
| **Japanese rules** | Points and fines as published by the police, for cars, motorcycles, scooters and bicycles |
| **Police** | Hurt somebody in the town, countryside or city and a patrol car comes after you. Arrested: game over |
| **On foot** | Stop, get out and walk. Then the rules for pedestrians apply |
| **Jobs** | Passengers, parcels and medicine for money; paint for your car |
| **Weather** | Five times of day; clear, rain, fog and snow |
| **Controls** | Keyboard, game controller, or steering wheel with pedals |
| **Languages** | English and Japanese |

![A train at a closed level crossing](frontend/public/img/world/train.jpg)

## Download

| Download | Needs |
| --- | --- |
| [**MICHI-Setup.exe**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Setup.exe) (about 110 MB) | Windows 10 or 11, 64-bit |
| [**MICHI-Mac.dmg**](https://github.com/mohakamran/michi-driving-simulator/releases/download/game-preview/MICHI-Mac.dmg) (about 165 MB) | A Mac with Apple silicon (M1 or newer), macOS 13 or later |

Free, without an account, and without internet while you play. The [Download page](https://michi-driving-sim.vercel.app/downloads)
shows how to install it step by step, also when Windows or macOS warns about a new program. Not yet tried on many Windows
computers: please [report problems](https://github.com/mohakamran/michi-driving-simulator/issues).

Code and how to build it: [michi-cpp](michi-cpp/README.md). How one change reaches every version: [docs/ONE-PRODUCT.md](docs/ONE-PRODUCT.md).

## Controls

| Key | Action |
| --- | --- |
| W / S (↑ / ↓) | Accelerate / brake; when stopped, hold S to reverse |
| A / D (← / →) | Steer |
| Q / E | Signal left / right |
| L / K / U | Headlights · high beam · horn or bell |
| Z / X / G | Look left / right / behind |
| C / O | Camera (11 views) · back camera |
| Space · , / . | Parking brake · gear down / up |
| F · J | Get out or in (at 0 km/h) · take a job |
| T / Y | Time of day / weather in a free drive |
| M · N · H · Esc | Map · mute · all keys · menu |

## What is where

| Folder | Holds |
| --- | --- |
| [`michi-cpp`](michi-cpp/README.md) | The game, its tests, and the workshop that builds the maps and models |
| `frontend` | The website: guide, rules, downloads. There is no game in it |
| [`docs`](docs/ARCHITECTURE.md) | How the game is designed, and [how one change reaches every version](docs/ONE-PRODUCT.md) |

Build it yourself: [step by step](https://michi-driving-sim.vercel.app/install) · [for developers](https://michi-driving-sim.vercel.app/developers)

## Notes

MICHI is an independent project for learning. The rules and fines are a simplified reference, not legal advice, and the
game has not been validated against real driving.

## Contributing and licence

Open source under the [MIT licence](LICENSE). The 3-D models have licences of their own, listed in [CREDITS.md](CREDITS.md);
one (the Alphard minivan) is for non-commercial use only. Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md)
and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems as described in [SECURITY.md](SECURITY.md).
