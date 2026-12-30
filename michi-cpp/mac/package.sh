#!/bin/bash
# Makes MICHI.app, ready to open: mac/package.sh  (build first; after ./build.sh both it runs on Apple and Intel Macs)
set -e
cd "$(dirname "$0")/.."
A=dist/MICHI.app
rm -rf "$A" # only ever made by this script
mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources"
I=build/intel/MICHI.app/Contents/MacOS/MICHI
if [ -f $I ]; then lipo -create build/rel/MICHI.app/Contents/MacOS/MICHI $I -output "$A/Contents/MacOS/MICHI" # one game for every Mac
else cp build/rel/MICHI.app/Contents/MacOS/MICHI "$A/Contents/MacOS/"; fi
strip -x "$A/Contents/MacOS/MICHI"
cp mac/Info.plist "$A/Contents/"
cp mac/icon.icns "$A/Contents/Resources/icon.icns"
cp -R assets "$A/Contents/Resources/assets"
tools/stamp.sh "$A/Contents/Resources/assets"
codesign --force --deep -s - "$A"
codesign --verify --deep "$A" && du -sh "$A"
