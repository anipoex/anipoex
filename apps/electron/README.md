# Electron

macOS and Windows app: Electron loads the web app and runs extensions in a separate JVM process (the sidecar, [sidecar.js](runtime/sidecar.js)).

Folders go by process: `main/` is the main process (`requests/` serves what the window loads), `runtime/` the JVM side (`host/` holds what the JVM asks the app for), `preload/` what runs inside a renderer, and `scripts/` the dev and build helpers.

## Development

1. Build the extension server and its JVM (`bun run desktop` does it on its first run, generating `apps/expo/android/` if missing; again by hand whenever `packages/extension-runtime/jvm` changes; restart Electron afterwards: a sidecar left running loses its own classes, so `server.log` fills with `NoClassDefFoundError` and no extension lists or installs):

   ```bash
   JAVA_HOME=<jdk ≥ 17> ../expo/android/gradlew -p ../../packages/extension-runtime/jvm installDist jlinkRuntime
   ```

2. Install Electron:

   ```bash
   bun install
   ```

3. Start Metro (`bun start`) and open the app, both from `apps/expo`:

   ```bash
   bun run desktop
   ```

   It loads `http://localhost:8081`; set `ANIPOEX_URL` to load another URL.

Without `packages/extension-runtime/jvm/build/jre`, it uses the system `java`, which must be 21 or newer.

Tests and lint, from this folder: `bun test`, `bun run check` (Biome comes from `apps/expo`, so install there first).

## Packaged app

```bash
JAVA_HOME=<jdk ≥ 17> bun run dist
```

This exports the web app (`build:web`, with the `EXPO_PUBLIC_*` values from `.env.local`), builds the server and the JVM (`build:runtime`, needs a generated `apps/expo/android/`), and produces `dist/anipoex-<version>-arm64.dmg` (and `dist/mac-arm64/Anipoex.app`). Inside the `.app`, `Contents/Resources/` holds `web/` (served as `app://anipoex/` by [serve.js](main/requests/serve.js)), `server/` and `jre/`; it needs neither Metro nor an installed Java. Its version is `app.json`'s, or `RELEASE_TAG`'s (`vX.Y.Z`) when set, as in a release ([electron-builder.js](electron-builder.js)).

Unsigned: a local build opens normally. A downloaded copy is quarantined and macOS may call it damaged; clear the flag with `xattr -cr /Applications/Anipoex.app`.

Updates: Settings → About finds the latest release's DMG, and [update.js](main/update.js) copies the app out of it, swaps it in after the app quits and opens it again. Electron's `autoUpdater` would need a Developer ID signature. The app must run from a folder it can write to (Applications), not from a translocated copy opened straight from Downloads. To try it, run an older build (`RELEASE_TAG=v0.0.9 bun run desktop:dmg`) from Applications.

### Windows

```bash
bun run desktop:exe
```

On a Windows machine with a JDK 21 and a generated `apps/expo/android/`, this produces `dist/anipoex-<version>-x64-setup.exe`, an NSIS installer that installs for the current user (no admin) and opens the app. CI builds it for each release; a Mac can't, since the bundled JVM is built for the machine that builds it. Unsigned: SmartScreen warns on the first run ("More info" → "Run anyway"). Updates download the release's setup and run it silently over the app (`--updated /S --force-run`, as electron-updater does), which reopens it.

## Data and log

In development everything lives in `~/Library/Application Support/anipoex-desktop/` (the name comes from `package.json`, so don't change it or the AniList session and the extensions are lost); the packaged app uses `~/Library/Application Support/Anipoex/` (its `productName`; the folder of a build named `anipoex` is the same one, macOS ignores case), with its own session and extensions:

- `extensions/`: the installed extensions.
- `extensions/server.log`: the server's stderr. It is emptied when the server first starts in each app run; if the server crashes and restarts, it keeps appending.
