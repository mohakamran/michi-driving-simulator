#!/bin/bash
# tests/look.sh on a Windows machine without a graphics chip: the browser's own software Vulkan (SwiftShader) draws the pictures.
cd "$(dirname "$0")/.."
mkdir -p run
printf 'quality 0\ntraffic 0\npeople 0\nfullscreen 0\n' > run/win.txt
C=$(dirname "$(find '/c/Program Files/Google/Chrome/Application' '/c/Program Files (x86)/Microsoft/Edge/Application' -name vk_swiftshader.dll 2>/dev/null | head -1)")
echo "software Vulkan: $C"
cp dist/MICHI/MICHI.exe "$C"/vk_swiftshader.dll "$C"/vk_swiftshader_icd.json "$C"/vulkan-1.dll run/
export VK_ICD_FILENAMES=$(cygpath -w "$PWD/run/vk_swiftshader_icd.json") MICHI_GRAPHICS=vulkan
mkdir -p shots
# The real window, with sound, wheels and menus: it must open, draw and close by itself.
( MICHI_LOG=1 MICHI_SETTINGS=run/win.txt timeout 240 run/MICHI.exe --assets assets --auto 12 > shots/window.log 2>&1; echo "== window: exit $?" >> shots/window.log ) &
timeout 780 bash tests/look.sh run/MICHI.exe
r=$?
wait
if grep -q "^" shots/drive.log && ! grep -q "km/h gear" shots/drive.log; then # it stopped on the way: where in the code?
  cp build/win/MICHI.pdb run/
  cdb="/c/Program Files (x86)/Windows Kits/10/Debuggers/x64/cdb.exe"
  [ -x "$cdb" ] && MICHI_SETTINGS=run/en.txt timeout 200 "$cdb" -g -G -lines -y run -c ".lines; .ecxr; r; kn 30; q" run/MICHI.exe --assets assets --size 960x600 --play "lesson -1; wait .3; hold up; wait 1.2; info" 2>&1 | grep -v "sampler\|^ModLoad\|^ *\[" | tail -60
fi
tail -15 shots/window.log
grep -q "window: exit 0" shots/window.log && grep -q "fps at" shots/window.log || { echo "the real window failed"; r=1; }
exit $r
