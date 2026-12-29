# One product: MICHI in C++

There is one game, in C++ (`michi-cpp/`), for Windows and Mac. The website (`frontend/`) explains it and hands it out; it
holds no game. Phones, tablets and browsers are not supported.

## One change, every version

A change is written once. `.github/workflows/game.yml` takes it to both systems:

1. **rules**: the simulation is checked. If a check fails, nothing is built.
2. **mac** and **windows**: the same code is built on both. Each game is then played by a script, which must drive the car
   and take the pictures. The pictures can be looked at on the run's page.
3. **publish**: only from `main`, and only when both work, the two installers replace the old ones in one release. Mac and
   Windows can therefore never offer different versions. The Download page always points at that release.

| Changed | Also do |
| --- | --- |
| Code in `michi-cpp/src` | `tests/run.sh`, then the guide on the website if the player notices it |
| A map, vehicle, lesson, rule or fine (`michi-cpp/workshop`) | `npm test` there, export (see `michi-cpp/README.md`), `node tools/site-data.mjs` |
| Anything in `michi-cpp/assets` | `tools/put-assets.sh`, and commit `assets.version` with the change |
| What the instructor says | `tools/record-voice.py`, then `tools/put-assets.sh` |

## Next

- Try the Windows game and real steering wheels on players' computers.
- For schools: a quiet installation for a whole room, a teacher's setting for map, lesson and language, and results as a
  file the teacher can open.
- Paid certificates (Windows and Apple) would remove the warning when installing.
- The Alphard model may only be used non-commercially, so it has to go if MICHI is ever sold.
- MICHI has not been validated against real driving. It prepares for lessons; it does not replace them.
