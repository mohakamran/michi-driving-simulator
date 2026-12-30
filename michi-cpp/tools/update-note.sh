#!/bin/bash
# What the game reads to see if there is something newer:   tools/update-note.sh THE-DOWNLOAD VERSION.TXT > update-mac.txt
# news.txt says what is new, in English and Japanese. Write it anew for each release.
set -e
sum() { if command -v sha256sum > /dev/null; then sha256sum < "$1"; else shasum -a 256 < "$1"; fi | cut -c1-64; }
cat "$2"
echo "size $(($(wc -c < "$1")))"
echo "sha256 $(sum "$1")"
grep -E '^(en|ja) ' "$(dirname "$0")/../news.txt"
