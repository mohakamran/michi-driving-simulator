#!/bin/bash
# Gives players the newest game, in one command:   ./release.sh
#   1. builds the Mac game here, checks the rules on all maps and plays the game once
#   2. uploads new maps, models or voices, if there are any
#   3. pushes your commits to main: GitHub builds, plays and publishes the Windows game, and the website updates itself
#   4. uploads the Mac game, and puts it in place of the old one once it is complete
# The Mac game is one file for Apple and Intel Macs. Commit your work first. Needs a Mac with an Apple chip and the GitHub CLI (gh), signed in.
set -eo pipefail
cd "$(dirname "$0")"
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
R=mohakamran/michi-driving-simulator
t0=$SECONDS
say() { printf '\n[%d:%02d] %s\n' $(((SECONDS - t0) / 60)) $(((SECONDS - t0) % 60)) "$1"; }
stop() { echo "Stopped: $1" >&2; exit 1; }

[ -z "$(git status --porcelain)" ] || stop "commit your changes first"
git fetch -q origin
git merge-base --is-ancestor origin/main HEAD || stop "main on GitHub has newer commits; merge them first"
if git log --format=%B origin/main..HEAD | grep -i "co-authored-by"; then stop "a commit names a co-author"; fi

say "Building the Mac game and checking the rules"
mkdir -p michi-cpp/build
michi-cpp/tests/run.sh > michi-cpp/build/rules.log 2>&1 & rules=$!
michi-cpp/tools/filament-intel.sh | tail -1 # only the first time
michi-cpp/build.sh both | tail -1
michi-cpp/mac/package.sh
lipo michi-cpp/dist/MICHI.app/Contents/MacOS/MICHI -verify_arch arm64 x86_64 || stop "the Mac game is not for every Mac"
wait $rules || { tail -40 michi-cpp/build/rules.log; stop "a rule check failed"; }
grep passed michi-cpp/build/rules.log
say "Playing it once"
michi-cpp/tests/look.sh dist/MICHI.app/Contents/MacOS/MICHI > michi-cpp/build/look.log 2>&1 || { tail -30 michi-cpp/build/look.log; stop "the game did not play"; }
michi-cpp/mac/dmg.sh
michi-cpp/tools/update-note.sh michi-cpp/dist/MICHI-Mac.dmg michi-cpp/dist/MICHI.app/Contents/Resources/assets/version.txt > michi-cpp/dist/update-mac.txt
say "Updating an old game to this one"
michi-cpp/mac/update-check.sh | tail -1 | grep "opened again" || stop "the game could not update itself"

say "Maps, models and voices"
michi-cpp/tools/put-assets.sh
if [ -n "$(git status --porcelain michi-cpp/assets.version)" ]; then git commit -qm "New game files" michi-cpp/assets.version; fi

say "Pushing: GitHub now makes the Windows game"
git push -q origin HEAD:main

say "Uploading the Mac game"
new=MICHI-Mac-new.dmg
mv michi-cpp/dist/MICHI-Mac.dmg "michi-cpp/dist/$new"
gh release upload game-preview "michi-cpp/dist/$new" --repo $R --clobber
rm "michi-cpp/dist/$new"
id() { gh api "repos/$R/releases/tags/game-preview" -q ".assets[] | select(.name == \"$1\") | .id"; }
fresh=$(id "$new"); old=$(id MICHI-Mac.dmg)
[ -n "$fresh" ] || stop "the upload is missing"
[ -z "$old" ] || gh api -X DELETE "repos/$R/releases/assets/$old"
gh api -X PATCH "repos/$R/releases/assets/$fresh" -f name=MICHI-Mac.dmg -f label="MICHI-Mac.dmg ($(git rev-parse --short HEAD))" -q '"\(.label) is up"'
gh release upload game-preview michi-cpp/dist/update-mac.txt --repo $R --clobber # from now on "Check for updates" in the game finds it

say "Done. The Windows game follows by itself; see how far it is with:  gh run list --repo $R --workflow game.yml --limit 1"
