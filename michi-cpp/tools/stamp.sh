#!/bin/bash
# Tells a packed game when it was made, for "Check for updates":   tools/stamp.sh dist/.../assets
set -e
cd "$(dirname "$0")/.."
git log -1 --date=format:%Y.%m.%d.%H%M --format='build %ct%nversion %cd' > "$1/version.txt"
