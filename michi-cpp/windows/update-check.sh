#!/bin/bash
# A real update on Windows: installs the game, makes it look old, lets it update itself from this computer, and sees that the new one is there and running.
# After windows/check.sh (software Vulkan in run/) and the installer.
cd "$(dirname "$0")/.."
D=$RUNNER_TEMP; [ -n "$D" ] || D=$TEMP
D=$(cygpath -u "$D")/michi-update-check
mkdir -p "$D/web"
export MSYS_NO_PATHCONV=1
dist/MICHI-Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART "/DIR=$(cygpath -w "$D/MICHI")" || { echo "not installed"; exit 1; }
cp dist/MICHI-Setup.exe dist/update-windows.txt "$D/web/"
want=$(grep '^build ' dist/update-windows.txt)
grep -q "$want" "$D/MICHI/assets/version.txt" || { echo "the installed game does not know when it was made"; exit 1; }
printf 'build 1\nversion old\n' > "$D/MICHI/assets/version.txt"
cp run/vk_swiftshader.dll run/vk_swiftshader_icd.json run/vulkan-1.dll "$D/MICHI/"
export VK_ICD_FILENAMES=$(cygpath -w "$D/MICHI/vk_swiftshader_icd.json") MICHI_GRAPHICS=vulkan MICHI_LOG=1 MICHI_UPDATE_URL=http://127.0.0.1:8123/
python -m http.server 8123 --bind 127.0.0.1 --directory "$(cygpath -w "$D/web")" > shots/update-web.log 2>&1 & web=$!
sleep 2
for i in 1 2 3; do
  timeout 200 "$D/MICHI/MICHI.exe" --size 960x600 --play "update; shot shots/update.jpg; restart" > shots/update.log 2>&1
  grep -q "restart 1" shots/update.log && break # SwiftShader sometimes stops by itself: then again
done
cat shots/update.log | tail -5
r=1
for i in $(seq 1 60); do
  if grep -q "$want" "$D/MICHI/assets/version.txt" 2>/dev/null && tasklist | grep -qi '^MICHI.exe'; then r=0; break; fi
  sleep 2
done
kill $web
taskkill /F /IM MICHI.exe > /dev/null 2>&1
[ $r = 0 ] && echo "updated from inside the game, and opened again" || { echo "the update did not arrive"; cat "$D/MICHI/assets/version.txt"; tasklist | grep -i michi; }
exit $r
