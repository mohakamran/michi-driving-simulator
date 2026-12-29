# Contributing to MICHI 道

Thank you for wanting to help! MICHI is open source (MIT licence) and contributions are welcome:
bug reports, new rules, maps, vehicles, translations and fixes.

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

## Building it

The game is in `michi-cpp/`: [how to build it](michi-cpp/README.md), step by step at <https://michi-driving-sim.vercel.app/install>.
Before opening a pull request:

```bash
michi-cpp/tests/run.sh                            # rules, traffic, trains, lessons
cd michi-cpp/workshop && npm install && npm test  # after changing a map
cd frontend && npm install && npm test && npm run build   # after changing the website
```

GitHub then builds and plays the Mac and the Windows game from your change; you do not need both computers.
See [One change, every version](docs/ONE-PRODUCT.md).

## Guidelines

- **Free assets with credit.** You may add models, textures and sounds whose licence allows free use and sharing
  (CC0, CC BY, …). Put the author and licence in `CREDITS.md` and `michi-cpp/assets/credits.txt`. Keep files small.
- **Japanese rules must have a source.** When you add or change a traffic rule, fine or point value, link the National
  Police Agency or prefectural police page in the pull request.
- **English and Japanese.** Every text the player sees exists in both. If you cannot write Japanese, leave a clear
  English text and say so in the pull request.
- **Spoken lines.** The instructor's voice is recorded with `michi-cpp/tools/record-voice.py`. Say in the pull request
  when new lines still need recording: until then the computer's own voice reads them.
- **Tests.** New rules, scoring, physics and research columns need a check in `michi-cpp/tests/sim_test.cpp`.
- **The website** follows the game: change its guide together with the feature, and run `node michi-cpp/tools/site-data.mjs`.

## Reporting bugs and ideas

Use **Issues → New issue** and pick *Bug report* or *Feature request*. For a bug, say what you
did, what you expected, what happened, and your computer. A screenshot helps.

By contributing you agree that your contribution is licensed under the MIT licence of this
project and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## The website

`frontend/` is built with `npm run build`. After the normal build, `src/prerender.tsx` writes every page as a finished file in
English (`/docs`) and Japanese (`/ja/docs`), with its title, description, links between the languages and structured data, and
makes `sitemap.xml`, `robots.txt` and `llms.txt`. Titles, descriptions and the questions on the home page are in
`src/seo/meta.ts`; say only what is true of the game. A new page needs an entry there, or the tests fail.
