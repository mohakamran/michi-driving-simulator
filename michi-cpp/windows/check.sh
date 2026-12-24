#!/bin/bash
# tests/look.sh on a Windows machine without a graphics chip: the browser's own software Vulkan (SwiftShader) draws the pictures.
cd "$(dirname "$0")/.."
mkdir -p run
C=$(dirname "$(find '/c/Program Files/Google/Chrome/Application' '/c/Program Files (x86)/Microsoft/Edge/Application' -name vk_swiftshader.dll 2>/dev/null | head -1)")
echo "software Vulkan: $C"
cp dist/MICHI/MICHI.exe "$C"/vk_swiftshader.dll "$C"/vk_swiftshader_icd.json "$C"/vulkan-1.dll run/
export VK_ICD_FILENAMES=$(cygpath -w "$PWD/run/vk_swiftshader_icd.json") MICHI_GRAPHICS=vulkan
timeout 780 bash tests/look.sh run/MICHI.exe
