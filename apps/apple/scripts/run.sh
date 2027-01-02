#!/bin/sh
# Opens the app on `mac` or `ios`: Debug again on every save, Release once.
# ios takes a simulator's name after it; else the one that is on, or the first iPhone.
cd "$(dirname "$0")/.." || exit 1
. ../../scripts/on-save.sh
system=$1 kind=${2:-Debug} device=$3
products=build/Build/Products/$kind
mac="$PWD/$products/Anipoex Next.app/Contents/MacOS/Anipoex Next"

build() {
  log=$(mktemp)
  # The last good app stays open when it fails.
  sh scripts/build.sh "$system" "$kind" >"$log" 2>&1 || { grep "error:" "$log" | sort -u; rm -f "$log"; return 1; }
  rm -f "$log"
}

simulator() {
  [ -n "$device" ] || device=$(xcrun simctl list devices booted | grep -oE '[0-9A-F-]{36}' | head -1)
  [ -n "$device" ] || device=$(xcrun simctl list devices available | grep iPhone | grep -oE '[0-9A-F-]{36}' | head -1)
  xcrun simctl bootstatus "$device" -b >/dev/null
  # Xcode 27 shows its simulators in Device Hub.
  open -ga DeviceHub 2>/dev/null || open -ga Simulator
}

launch() {
  build || return 1
  if [ "$system" = mac ]; then
    pkill -f "$mac"
    "$mac" &
  else
    simulator
    xcrun simctl install "$device" "$products-iphonesimulator/Anipoex Next.app" &&
      xcrun simctl launch --terminate-running-process "$device" com.anipoex.next
  fi
}
stop() { [ "$system" = mac ] && pkill -f "$mac"; }

if [ "$kind" = Release ]; then
  launch && wait
else
  on_save Sources LiveActivities ExtensionHost project.yml ../../packages/shared/src
fi
