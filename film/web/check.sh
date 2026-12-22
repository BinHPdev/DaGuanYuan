#!/bin/sh
# Export one walkable place and photograph it from its own views (film/web/places.py). Usage: film/web/check.sh <place> <outdir> [plants|none]
cd "$(dirname "$0")/../.." || exit 1; N=$1; O=$2; mkdir -p "$O"
[ "$3" = none ] || { /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P film/web/export.py -- "$N" $3 > "$O/export.log" 2>&1; grep -E "^EXP|rror|line [0-9]" "$O/export.log" | tail -25; }
(cd web && node shoot-walk.mjs "http://localhost:5173/walk.html?at=$N" "$O")
magick "docs/r11/$N.jpg" -resize 1600x900! "$O/ref.png"; cd "$O" && magick montage ref.png film.png $(ls *.png | grep -vE '^(ref|film|sheet)') -tile 3x -geometry 960x540+4+4 sheet.png
