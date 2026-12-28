#!/bin/sh
# Opens the app on the connected device: Debug again on every save, Release once.
# With more than one device, ANDROID_SERIAL picks it.
cd "$(dirname "$0")/../../.." || exit 1
. scripts/on-save.sh
kind=${1:-Debug}

launch() { ./gradlew -q ":apps:android:install$kind" && adb shell am start -n com.anipoex.next/.MainActivity; }
stop() { :; }

if [ "$kind" = Release ]; then launch; else on_save apps/android/src packages/compose-ui/src packages/shared/src; fi
