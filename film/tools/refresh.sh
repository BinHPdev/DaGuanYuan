#!/bin/sh
# refresh.sh <tile ...>: bake the tiles that changed, then bring everything that depends on them up to date.
# Can be stopped at any time and run again with the same words: tiles already done (listed in $LOG/done) are skipped.
cd "$(dirname "$0")/../.." || exit 1; export LOG=${LOG:-/tmp/dgy-bake} PYTHONDONTWRITEBYTECODE=1
sh film/tools/bake.sh "$@"
for t in "$@"; do grep -qx "$t" "$LOG/done" || { echo "$t is not baked, stopping here"; exit 1; }; done
python3 film/web/chunk.py "$@" && nice -n 15 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P film/web/yuan_index.py > "$LOG/index.log" 2>&1 && python3 film/web/reach.py yuan && python3 film/web/tour.py && echo REFRESHED
