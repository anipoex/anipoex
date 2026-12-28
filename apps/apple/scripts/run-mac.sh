#!/bin/sh
# Opens the Mac app, then builds and opens it again on every save.
cd "$(dirname "$0")/.." || exit 1
app="$PWD/build/Build/Products/Debug/Anipoex Next.app/Contents/MacOS/Anipoex Next"
saved=$(mktemp)
log=$(mktemp)
trap 'pkill -f "$app"; rm -f "$saved" "$log"' EXIT
trap exit INT TERM

while :; do
  touch "$saved"
  echo "Building…"
  if xcodegen generate --quiet && xcodebuild -quiet -project Anipoex.xcodeproj -scheme Anipoex \
    -destination platform=macOS,arch=arm64 -derivedDataPath build build >"$log" 2>&1; then
    pkill -f "$app"
    "$app" &
    echo "Open. Waiting for a save…"
  else
    # The last good app stays open.
    grep "error:" "$log" | sort -u
    echo "Failed: fix it and save."
  fi
  until [ -n "$(find Sources ExtensionHost project.yml ../../packages/shared/src -newer "$saved" -type f | head -1)" ]; do sleep 1; done
done
