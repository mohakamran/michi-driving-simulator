#!/bin/bash
# Makes MICHI.app, ready to open: mac/package.sh  (build first)
set -e
cd "$(dirname "$0")/.."
A=dist/MICHI.app
rm -rf "$A" # only ever made by this script
mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources"
cp build/rel/MICHI.app/Contents/MacOS/MICHI "$A/Contents/MacOS/"
strip -x "$A/Contents/MacOS/MICHI"
cp mac/Info.plist "$A/Contents/"
cp ../desktop/icon.icns "$A/Contents/Resources/icon.icns"
cp -R assets "$A/Contents/Resources/assets"
codesign --force --deep -s - "$A"
codesign --verify --deep "$A" && du -sh "$A"
