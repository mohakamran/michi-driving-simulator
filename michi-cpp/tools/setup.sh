#!/bin/bash
# Fetches everything the game needs besides its code: Filament 1.82.0, Dear ImGui 1.92.5, and the maps, models, skies and
# voices. For a Mac, and for Windows in "Git Bash". What is already there stays; run it again if it was interrupted.
set -eo pipefail
cd "$(dirname "$0")/.."
FILAMENT=1.82.0 IMGUI=1.92.5
case "$(uname -s)" in Darwin) os=mac ;; MINGW* | MSYS* | CYGWIN*) os=windows ;; *) echo "The game is built on a Mac or on Windows." >&2; exit 1 ;; esac
mkdir -p third_party build
if [ ! -d third_party/filament/include ]; then
  echo "Filament $FILAMENT, the graphics engine"
  t=third_party/new; rm -rf $t; mkdir $t
  curl -fL --retry 3 -o build/filament.tgz "https://github.com/google/filament/releases/download/v$FILAMENT/filament-v$FILAMENT-$os.tgz"
  if [ $os = mac ]; then tar -xzf build/filament.tgz -C $t
  else tar -xzf build/filament.tgz -C $t --wildcards '*include/*' '*bin/matc.exe' '*lib/x86_64/mt/*'; fi
  [ -d $t/include ] || { mv $t/*/* $t/; }
  rm -rf third_party/filament; mv $t third_party/filament; rm build/filament.tgz
fi
if [ ! -f third_party/imgui/imgui.h ]; then
  echo "Dear ImGui $IMGUI, the menus"
  mkdir -p third_party/imgui
  curl -fsSL --retry 3 "https://github.com/ocornut/imgui/archive/refs/tags/v$IMGUI.tar.gz" | tar -xz -C third_party/imgui --strip-components=1
fi
if [ ! -f assets/data/map.json ]; then echo "Maps, models, skies and voices"; tools/get-assets.sh; fi
echo "Ready. Now build the game: $([ $os = mac ] && echo './build.sh' || echo 'windows\build.bat')"
