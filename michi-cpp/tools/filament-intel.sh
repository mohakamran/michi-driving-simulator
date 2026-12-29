#!/bin/bash
# Filament for Macs with an Intel processor. Google's ready-made package holds only the libraries for Apple chips, so this
# builds the Intel ones from Filament's source code, once (about 20 minutes, 3 GB while it works; needs Rosetta).
# mac/package.sh then makes one game for both kinds of Mac:  tools/setup.sh; tools/filament-intel.sh; ./build.sh; mac/package.sh
set -eo pipefail
cd "$(dirname "$0")/.."
FILAMENT=1.82.0
OUT=$PWD/third_party/filament/lib/x86_64
[ ! -f "$OUT/libfilament.a" ] || { echo "Already there: $OUT"; exit 0; }
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
S=${FILAMENT_SOURCE:-$PWD/build/filament-$FILAMENT}
if [ ! -f "$S/CMakeLists.txt" ]; then
  mkdir -p build
  curl -fL --retry 3 "https://github.com/google/filament/archive/refs/tags/v$FILAMENT.tar.gz" | tar -xz -C build
fi
B=$S/out/intel
cmake -G Ninja -S "$S" -B "$B" -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_ARCHITECTURES=x86_64 -DCMAKE_OSX_DEPLOYMENT_TARGET=11.0 \
  -DCMAKE_POLICY_VERSION_MINIMUM=3.5 -DFILAMENT_SKIP_SAMPLES=ON -DFILAMENT_SKIP_SDL2=ON -DFILAMENT_ENABLE_LTO=OFF
# Only what the game links: the same names as in CMakeLists.txt
LIBS="filament backend bluegl bluevk filabridge filaflat utils geometry ktxreader image ibl smol-v absl zstd meshoptimizer mikktspace perfetto basis_transcoder"
have=$(ninja -C "$B" -t targets all | cut -d: -f1)
want=()
for l in $LIBS; do if grep -qx "$l" <<< "$have"; then want+=("$l"); fi; done
ninja -C "$B" -j "${JOBS:-6}" "${want[@]}"
mkdir -p "$OUT"
find "$B" -name '*.a' -exec cp {} "$OUT/" \;
absl=$(find "$B" -name 'libabsl_*.a')
if [ -n "$absl" ]; then # Google's package joins abseil's many small libraries into one
  libtool -static -no_warning_for_no_symbols -o "$OUT/libabseil.a" $absl && rm -f "$OUT"/libabsl_*.a
fi
ls -lh "$OUT/libfilament.a"
