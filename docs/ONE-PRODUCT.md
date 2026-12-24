# One product: MICHI in C++

A plan, not yet carried out. Written 25 December 2026.

## What each version is for

| | Who it is for | Made with | Where it runs |
| --- | --- | --- | --- |
| **MICHI, the 3-D game** | Players, driving learners, schools | C++ (`michi-cpp/`) | Windows and Mac |
| **MICHI online, for research** | Researchers, and a quick try without installing | The browser version (`frontend/`) | Computers and tablets |

Phones are not supported. The website stays as ordinary web pages; it explains and hands out the game.

New game features go into C++ only. The browser version keeps what research needs (experiments, telemetry, data files,
reports) and gets corrections, not a second copy of every feature. The documentation is about C++, with one chapter for
the browser version.

## Where the C++ game stands

- About 7,800 lines. The simulation (`src/sim`) has no graphics and nothing from the Mac in it, so Windows can use it as it is.
- Made for the Mac only: the window, the sound, the USB wheels, the dashboard drawing and the picture loading. Windows needs its own of each.
- The maps and vehicles are still exported from the browser version. That has to turn round, or developers cannot change a map without it.
- The Mac game is 141 MB to download and 471 MB unpacked: maps and vehicles 309, light and sky 123, surfaces 19, voice 10.
- Only in the browser version today: experiments, PDF reports, missions, skill tests, shops.

## Steps, in order

1. **Windows game.** Window, sound, wheels and text for Windows; built and tested on GitHub's Windows machines, because a
   Mac cannot build it. Done when an installer comes out and a drive runs on a Windows computer.
2. **Smaller files.** Compressed pictures and skies, for a quicker start and less memory. The large assets go into the
   release, not into the Git history, where every old copy would stay for ever.
3. **Change-over.** The Download page hands out the C++ game. Until then it hands out the present one.
4. **Data for developers.** Maps, vehicles, rules and lessons as readable files next to the C++ code, with a check that
   finds mistakes. The Developers and Docs pages are then rewritten for C++, in English and Japanese.
5. **Missing features.** Missions, skill tests and shops in C++, then the data files for teachers.
6. **C++ in the browser (a trial).** The graphics engine can be built for browsers. The trial is one map on a normal
   computer and an iPad. If it runs well and loads in reasonable time, it replaces the present browser version and there is
   truly one technology. If it does not, the browser version stays for research.

## For schools

- One installer on a USB stick; no internet, account or administrator password.
- A quiet installation for a whole computer room (the present Windows installer can already do this).
- A teacher's setting that fixes language, map, lessons and difficulty.
- Results per learner as a file the teacher can open. Nothing leaves the computer.
- Must be settled first: the Alphard model may only be used non-commercially, so it has to go if MICHI is ever sold. The
  paid certificates that remove the warning when installing (Windows and Apple) are worth it for schools.
- MICHI has not been validated against real driving. It prepares for lessons; it does not replace them.

## What needs a decision from the owner

- Putting the C++ code into the public repository.
- Downloading Filament for Windows (873.6 MB) on GitHub's machine, not on this computer.
- Later, for step 6: downloading Emscripten and the Filament source.
