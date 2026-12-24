#!/bin/bash
# Makes dist/MICHI-Mac.dmg from dist/MICHI.app (after mac/package.sh).
set -e
cd "$(dirname "$0")/.."
rm -rf dist/dmg && mkdir dist/dmg
cp -R dist/MICHI.app dist/dmg/
ln -s /Applications dist/dmg/Applications
rm -f dist/MICHI-Mac.dmg
hdiutil create -volname MICHI -srcfolder dist/dmg -fs HFS+ -format UDZO -ov -quiet dist/MICHI-Mac.dmg
rm -rf dist/dmg
ls -lh dist/MICHI-Mac.dmg
