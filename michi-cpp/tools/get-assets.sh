#!/bin/bash
# Fetches the maps, models, skies and voices (about 140 MB) into assets/. They are too big for Git.
set -e
cd "$(dirname "$0")/.."
curl -fL --retry 3 -o build-assets.zip https://github.com/mohakamran/michi-driving-simulator/releases/download/game-assets/michi-assets.zip
unzip -qo build-assets.zip -d .
rm build-assets.zip
du -sh assets
