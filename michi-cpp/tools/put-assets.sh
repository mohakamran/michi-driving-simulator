#!/bin/bash
# After changing a map, model, sky or voice: publishes assets/ under a new name and writes that name into assets.version.
# Commit assets.version with your change, and every system is built with the new files. Needs the GitHub CLI, signed in.
set -e
cd "$(dirname "$0")/.."
sum=$(find assets -type f ! -path 'assets/mat/*' ! -path 'assets/logo/*' ! -name credits.txt ! -name .DS_Store -print0 | LC_ALL=C sort -z | xargs -0 shasum | shasum | cut -c1-8)
f=michi-assets-$sum.zip
[ "$f" = "$(cat assets.version)" ] && echo "nothing has changed" && exit
zip -qr -6 "build/$f" assets -x 'assets/mat/*' 'assets/logo/*' assets/credits.txt '*.DS_Store'
gh release upload game-assets "build/$f" --repo mohakamran/michi-driving-simulator
echo "$f" > assets.version
echo "now commit assets.version"
