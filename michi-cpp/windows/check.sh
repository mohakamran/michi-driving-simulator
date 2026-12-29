#!/bin/bash
# tests/look.sh on a Windows machine without a graphics chip: the browser's own software Vulkan (SwiftShader) draws the pictures.
cd "$(dirname "$0")/.."
mkdir -p run
printf 'quality 0\ntraffic 0\npeople 0\nfullscreen 0\n' > run/win.txt
C=$(dirname "$(find '/c/Program Files/Google/Chrome/Application' '/c/Program Files (x86)/Microsoft/Edge/Application' -name vk_swiftshader.dll 2>/dev/null | head -1)")
echo "software Vulkan: $C"
cp dist/MICHI/MICHI.exe build/win/MICHI.pdb "$C"/vk_swiftshader.dll "$C"/vk_swiftshader_icd.json "$C"/vulkan-1.dll run/
export VK_ICD_FILENAMES=$(cygpath -w "$PWD/run/vk_swiftshader_icd.json") MICHI_GRAPHICS=vulkan
mkdir -p shots
# The real window, with sound, wheels and menus: it must open, draw and close by itself.
( MICHI_LOG=1 MICHI_SETTINGS=run/win.txt timeout 240 run/MICHI.exe --assets assets --auto 12 > shots/window.log 2>&1; echo "== window: exit $?" >> shots/window.log ) &
timeout 780 bash tests/look.sh run/MICHI.exe
r=$?
wait
grep -h -A32 CRASH shots/*.log # where in the code it stopped, if it did
tail -15 shots/window.log
grep -q "window: exit 0" shots/window.log && grep -q "fps at" shots/window.log || { echo "the real window failed"; r=1; }
exit $r
