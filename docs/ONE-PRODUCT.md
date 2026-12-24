# One product: MICHI in C++

A plan, being carried out. Written 25 December 2026.

## One change, every version

A change to the C++ game is written once. `.github/workflows/game.yml` takes it to every desktop system:

1. **rules**: the simulation is checked. If a check fails, nothing is built.
2. **mac** and **windows**: the same code is built on both. Each game is then played by a script, which must drive the car
   and take the pictures. The pictures can be looked at on the run's page.
3. **publish**: only from `main`, and only when both work, the two installers go into one release. Mac and Windows can
   therefore never offer different versions.

Changed a map, model, sky or voice? Run `michi-cpp/tools/put-assets.sh` and commit `assets.version` with your change.

**The browser version is not part of this yet.** It is a separate program in TypeScript, so a change in C++ does not reach
it, and a change there does not reach the desktop games. Step 6 below closes that gap by building the C++ game for the
browser too, as one more job in the same workflow.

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
- Window, sound, USB wheels, instrument drawing and picture loading exist once for each system (`*_mac.mm`, `*_win.cpp`). Everything else is shared.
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

- For step 6: downloading Emscripten and the Filament source, on GitHub's machine. Filament's ready-made web package is for
  JavaScript only, so the engine has to be compiled for C++ in the browser.
- When the Download page changes over to the C++ game.
