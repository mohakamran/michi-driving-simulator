#!/bin/bash
# Plays a script without a window: tests/play.sh "wait 1; shot /tmp/a.jpg"
cd "$(dirname "$0")/.."
export MICHI_SETTINGS=${MICHI_SETTINGS:-/dev/null}
build/rel/MICHI.app/Contents/MacOS/MICHI --assets assets --size "${2:-1600x900}" --play "$1"
