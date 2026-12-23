#!/bin/bash
# Builds desktop/out/MICHI-Mac.dmg (Apple silicon + Intel) from the web build in frontend/dist.
#   cd frontend && npx vite build && cd .. && bash desktop/mac/build.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT=desktop/out/mac
APP="$OUT/MICHI.app"
rm -rf "$OUT" && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
node desktop/copy-web.mjs "$APP/Contents/Resources/web"
for A in arm64 x86_64; do swiftc -O -target "$A-apple-macos12" desktop/mac/main.swift -o "$OUT/michi-$A"; done
lipo -create "$OUT/michi-arm64" "$OUT/michi-x86_64" -output "$APP/Contents/MacOS/MICHI"
cp desktop/icon.icns "$APP/Contents/Resources/icon.icns"
VERSION=$(node -p "require('./frontend/package.json').version")
sed "s/@VERSION@/$VERSION/g" desktop/mac/Info.plist > "$APP/Contents/Info.plist"
# Ad-hoc signature: free, but macOS asks the player to confirm the first start (no paid Apple account).
codesign --force --deep --sign - "$APP"
rm "$OUT"/michi-*
# The disk image players open: MICHI next to a shortcut to the Applications folder, to drag it onto.
ln -s /Applications "$OUT/Applications"
rm -f desktop/out/MICHI-Mac.dmg
hdiutil create -volname MICHI -srcfolder "$OUT" -fs HFS+ -format UDZO -imagekey zlib-level=9 -ov -quiet desktop/out/MICHI-Mac.dmg
rm "$OUT/Applications"
ls -lh desktop/out/MICHI-Mac.dmg
