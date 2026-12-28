# Contributing

Thanks for helping with Anipoex. This page covers building the app, the stack it uses and how to send a change. For what the app does, see the [README](README.md).

## 🚀 Build and run

Needs [Bun](https://bun.sh), Xcode for iOS and Android Studio for Android. Anipoex runs as an Expo [development build](https://docs.expo.dev/develop/development-builds/introduction/), not Expo Go.

```bash
cd apps/expo       # every command on this page runs from here
bun install
bun run ios        # or: bun run android
bun start          # Metro, for later runs
```

<details>
<summary>Environment variables (<code>.env.local</code>)</summary>

```bash
EXPO_PUBLIC_ANILIST_GRAPHQL_URL=https://graphql.anilist.co
EXPO_PUBLIC_ANILIST_AUTHORIZE_URL=https://anilist.co/api/v2/oauth/authorize
EXPO_PUBLIC_ANILIST_CLIENT_ID_NATIVE=12345   # AniList API client for the apps
EXPO_PUBLIC_ANILIST_CLIENT_ID_WEB=12345      # AniList API client for the web
EXPO_PUBLIC_GITHUB_CLIENT_ID=Iv1.0000000000  # GitHub OAuth app, for sync
```

That file goes in `apps/expo`. The native apps read another at the repo root, with the four AniList values and no `EXPO_PUBLIC_` prefix; their build names any that is missing.

Create the AniList clients at [anilist.co/settings/developer](https://anilist.co/settings/developer) and the GitHub OAuth app (device flow enabled) in your GitHub developer settings.

</details>

<details>
<summary>Web and desktop</summary>

- **Web**: `bun run web`.
- **Desktop (macOS, Windows)**: start Metro, then `bun run desktop`. See [apps/electron/README.md](apps/electron/README.md) for building the JVM sidecar.

</details>

<details>
<summary>Native apps (in progress)</summary>

These will replace the Expo and Electron apps. They need JDK 17, the Android SDK, Xcode with [XcodeGen](https://github.com/yonaskolb/XcodeGen), and [proto](https://moonrepo.dev/proto), which installs moon with `proto use`. Run these from the repo root:

Every system has the same commands, `moon run <system>:<command>`, where the system is `android`, `ios`, `mac` or `windows`:

| Command | What it does |
|---|---|
| `run` | Opens the app, and again on every save |
| `build` | Builds it without opening it; `moon run :build` builds the four |
| `release` | Opens the optimized app |

- **Tests**: `moon run :test`.
- **Android** uses the connected device; with more than one, `ANDROID_SERIAL=<serial>` picks it.
- **iPhone, iPad** use the simulator that is on, or the first iPhone; `moon run ios:run -- "<name>"` picks another. A real one runs from Xcode: `apps/apple/Anipoex.xcodeproj`, made by `moon run ios:build`.
- **Windows** opens on a Mac too.
- **Mac**: sign with your own identity, or the Keychain asks for the session after every build. [Signing.xcconfig](apps/apple/Signing.xcconfig) has the lines.
- **Windows sign-in** comes back to `localhost:8081`, so stop Metro first.

</details>

<details>
<summary>Checks</summary>

```bash
bun run typecheck
bun run check      # Biome
bun test           # and in apps/electron: bun test, bun run check
bun run codegen    # after changing a .gql operation
```

</details>

<details>
<summary>Release builds on your machine</summary>

Each one builds from the native project `bun run ios` or `bun run android` (or `bunx expo prebuild`) generated, with the version in `app.json`. For another version, prebuild with the tag: `RELEASE_TAG=vX.Y.Z bunx expo prebuild --no-clean --no-install`. The files land in each platform's `dist/`, inside the generated `ios/` and `android/`: a prebuild without `--no-clean` recreates both folders and deletes them.

| Command | Builds | Signed with | For |
|---|---|---|---|
| `bun run ios:release` | Release app on a simulator or a cabled iPhone | your Xcode team | trying a release build, no Metro |
| `bun run android:release` | Release app on an emulator or a cabled phone | the debug key | trying a release build, no Metro |
| `bun run ios:ipa` | `ios/dist/anipoex-<version>.ipa` | ad hoc, with the app's entitlements | installing through SideStore or AltStore |
| `bun run android:apk` | `android/dist/anipoex-<version>.apk` | the release key | the same APK as a GitHub release |
| `bun run desktop:dmg` | `apps/electron/dist/anipoex-<version>-arm64.dmg` | ad hoc | the macOS app, see [apps/electron/README.md](apps/electron/README.md#packaged-app) |
| `bun run desktop:exe` | `apps/electron/dist/anipoex-<version>-x64-setup.exe` | nothing | the Windows installer, on Windows only, see [apps/electron/README.md](apps/electron/README.md#windows) |

- **`android:release`** is signed with the debug key, so it doesn't install over a release APK: uninstall first.
- **`android:apk`** needs `keystore.properties` in `apps/expo`, next to its `.jks`. Both are ignored by git:

  ```properties
  storeFile=anipoex-release.jks
  storePassword=…
  keyAlias=anipoex
  keyPassword=…
  ```

  It fails if the APK isn't signed by the release certificate. Install it with `adb install -r android/dist/anipoex-<version>.apk`.
- **`ios:ipa`** carries no Apple signature: SideStore or AltStore sign it on the device.

</details>

<details>
<summary>Releasing</summary>

The release tag is the version: `app.config.ts` turns `vX.Y.Z` into the app version and the build number, so no file changes for a release.

```bash
bun run release:notes -- --bumped-version           # next version from the commits
bun run release:notes -- --tag vX.Y.Z -o notes.md   # edit it before publishing
gh release create vX.Y.Z --notes-file notes.md
```

Publishing the release starts `.github/workflows/release.yml`, which builds the signed APK, an IPA for SideStore and AltStore, an unsigned DMG for Apple Silicon Macs and an unsigned Windows installer, and uploads them to the release. The IPA carries no Apple signature: SideStore or AltStore sign it on the device, and find new versions through the `source.json` uploaded beside it, at `https://github.com/anipoex/anipoex/releases/latest/download/source.json`. To rebuild an existing tag, run the workflow on it (`gh workflow run release.yml --ref vX.Y.Z`). The signing key and `.env.local` come from the repo secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ENV_LOCAL`.

</details>

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|------------|
| App | Expo SDK 58, React Native 0.88, React 19, Expo Router |
| Native UI | `@expo/ui` (SwiftUI, Jetpack Compose) and local Expo modules |
| Web UI | PanelUI, Uniwind (Tailwind CSS 4) |
| State | Legend State v3 (persisted to MMKV / localStorage) |
| Data | Apollo Client 4 against AniList's GraphQL API, with codegen |
| Extensions | Kotlin host on Android (ART); a shared JVM core on desktop and iOS (OpenJDK Zero on iOS) |
| Desktop | Electron with a JVM sidecar, on macOS and Windows |
| Tooling | Bun, Biome, TypeScript 7 |

<details>
<summary>Project structure</summary>

```
anipoex/
├── apps/
│   ├── android/ apple/ windows/  # the native apps that will replace the two below
│   ├── expo/                 # today's app on iOS, Android and web
│   │   ├── src/              # app (routes), features, components, state, utils
│   │   ├── modules/          # local Expo modules
│   │   ├── docs/             # app structure, memory, app icon
│   │   └── scripts/          # app icon generator, IPA and APK builds
│   └── electron/             # desktop app and JVM sidecar, showing expo's web export
├── packages/
│   ├── shared/               # Kotlin logic of the native apps
│   ├── compose-ui/           # interface of the native Android and Windows apps
│   └── extension-runtime/    # runs Mihon extensions, on every platform
├── okf/                      # domain knowledge (what each record and rule means)
└── docs/                     # guides with diagrams
```

</details>

---

## 🤝 Sending a change

1. Fork the repo
2. Create a branch: `git checkout -b feature/your-feature`
3. Run `bun run typecheck`, `bun run check` and `bun test`
4. Open a pull request

Code conventions live in [AGENTS.md](AGENTS.md) and [apps/expo/AGENTS.md](apps/expo/AGENTS.md), [apps/expo/docs/app-structure.md](apps/expo/docs/app-structure.md); what each record and rule means lives in [okf/](okf/index.md).
