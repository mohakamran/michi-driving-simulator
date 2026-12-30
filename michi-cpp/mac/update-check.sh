#!/bin/bash
# A real update on the Mac, in a folder of its own: an old copy of dist/MICHI.app updates itself from this computer. After mac/package.sh and mac/dmg.sh:
#   mac/update-check.sh [dist/MICHI-Mac.dmg]
cd "$(dirname "$0")/.."
dmg=${1:-dist/MICHI-Mac.dmg}
D=$(mktemp -d)/check; mkdir -p "$D/web" "$D/games"
ditto dist/MICHI.app "$D/games/MICHI.app"
R=$D/games/MICHI.app/Contents/Resources/assets
want=$(grep '^build ' "$R/version.txt")
printf 'build 1\nversion old\n' > "$R/version.txt"
codesign --force --deep -s - "$D/games/MICHI.app" 2> /dev/null
cp "$dmg" "$D/web/MICHI-Mac.dmg"
tools/update-note.sh "$dmg" dist/MICHI.app/Contents/Resources/assets/version.txt > "$D/web/update-mac.txt"
python3 -m http.server 8123 --bind 127.0.0.1 --directory "$D/web" > /dev/null 2>&1 & web=$!
sleep 1
mkdir -p shots run; printf 'quality 0\nvolume 0\nfullscreen 0\n' > run/up.txt
P=$PWD
MICHI_SETTINGS=$P/run/up.txt MICHI_UPDATE_URL=http://127.0.0.1:8123/ "$D/games/MICHI.app/Contents/MacOS/MICHI" --size 960x600 --play "update; shot $P/shots/update.jpg; restart" > shots/update.log 2>&1
grep -E "^(update|restart)" shots/update.log
r=1
for i in $(seq 1 40); do grep -q "$want" "$R/version.txt" 2> /dev/null && pgrep -f "$D/games/MICHI.app/Contents/MacOS/MICHI" > /dev/null && r=0 && break; sleep .5; done
sleep 2; kill $web
pkill -f "$D/games/MICHI.app/Contents/MacOS/MICHI"
ls -A "$D/games"
[ $r = 0 ] && codesign --verify --deep "$D/games/MICHI.app" && echo "updated from inside the game, and opened again" || { echo "the update did not arrive"; r=1; }
rm -rf "$D" # made by this script
exit $r
