#!/bin/bash
# Run the full 13-zone scan and refresh data/snapshot.json.
# Takes a while because each candidate uses A+NS validation. Run detached:
#   nohup bash scanner/update.sh > scanner/update.log 2>&1 &
# and poll the log. Do NOT run it twice at once.
set -e
cd "$(dirname "$0")/.."
mkdir -p scanner/out data
node scanner/scan.mjs "$@"
