#!/bin/sh
# bake.sh <tile ...>: bake garden tiles one after another at low priority. Logs in ${LOG:-/tmp/dgy-bake}; tiles done are listed in $LOG/done, so a run cut short can go on where it stopped.
cd "$(dirname "$0")/../.." || exit 1; L=${LOG:-/tmp/dgy-bake}; mkdir -p "$L"; touch "$L/done"; export PYTHONDONTWRITEBYTECODE=1
for t in "$@"; do
  grep -qx "$t" "$L/done" && continue
  nice -n 15 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P film/web/export.py -- "$t" > "$L/$t.log" 2>&1
  if grep -qE '^EXP.* done ' "$L/$t.log"; then echo "$t" >> "$L/done"; else echo "$t FAILED"; fi
done; echo ALLDONE
