#!/bin/bash
# Builds the game: ./build.sh   (then mac/package.sh makes dist/MICHI.app)
set -e
cd "$(dirname "$0")"
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
[ -f build/rel/build.ninja ] || cmake -G Ninja -S . -B build/rel -DCMAKE_BUILD_TYPE=Release
ninja -C build/rel
