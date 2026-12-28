#!/bin/sh
# Builds for `mac` or `ios` (the simulator), in Debug unless told `Release`.
cd "$(dirname "$0")/.." || exit 1
# Both share the project and its build folder, so one waits for the other.
mkdir -p build
[ -n "$LOCKED" ] || LOCKED=1 exec lockf -k build/lock sh scripts/build.sh "$@"

case $1 in
  mac) on="platform=macOS,arch=arm64" ;;
  ios) on="generic/platform=iOS Simulator" ;;
esac
xcodegen generate --quiet && exec xcodebuild -quiet -project Anipoex.xcodeproj -scheme Anipoex \
  -configuration "${2:-Debug}" -destination "$on" -derivedDataPath build build
