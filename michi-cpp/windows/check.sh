#!/bin/bash
# Plays the Windows game on a machine without a graphics chip: Chrome's own software Vulkan (SwiftShader) draws the pictures.
cd "$(dirname "$0")/.."
mkdir -p shots run
C=$(dirname "$(find '/c/Program Files/Google/Chrome/Application' '/c/Program Files (x86)/Microsoft/Edge/Application' -name vk_swiftshader.dll 2>/dev/null | head -1)")
echo "software Vulkan: $C"
cp dist/MICHI/MICHI.exe run/
cp "$C"/vk_swiftshader.dll "$C"/vk_swiftshader_icd.json "$C"/vulkan-1.dll run/
export VK_ICD_FILENAMES=$(cygpath -w "$PWD/run/vk_swiftshader_icd.json") MICHI_GRAPHICS=vulkan MICHI_LOG=1
printf 'quality 0\ntraffic 1\npeople 1\ncamera 1\nvolume 0\n' > run/en.txt
printf 'quality 0\ntraffic 1\npeople 1\ncamera 0\nvolume 0\nja 1\n' > run/ja.txt
fail=0
go() { # name, settings, script
  MICHI_SETTINGS=run/$2.txt timeout 400 run/MICHI.exe --assets assets --size 960x600 --play "$3" > shots/$1.log 2>&1
  local r=$?; echo "== $1: exit $r"; tail -12 shots/$1.log; [ $r = 0 ] || fail=1
}
go drive en "shot shots/menu.jpg; lesson -1; wait .3; shot shots/driver.jpg; hold up; wait 2; info; shot shots/moving.jpg; memory"
go japanese ja "shot shots/ja-menu.jpg; page 5; wait .1; shot shots/ja-controls.jpg; page 4; wait .1; shot shots/ja-options.jpg; lesson -1; wait .3; shot shots/ja-chase.jpg"
grep -q "km/h gear D" shots/drive.log || { echo "the car did not drive"; fail=1; }
ls -la shots
exit $fail
