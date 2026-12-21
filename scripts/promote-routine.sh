#!/usr/bin/env bash
# Copies the tested "My Day" beta (routine/beta/) to routine/ (the live version).
# Run ONLY after the parent has tried the beta and said it is OK.
set -e
cd "$(dirname "$0")/.."
bash tests/run.sh beta/ beta/
for item in index.html app.css app.js icons manifest.webmanifest sw.js; do
  rm -rf "routine/$item"
  cp -R "routine/beta/$item" "routine/$item"
done
bash tests/run.sh beta/ ""
echo "My Day beta copied to the live version. Commit and push to publish."
