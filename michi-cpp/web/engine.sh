#!/bin/bash
# Makes what the browser version is built with, into third_party/web: Emscripten, and Filament compiled for WebAssembly.
# Runs on Mac and on Windows (Git Bash); see .github/workflows/web-game.yml. Filament's own package supplies its helper tools and headers.
set -e
cd "$(dirname "$0")/.."
V=1.82.0 EM=5.0.4 X=
full() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else echo "$1"; fi; }
case "$(uname)" in MINGW* | MSYS*) X=.exe ;; esac
mkdir -p third_party/web build && cd third_party/web
[ -d emsdk ] || { curl -fsSL --retry 3 https://github.com/emscripten-core/emsdk/archive/refs/tags/$EM.tar.gz | tar -xz && mv emsdk-$EM emsdk; }
(cd emsdk && ./emsdk install $EM && ./emsdk activate $EM) | tail -3
rm -rf emsdk/downloads
source emsdk/emsdk_env.sh >/dev/null 2>&1
S=$PWD/../../build/filament-src
[ -d "$S" ] || { mkdir -p "$S" && curl -fsSL --retry 3 https://codeload.github.com/google/filament/tar.gz/refs/tags/v$V | tar -xz -C "$S" --strip-components=1 || [ -f "$S/CMakeLists.txt" ]; } # Windows cannot make its few symbolic links
# Git Bash is only the shell here, the tools are Windows' own: Filament need not refuse it
sed 's/ENV{MSYSTEM}/ENV{MICHI_NONE}/g' "$S/CMakeLists.txt" > "$S/x" && mv "$S/x" "$S/CMakeLists.txt"
# Tools made for this computer, instead of compiling them first
mkdir -p "$S/host"
for t in matc cmgen filamesh mipgen resgen uberz glslminifier; do
  echo "if(NOT TARGET $t)"
  echo "add_executable($t IMPORTED GLOBAL)"
  echo "set_target_properties($t PROPERTIES IMPORTED_LOCATION \"$(full "$PWD/../filament/bin/$t$X")\")"
  echo "endif()"
done > "$S/host/ImportExecutables-Prebuilt.cmake"
cmake -G Ninja -S "$(full "$S")" -B "$(full "$S/out")" -DCMAKE_TOOLCHAIN_FILE="$(full "$PWD/emsdk")/upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake" -DCMAKE_BUILD_TYPE=Release -DWASM=1 -DFILAMENT_IMPORT_PREBUILT_EXECUTABLES_DIR=host
ninja -C "$S/out" filament ktxreader image ibl geometry
rm -rf lib && mkdir lib
find "$S/out" -name '*.a' -exec cp {} lib/ \;
cp "$S/third_party/stb/stb_image.h" .
ls -la lib
