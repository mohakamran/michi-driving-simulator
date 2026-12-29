#!/bin/bash
# Builds the game: ./build.sh   (then mac/package.sh makes dist/MICHI.app). For Apple and Intel Macs in one: ./build.sh both
set -e
cd "$(dirname "$0")"
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
[ -f build/rel/build.ninja ] || cmake -G Ninja -S . -B build/rel -DCMAKE_BUILD_TYPE=Release
ninja -C build/rel
if [ "$1" = both ]; then # for Macs with an Intel processor too: tools/filament-intel.sh first
  [ -f build/intel/build.ninja ] || cmake -G Ninja -S . -B build/intel -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_ARCHITECTURES=x86_64
  ninja -C build/intel
fi
