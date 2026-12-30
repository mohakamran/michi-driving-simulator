#!/bin/bash
# Makes the films and pictures of the website from the game as it is now (Mac).   site.sh WORK [shot names…]
# WORK is the folder used for make.sh. Without names: every shot (about 6 minutes). Then the files go to frontend/public.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); GAME=$(cd "$HERE/../.." && pwd); mkdir -p "$1"; W=$(cd "$1" && pwd); shift; PUB=$GAME/../frontend/public
[ -d /Library/Developer/CommandLineTools ] && export DEVELOPER_DIR=/Library/Developer/CommandLineTools
[ -x "$W/build/MICHI.app/Contents/MacOS/MICHI" ] || "$HERE/make.sh" "$W" draft hero
mkdir -p "$W/site_out"; R=$W/site_out
[ "$1" = files ] || MICHI_SETTINGS=/dev/null "$W/build/MICHI.app/Contents/MacOS/MICHI" --assets "$GAME/assets" --shots "$HERE/site.txt" --out "$R" "$@" </dev/null
swiftc -O "$HERE/site.swift" -o "$W/site"
mkdir -p "$PUB"/img/{film,world,showroom/s,hero}
still() { "$W/site" still "$R/$1.mov" "$2" "$PUB/img/$3.jpg" "$4" "$5"; }
for f in hero:4500000 walk:3000000; do n=${f%:*}; "$W/site" loop "$R/$n.mov" "$PUB/video/$n.mp4" 1600 "${f#*:}" 1; still "$n" 1 "film/$n" 1920 .72; done # the film begins where its melting ends: 1 s
for n in school town country city old; do still "m_$n" .1 "world/$n" 1920 .7; done
still cross 3 world/cross 1400 .7; still lesson 2 world/lesson 1280 .72; still cockpit .5 world/cockpit 1400 .7; still end 0 world/end 1920 .65
for n in day dusk night rain snow; do still "s_$n" 0 "hero/$n" 1920 .72; done
for f in "$R"/v_*.mov; do n=$(basename "$f" .mov); still "$n" 0 "showroom/${n#v_}" 1600 .7; still "$n" 0 "showroom/s/${n#v_}" 360 .6; done
