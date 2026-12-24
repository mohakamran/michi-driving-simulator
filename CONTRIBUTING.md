# Contributing to MICHI 道

Thank you for wanting to help! MICHI is open source (MIT licence) and contributions are welcome:
bug reports, new rules, maps, vehicles, translations, research features and fixes.

## How changes get in

Nobody pushes straight to `main`. Every change from a contributor goes through a pull request:

1. **Fork** the repository on GitHub and clone your fork.
2. Create a branch: `git checkout -b fix/short-description`.
3. Make your change, then run the checks below.
4. Push the branch to your fork and open a **pull request** against `main`.
5. The maintainer reviews it. Automated tests run once the maintainer allows
   them for your pull request. Only after approval is it merged — and only a merge to `main`
   updates the live site and the game for Windows and Mac.

Small, focused pull requests are reviewed fastest. For a large change (a new map, a new mode),
please open an issue first so we can agree on the approach.

## Running it locally

You need Node.js 20.19 or newer (or 22.12 or newer). Step by step for Windows, Mac and Linux, with
answers to common problems: <https://michi-driving-sim.vercel.app/install>.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Before opening a pull request:

```bash
npm test           # unit and integration tests (Vitest)
npm run build      # type-check, production build and the offline zip
```

For the C++ game (`michi-cpp/`), run `michi-cpp/tests/run.sh`. GitHub then builds and plays the Mac and the Windows game
from your change; you do not need both computers. See [One change, every version](docs/ONE-PRODUCT.md).

## Guidelines

- **TypeScript, no new dependencies** unless discussed first — the simulator is self-contained.
- **Free assets with credit.** You may add models, textures and sounds whose licence allows free
  use and sharing (CC0, CC BY, …). Put the author, link and licence in
  `CREDITS.md` and `src/simulation/vehicles/credits.ts`. Keep files small: `node scripts/optimize-models.mjs` in `frontend/` shrinks them.
- **Japanese rules must have a source.** When you add or change a traffic rule, fine or point
  value, link the National Police Agency or prefectural police page in the pull request.
- **English and Japanese.** User-facing text uses `t('English', '日本語')`. If you cannot write
  Japanese, leave a clear English string and say so in the pull request.
- **Spoken lines.** The instructor's voice is recorded. After changing what is said, run
  `scripts/record-voice.py` (see "Add a lesson" in the developer guide), or say in the pull request that
  the new lines still need recording: until then the computer's own voice reads them.
- **Tests.** New rules, scoring and physics changes need a test in `frontend/tests/`.
- The developer guide (`/developers` on the site) explains the code layout and how to add
  vehicles, maps, rules and research events.

## Reporting bugs and ideas

Use **Issues → New issue** and pick *Bug report* or *Feature request*. For a bug, say what you
did, what you expected, what happened, and your browser and device. A screenshot helps.

By contributing you agree that your contribution is licensed under the MIT licence of this
project and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
