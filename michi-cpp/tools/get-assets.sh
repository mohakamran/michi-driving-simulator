#!/bin/bash
# Fetches the maps, models, skies and voices named in assets.version (about 140 MB) into assets/. They are too big for Git.
set -e
cd "$(dirname "$0")/.."
f=$(cat assets.version)
curl -fL --retry 3 -o build-assets.zip "https://github.com/mohakamran/michi-driving-simulator/releases/download/game-assets/$f"
# The logo and the credits come with Git
if command -v unzip >/dev/null; then unzip -qo build-assets.zip -d . -x 'assets/logo/*' assets/credits.txt
else tar=tar; [ -x /c/Windows/System32/tar.exe ] && tar=/c/Windows/System32/tar.exe; $tar -xf build-assets.zip --exclude 'assets/logo/*' --exclude assets/credits.txt; fi
rm build-assets.zip
du -sh assets
