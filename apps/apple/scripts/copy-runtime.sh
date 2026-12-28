#!/bin/sh
# Puts the extension engine in the app Xcode is building.
set -eu

runtime="$SRCROOT/../../packages/extension-runtime"
resources="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH"

missing() {
  echo "error: The extension engine isn't built: run moon run extension-runtime:$1"
  exit 1
}

if [ "$PLATFORM_NAME" = macosx ]; then
  built="$runtime/jvm/build"
  [ -d "$built/jre" ] && [ -d "$built/install/extension-runtime/lib" ] || missing desktop
  mkdir -p "$resources/runtime"
  rsync -a --delete "$built/jre" "$built/install/extension-runtime/boot" "$built/install/extension-runtime/lib" "$resources/runtime/"
else
  [ -d "$runtime/ios/Runtime" ] || missing ios
  mkdir -p "$resources/ExtensionRuntime.bundle"
  rsync -a --delete "$runtime/ios/Runtime/" "$runtime/ios/challenge-banner.html" "$resources/ExtensionRuntime.bundle/"
fi
