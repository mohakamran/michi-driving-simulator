#!/bin/bash
# Plays the finished game by script and keeps the pictures: tests/look.sh path/to/MICHI   (the same on every system)
cd "$(dirname "$0")/.."
mkdir -p shots run
export MICHI_LOG=1
printf 'quality 0\ntraffic 1\npeople 1\ncamera 1\nvolume 0\n' > run/en.txt
printf 'quality 0\ntraffic 1\npeople 1\ncamera 0\nvolume 0\nja 1\n' > run/ja.txt
fail=0
go() { # name, settings, script
  local r i
  for i in 1 2 3 4; do # GitHub's Windows computers have no graphics chip, and the software that draws there (SwiftShader) sometimes stops by itself: then again
    MICHI_SETTINGS=run/$2.txt "$MICHI" --assets assets --size 960x600 --play "$3" > shots/$1.log 2>&1
    r=$?
    [ $r != 0 ] && grep -q "IN GENERATED SHADER CODE" shots/$1.log || break
    echo "== $1: the software graphics driver stopped (try $i)"
  done
  echo "== $1: exit $r"; tail -12 shots/$1.log; [ $r = 0 ] || fail=1
}
MICHI=$1
go drive en "shot shots/menu.jpg; lesson -1; wait .3; shot shots/driver.jpg; hold up; wait 1.2; info; shot shots/moving.jpg; free up; tap m; wait .2; shot shots/map.jpg; tap m; memory" &
go japanese ja "shot shots/ja-menu.jpg; page 5; wait .1; shot shots/ja-controls.jpg; page 4; wait .1; shot shots/ja-options.jpg; page 16; wait .1; shot shots/ja-exam.jpg; lesson -1; wait .3; shot shots/ja-chase.jpg" &
wait
grep -qE "[1-9][0-9.]* km/h gear D" shots/drive.log || { echo "the car did not drive"; fail=1; }
for p in menu driver moving map ja-menu ja-controls ja-options ja-exam ja-chase; do
  [ "$(wc -c < shots/$p.jpg 2>/dev/null || echo 0)" -gt 20000 ] || { echo "picture $p is missing or empty"; fail=1; }
done
exit $fail
