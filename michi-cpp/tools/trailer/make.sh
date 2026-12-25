#!/bin/bash
# Makes the trailer from the game as it is now (Mac).   make.sh WORK [draft | shots NAMES… | cut]
#   make.sh WORK            everything: the shots (about 8 minutes), the sound, the cut, the film and its picture
#   make.sh WORK draft …    three small stills of each shot in WORK/draft, to look at
#   make.sh WORK shots …    only these shots again;   make.sh WORK cut   only sound and cut again
# WORK is any folder outside the project with 4 GB free. PYTHON must name a Python with numpy.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); GAME=$(cd "$HERE/../.." && pwd); mkdir -p "$1/draft" "$1/shots"; W=$(cd "$1" && pwd); shift; WHAT=${1:-all}; [ $# -gt 0 ] && shift
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
PYTHON=${PYTHON:-python3}; export MICHI_SETTINGS=/dev/null
film() { "$W/build/MICHI.app/Contents/MacOS/MICHI" --assets "$GAME/assets" --shots "$HERE/shots.txt" "$@" </dev/null; }
if [ "$WHAT" != cut ]; then
  rm -rf "$W/src"; mkdir -p "$W/assets/mat"; cp -Rp "$GAME/src" "$GAME/shaders" "$GAME/CMakeLists.txt" "$W/"; [ -e "$W/third_party" ] || ln -s "$GAME/third_party" "$W/third_party"; [ -e "$W/mac" ] || ln -s "$GAME/mac" "$W/mac"; [ -e "$W/desktop" ] || ln -s "$GAME/../desktop" "$W/desktop"
  python3 "$HERE/prepare.py" "$W"; cp -p "$HERE"/film_mac.mm "$HERE"/filmsound_mac.mm "$W/src/"
  [ -f "$W/build/build.ninja" ] || cmake -G Ninja -S "$W" -B "$W/build" -DCMAKE_BUILD_TYPE=Release; ninja -C "$W/build" michi
fi
case $WHAT in draft) film --out "$W/draft" --draft "$@"; exit;; shots) film --out "$W/shots" "$@"; exit;; all) film --out "$W/shots";; esac
clang++ -std=c++20 -O2 -fobjc-arc -Wno-deprecated-declarations "$HERE/edit.mm" -o "$W/edit" -framework AVFoundation -framework AppKit -framework CoreMedia -framework CoreVideo -framework CoreText -framework AudioToolbox
mkdir -p "$W/voice"; for v in 48c423f7 17762ac6; do afconvert -f WAVE -d LEF32@48000 -c 1 "$GAME/assets/voice/en/$v.mp3" "$W/voice/$v.wav"; done # "Hello, and welcome!" "First, look all round the car."
"$PYTHON" -I "$HERE/music.py" "$HERE/film.txt" "$W/shots" "$W/voice" "$W/sound.wav"
"$W/edit" --film "$HERE/film.txt" --shots "$W/shots" --logo "$GAME/assets/logo" --page "$HERE/download-page.jpg" --poster c7 .5 "$W/michi-release.jpg" --out "$W/master.mov"
"$W/edit" --finish "$W/master.mov" "$W/sound.wav" "$W/michi-release.mp4" 3000000
"$W/edit" --check "$W/michi-release.mp4"; "$W/edit" --frames "$W/michi-release.mp4" 1 6 "$W/sheet.jpg"
echo "Look at $W/sheet.jpg, then copy michi-release.mp4 to frontend/public/video and michi-release.jpg to frontend/public/img/trailer.jpg"
