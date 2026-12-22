#!/bin/sh
# Export the walkable 沁芳亭 and photograph it from the film camera. Usage: film/web/check.sh <outdir> [plants|none]
cd "$(dirname "$0")/../.." || exit 1; O=$1; mkdir -p "$O"
[ "$2" = none ] || /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P film/web/qinfang.py -- "$2" > "$O/export.log" 2>&1; grep -E "^EXP|rror|line [0-9]" "$O/export.log" | tail -25
(cd web && node shoot-walk.mjs http://localhost:5173/walk.html "$O" film:29.5,1.5,9.4,1.2,3.5,-1.2,29.8 bridge:.6,2.6,19,0,3.6,0,55 inside:1.2,3.8,2.6,-3,3.3,-6,60 bank:-9,2.4,18.5,-2,3,2,55 east:2.6,3.9,0,30,1.5,1,60 west:-2.6,3.9,0,-30,1.5,0,60 entry:.6,2.5,24,.3,3.2,0,55 south:.6,2.5,20,2,3,40,60 ebank:20,2.4,19,2,3,0,55 nbank:-8,2.4,-17,1,3,0,55)
magick docs/r11/qinfang.jpg -resize 1600x900! "$O/ref.png"; cd "$O" && magick montage ref.png film.png bridge.png inside.png bank.png walked.png east.png west.png entry.png south.png ebank.png nbank.png -tile 3x -geometry 960x540+4+4 sheet.png
