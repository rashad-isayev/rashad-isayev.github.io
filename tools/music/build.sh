#!/bin/sh
# Renders "Reading Room" and encodes it for the web (AAC in an .m4a file).
# Needs Node and macOS's afconvert. Run from the repository root:
#   sh tools/music/build.sh
set -e
tmp="$(mktemp -d)"
node tools/music/compose.mjs "$tmp/reading-room.wav"
afconvert -f m4af -d aac -b 112000 -q 127 "$tmp/reading-room.wav" assets/audio/reading-room.m4a
rm -r "$tmp"
echo "wrote assets/audio/reading-room.m4a"
