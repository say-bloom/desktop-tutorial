#!/usr/bin/env bash
# Copies the tested beta/ app to the repository root, which is what the child uses.
# Run ONLY after the parent has tried the beta and said it is OK.
set -e
cd "$(dirname "$0")/.."
bash tests/run.sh beta/
for item in index.html parents.html css js icons manifest.webmanifest sw.js; do
  rm -rf "./$item"
  cp -R "beta/$item" "./$item"
done
bash tests/run.sh ""
echo "Beta copied to the live app. Commit and push to publish."
