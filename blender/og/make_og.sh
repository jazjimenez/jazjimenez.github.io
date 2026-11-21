#!/bin/sh
# Re-render the link-preview card (site/public/og.jpg) from the baked room. About 20 seconds.
# Run from the repo root:  sh blender/og/make_og.sh
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
# the site's fonts and the four Letterboxd posters (same URLs as site/src/data/content.ts)
G=https://github.com/google/fonts/raw/main/ofl
curl -sfL -o "$WORK/InstrumentSerif-Regular.ttf" "$G/instrumentserif/InstrumentSerif-Regular.ttf"
curl -sfL -o "$WORK/InstrumentSerif-Italic.ttf" "$G/instrumentserif/InstrumentSerif-Italic.ttf"
curl -sfL -o "$WORK/Inter.ttf" "$G/inter/Inter%5Bopsz,wght%5D.ttf"
curl -sfL -o "$WORK/JetBrainsMono.ttf" "$G/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf"
i=0
for url in $(grep -o "posterUrl: '[^']*'" "$ROOT/site/src/data/content.ts" | cut -d"'" -f2); do
  curl -sfL -o "$WORK/poster_$i.jpg" "$url"; i=$((i + 1))
done
"$BLENDER" -b --factory-startup --python "$ROOT/blender/og/render_room.py" -- "$ROOT/site" "$WORK" >/dev/null
"$BLENDER" -b --factory-startup --python "$ROOT/blender/og/compose.py" -- "$WORK" "$WORK/og.png" >/dev/null
sips -s format jpeg -s formatOptions 88 "$WORK/og.png" --out "$ROOT/site/public/og.jpg" >/dev/null
echo "wrote site/public/og.jpg"
