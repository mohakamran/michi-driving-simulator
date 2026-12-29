# One product: MICHI in C++

There is one game, in C++ (`michi-cpp/`), for Windows and Mac. The website (`frontend/`) explains it and hands it out; it
holds no game. Phones, tablets and browsers are not supported.

## One change, every version

A change is written once. Commit it, then run one command on a Mac:

```bash
./release.sh
```

1. The Mac game is built on that Mac. The rules are checked on all maps, and a script plays the game once. If anything
   fails, nothing is pushed or uploaded.
2. New maps, models or voices are uploaded, and the commits are pushed to `main`. Vercel then updates the website.
3. The Mac game is uploaded. It replaces the old one when the upload is complete, so the download link always works.
4. Meanwhile GitHub (`.github/workflows/game.yml`) checks, builds, plays and publishes the Windows game.

The two games go up separately, a few minutes apart. Each file on the release page names the commit it was built from.
If the Windows part fails, the old Windows game stays up until that is fixed.

| Changed | Also do |
| --- | --- |
| Code in `michi-cpp/src` | `tests/run.sh`, then the guide on the website if the player notices it |
| A map, vehicle, lesson, rule or fine (`michi-cpp/workshop`) | `npm test` there, export (see `michi-cpp/README.md`), `node tools/site-data.mjs` |
| Anything in `michi-cpp/assets` | Nothing: `release.sh` uploads it |
| What the instructor says | `tools/record-voice.py` |

## Next

- Try the Windows game and real steering wheels on players' computers.
- For schools: a quiet installation for a whole room, a teacher's setting for map, lesson and language, and results as a
  file the teacher can open.
- Paid certificates (Windows and Apple) would remove the warning when installing.
- The Alphard model may only be used non-commercially, so it has to go if MICHI is ever sold.
- MICHI has not been validated against real driving. It prepares for lessons; it does not replace them.
