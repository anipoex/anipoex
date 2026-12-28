# Memory

How much memory the app uses on Android, iOS and desktop, what we fixed, and what's still left. Measured on 2026-11-22; Android again on 2026-12-06 and 2026-12-14.

## In short

- **The app's memory grows most during a source scan,** above all "Scan all sources" followed by "Search titles → Search all". It reads every source's chapters and searches every source's catalog at once.
- **Most of that growth isn't data the app keeps.** The JavaScript engine (Hermes) reserves room for the busiest moment and doesn't give it back afterwards. The real fix is to make that busiest moment lighter.
- **Nine fixes landed:**
  - **Covers on Android, at their file's size:** they were scaled up to fill their card (a hero cover took 8.5 MB instead of 1.2), about 150–240 MB less in everyday use (below).
  - **Scan all and Search all:** they ask 3 sources at a time instead of 10, so the engine's busiest moment is smaller (on Android, about 30 MB less kept after Scan all and Search all together, about 21 MB after Scan all alone).
  - **Covers on Android:** they're freed once they stop showing.
  - **Covers on iOS:** they're decoded at the size they're shown.
  - **Title search on Android:** it only builds the result cards you can see.
  - **Extension runtime (iOS and desktop):** it gives memory back after a scan.
  - **Desktop anti-bot pages:** they close sooner.
  - **Continue reading:** a change to one manga no longer redraws every card.
  - **Chapter lists:** the app no longer keeps a tracked value for every field of every chapter list it reads (~112,000 of them), about 11 MB less JavaScript memory in use on a dev build.
- **Android's native memory isn't leaking.** What a scan adds is mostly old copies of the screen's layout, freed only when the JavaScript engine cleans up, and React Native never tells it how big they are. A memory warning from Android makes it clean up, and about 80 MB comes back.
- **Typical numbers:**
  - **Android phone (2026-12-14, PSS):** about 430–470 MB on Home after startup, 495 MB after scrolling the Reading grid, about 700 MB on Home after a heavy scan (it was 580–605, 700 and 940 MB the same day before the cover fix).
  - **Desktop:** about 510 MB at startup and 670 MB once a scan has settled.

## What we measure

The same four steps on every platform, so runs can be compared:

1. Open the app and wait on Home.
2. Manga tab, Reading list, scroll to the end.
3. Open a **Planning** manga, open its sources, run **Scan all sources**, then **Search titles → Search all**.
4. Go back to Home and wait a minute.

A Planning manga is used so a scan never changes the source of something you're reading.

**Turn off the manga list's filters first** (List options → Filter): a filter such as "Unread: only" shows a fraction of the cards, and step 2 then measures less. List options are kept per device, so check them on each one.

The library and sources behind these numbers (2026-11-22, one AniList account synced to every device):

- **Library:** 235 manga on AniList: 76 Reading, 16 Planning, 52 Completed, 41 Paused, 50 Dropped. Step 2 scrolls the 76 Reading ones.
- **The scanned manga:** Kagurabachi, with 140 chapters, and 36–37 sources across the installed extensions: 17–19 of them available (scanned by Scan all) and the rest excluded. Search all searches all 37.
- **Extensions installed:** 18 on the Android phone, 30–31 on the iOS simulator and desktop.

## Android

**2026-12-14, release APK, same scenario, PSS.** Before is `502c71e5` (one run), after is `38f19ee5` (two runs for steps 1–2):

| Step | Before | After |
|---|---|---|
| Home after opening | 580–605 MB | 432–472 MB |
| Reading list scrolled (all 75) | 699 MB | 494–495 MB |
| A Planning manga's detail | 772 MB | 565 MB |
| After Scan all + Search all (+95 s) | 883 MB | 721 MB |
| Back on Home, a minute later | 938 MB | 699 MB |
| Then Android's memory warning | 896 MB | 627 MB |

The before run matched 2026-12-06's, so nothing grew in between. The scan rows aren't like for like: the before run scanned all 36 sources, the after run only the 15 not scanned minutes earlier.

**What changed:** Glide, which loads covers, scales a file up to fill its view by default. Home's hero turned 460×667 covers into 1216×1763 bitmaps (8.5 MB each instead of 1.2) and the grid's 100×142 covers into 311×466 (580 KB instead of 57). Every decode in the before run was scaled up. Now a cover is decoded no larger than its file (`NoUpscale` in `modules/image/android`) and the screen scales it when drawing. Cover bitmaps at Home went 83 → 12 MB, and Graphics 153 → 92 MB, since Android's texture cache holds the same smaller pictures.

**Measured on 2026-12-06:** a Samsung S23 Ultra with the release APK at `2aa307e0`, no filters on the list, three runs (2026-12-06):

| Step | Memory (RSS) |
|---|---|
| Home after opening | ~670 MB |
| Reading list scrolled (all 76) | ~845 MB |
| After Scan all + Search all | ~1 GB |
| Back on Home, a minute later | ~1 GB |

About the same as on 2026-11-23 (650, 790, 930, 980 MB).

**Proposed target:** back on Home after the scan at or under ~800 MB PSS, with the native heap where it was after the grid (~260 MB). A forced Hermes GC at that point gets there today (814 MB, native 262; step 5 in "Detailed numbers: Android").

The runs before and after the fixes had the list filtered to unread manga (25–30 of the 76 cards), so they only compare with each other: the fixes took the end of a heavy scan from ~1.1 GB to ~1 GB, about 70 MB. Most of the growth is still there (see "Still open").

The app never got killed for using too much memory; the crashes seen back then were a separate Compose bug.

What changed:

- **Covers** weren't released once loaded, so every cover ever shown stayed in memory. Now they're freed when they leave the screen (119 MB of covers in a browse → about 90 MB, and it stays there).
- **Title search** showed every result card of every source at once. It now builds only the visible ones, and the engine's reserved memory after a scan went from 208 to 180 MB.
- **Scan all and Search all** asked 10 sources at once. They now ask 3, and a source that answers frees its place for the next one right away. Back on Home after both, the engine keeps 130 MB instead of 159, and the app's memory is about 35 MB lower (881 vs 916 MB PSS, 801 vs 830 after Android's memory warning). One run each, so the PSS part is within run-to-run noise; the engine's number is steadier. Scan all of 16 sources took about 8 seconds at 3 at a time (not timed at 10). The Reading scan ("Scan for new chapters") reads sources the same way and took 287 s instead of 236 s for 76 manga (1.2×, one run each, the same 31 found with new chapters).
- **Graphics** (~180–190 MB) doesn't come from tabs keeping their screens. About 70 MB is the window's own buffers, fixed by the screen's size, and the rest is Android's cache of pictures already drawn (covers, mostly), more than half of it ready to be dropped. Opening another tab added 2 MB at most; coming back to Home added ~12 MB, all of it more covers in that cache (image textures 86 → 103 MB), not screens kept alive. Android empties both when the app leaves the screen, so unmounting hidden tabs wouldn't bring anything back.

## iOS

Measured on the iPhone simulator with a development build. That build compiles the app's code while it runs, which adds about 430 MB a real install doesn't have, so only the growth between steps matters here. The list looks to have been filtered to unread manga in these runs too, so step 2 is likely low:

| Step | Memory |
|---|---|
| Home after opening | ~720 MB |
| Reading list scrolled | ~880 MB |
| After Scan all + Search all | ~1.3 GB |
| Back on Home | ~1.3 GB, nothing given back |

What changed:

- **The extension runtime** kept all the memory a scan needed, forever. Now it gives it back about 30 seconds after the last source call. A minute after a scan it holds about 30 MB instead of 64, and about 44 MB instead of 73 after Search all.
- **Covers** were decoded at the file's full size, and some sources' covers are much bigger than a card. Now each is decoded at the size it's shown: after Search all, decoded images went from ~69 to ~27 MB.

## Desktop

Measured with the packaged app and a synced library:

| Moment | Memory |
|---|---|
| Startup | ~510 MB |
| During Scan all | ~2.2 GB |
| Back on Home, 1 minute later | ~1.9 GB |
| Back on Home, 11 minutes later | ~670 MB |

Most of the jump came from **anti-bot check pages**. When a site asks for a check, desktop keeps that page open so the site's later requests go through it. A scan that met 14 of them kept ~830 MB for 10 minutes. They now close after **3 minutes**; going back to such a site later means passing its check again.

The extension runtime gives memory back on desktop too (294 → 133 MB after the scan).

## Also fixed

- **Continue reading on Home** redrew all its cards and menus whenever one manga in it changed, which happens a lot during a scan. Now only the card that changed redraws: for one changed manga, 1 card instead of 6.

## Still open

- **The engine keeps its peak.** Asking fewer sources at once helped (above). Dropping the chapter lists' bookkeeping (below) lowered what stays in use, but not the engine's reserve after a scan: the burst still sets it.
- **Android's native memory after a scan** (~340 MB). Covers are ~120 MB of it, the JavaScript engine ~45 MB. Most of the rest is old copies of the layout of screens drawn with @expo/ui: each update inside one copies its views again. JavaScript holds those copies until the engine collects them, and React Native doesn't tell the engine their size, so it waits. Android's memory warnings make it collect (~80 MB back), so nothing is lost for good. What's ours: fewer updates inside large @expo/ui screens while a scan runs.
Working notes live in bead `anipoex-fn4e`.

---

The sections below are for agents and anyone repeating the measurements.

<details>
<summary><b>How to measure: Android</b></summary>

- **Totals:** `adb shell dumpsys meminfo <package>`, App Summary (Java heap, native heap, graphics, unknown) and `TOTAL PSS` / `TOTAL RSS`. Release is `com.anipoex.app`, dev `com.anipoex.app.dev`.
- **Measure totals on release builds.** A dev build interprets Compose and compiles JS at runtime. Dev builds find *what* grows, not *how much*.
- **Swap:** the Samsung swaps to zram, and `TOTAL RSS` leaves out swapped pages while `TOTAL PSS` counts them (`TOTAL SWAP PSS`). A run with a lot of swap shows RSS under PSS. Compare PSS, and native as the Native Heap row's Pss + SwapPss or its `Heap Alloc` (malloc in use); covers are `Bitmap (malloced)` under Native Allocations.
- **Garbage or leak:** before hunting native growth, `adb shell am send-trim-memory com.anipoex.app RUNNING_CRITICAL` (foreground levels only), wait ~10 s and measure again. React Native runs a Hermes GC on that level and Glide trims its covers; what comes back was waiting for a GC.
- **Native heap attribution:** heapprofd can't profile this app: its client stops on the JS thread (`mqt_v_js`, "Failed to find stackend") and disconnects. Use malloc debug on a debuggable release instead. On `<application>` in `android/app/src/main/AndroidManifest.xml` add `android:debuggable="true" tools:ignore="HardcodedDebugMode"`. Add `android/app/src/main/resources/lib/arm64-v8a/wrap.sh` (`#!/system/bin/sh`, then `LIBC_DEBUG_MALLOC_OPTIONS=backtrace=32 exec "$@"`), set `expo.useLegacyPackaging=true` in `android/gradle.properties`, run `bun run android:apk` and `adb install -r` (same signing, data kept). Dump with `adb shell am dumpheap -n <pid> /data/local/tmp/nh.txt`, and symbolize with the NDK's `llvm-symbolizer` against `android/app/build/intermediates/merged_native_libs/release/mergeReleaseNativeLibs/out/lib/arm64-v8a`. That build runs very slowly and can die of a `FinalizerDaemon` timeout: take each dump as soon as the step settles. `android/` is gitignored, so revert all three by hand and reinstall a normal release.
- **Java heap graph:** a Perfetto `android.java_hprof` trace works on a build with `<profileable android:shell="true"/>`. Only `android.graphics.Bitmap` carries a native size there.
- **Hermes:** run `HermesInternal.getInstrumentedStats()` through Metro's debugger. `js_heapSize` is reserved, `js_allocatedBytes` in use, `js_peakAllocatedBytes` / `js_peakLiveAfterGC` the peaks.
- **Heap snapshots:** CDP `HeapProfiler.takeHeapSnapshot`, collecting `HeapProfiler.addHeapSnapshotChunk` events. Hermes rejects `HeapProfiler.enable`; skip it. Compare two snapshots by summing `self_size` per node type and name.
- **Re-renders:** wrap `__REACT_DEVTOOLS_GLOBAL_HOOK__.onCommitFiberRoot` and count per component the fibers that rendered (see "Fine-grained reactivity" in [AGENTS.md](../AGENTS.md)). Warm up with one commit first: the first commit after installing the hook also counts fibers from earlier ones.
- **Metro's debugger from a script:** the WebSocket needs `Origin: http://127.0.0.1:8081`. Without it the upgrade gets a 401; with `localhost` or the LAN address it opens and drops.
- **Don't run a real Reading scan to test:** it can change a Reading manga's source, and sync carries that to other devices. Simulate the write instead (set one manga's stored chapters, then restore them).

</details>

<details>
<summary><b>How to measure: iOS</b></summary>

- A simulator app is a Mac process: `footprint -p <pid>` (physical footprint, counts compressed and swapped pages) and `vmmap --summary <pid>`, pid from `pgrep -f 'anipoex.app/anipoex$'`.
- The embedded JVM's heap is the read-write part of its 512 MB reservation in `vmmap`.
- **No JS debugger attached while measuring:** React Native then keeps the bundle URL for every captured stack frame (~100 MB by the end of the scenario).
- **No `lldb`:** a memory dump left the app stopped for minutes.
- A Debug build compiles the bundle at runtime (~430 MB at cold start a Release doesn't pay): compare growth between steps, not totals.

</details>

<details>
<summary><b>How to measure: desktop</b></summary>

- Build the packaged app with `bun run desktop:dmg` and run `../electron/dist/mac-arm64/Anipoex.app`.
- Physical footprint (`footprint -p`) of each of its processes: main, GPU helper, the app's renderer, the JVM sidecar, and every other renderer.
- **The other renderers are hidden pages** the runtime opens: anti-bot check pages (`../electron/runtime/host/challenge.js`) and sources' WebViews (`../electron/runtime/host/webview/`). Count them; they can outweigh the app.

</details>

<details>
<summary><b>Detailed numbers: Android</b></summary>

Release APK at `2aa307e0` or a profileable build of it (same code), no list filters, 2026-12-06. PSS / RSS MB, native as malloc in use, three runs:

| Step | PSS | RSS | Native (malloc) | Graphics | Java | Covers |
|---|---|---|---|---|---|---|
| 1. Home, cold start (+90 s) | 493 / 580 / 580 | 602 / 704 / 709 | 177 / 185 / 192 | 157–165 | 37–49 | 71–79 MB |
| 2. Reading grid, end (76 cards) | 700 / 753 / 723 | 810 / 874 / 855 | 262 / 259 / 262 | 230–232 | 44–66 | ~115 MB |
| 3. Scan all + Search all (+95 s) | 893 / 916 / 948 | 1027 / 1061 / 972 | 318 / 362 / 345 | 144–202 | 74–95 | ~125 MB |
| 4. Home, +60 s | 830 / 931 / 922 | 955 / 1082 / 1040 | 302 / 346 / 343 | 187–193 | 72–94 | 107–117 MB |
| 5. Then `send-trim-memory RUNNING_CRITICAL`, +15 s | 814 | 943 | 262 | 193 | 61 | 97 MB |

A first run had up to 360 MB in swap and isn't in the table. Views: ~3250 at Home, ~5300 after the grid, ~8150 after the scan, ~5800 back on Home.

**Sources 3 at a time instead of 10** (`PARALLEL_BATCH`, the title search a pool like the scan). Release APKs of `50824d7f` with a temporary Hermes logger, one run each, PSS MB and Hermes `js_heapSize` (reserved) MB:

| Step | Before: PSS | Before: Hermes | After: PSS | After: Hermes |
|---|---|---|---|---|
| 1. Home, cold start (+90 s) | 566 | 83.9 | 566 | 79.7 |
| 2. Reading grid, end | 648 | 83.9 | 622 | 79.7 |
| Sources sheet open | — | 100.7 | 799 | 100.7 |
| Right after Scan all | 892 | 134.2 | 822 | 113.2 |
| 3. Scan all + Search all (+95–130 s) | 880 | 159.4 | 792 | 130.0 |
| 4. Home, +60 s | 916 | 159.4 | 881 | 130.0 |
| 5. Then `RUNNING_CRITICAL`, +15 s | 830 | 155.2 | 801 | 125.8 |

- Hermes' allocated peak (`js_peakAllocatedBytes`) went 146.9 → 103.2 MB and its live peak after a GC 88 → 82 MB: the scan's own data barely changed, the burst did. Its reserve follows the burst and isn't given back (trim: 159 → 155).
- A run at 3 in batches (each batch waiting for its slowest source) gave about the same: 134 MB reserved and 883 PSS at step 4.
- **Reading scan time** (Settings → Activity → Scan Reading, 76 manga, every source stale: the second run's build had `RECENT_SCAN_MS` at one minute so the first run's reads didn't count as recent): 236 s at 10, 287 s at 3. Both read all 76 and found 31 with new chapters. The library already overlaps up to 4 manga (`OVERLAP` in `utils/library-run.ts`), so it keeps one limit.
- **What the heap holds** (dev snapshots, sheet open vs Home): Legend State keeps a node for every field of an object set into an observable, so the chapter lists read for the grid and the sheet leave ~128,000 permanent nodes (of 183,000, ~12.5 MB with their maps). Each stored entry is now `ObservableHint.opaque`: one node per entry. Dev build, same scenario, one run each (Hermes MB, and nodes under `chapters$`):

  | Step | Before: reserved / live peak | After: reserved / live peak | Nodes before → after |
  |---|---|---|---|
  | 1. Home | 116 / 73.1 | 108 / 65.7 | 97,844 → 88 |
  | 2. Reading grid, end | 132 / 94.4 | 128 / 88.4 | 97,844 → 88 |
  | Sources sheet open | 176 / 132.7 | 164 / 119.8 | 112,466 → 121 |
  | 3. Scan all + Search all | 280 / 161.1 | 284 / 151.4 | 112,515 → 123 |
  | 4. Home, then a forced GC: in use | 135.5 | 124.2 | |

  The reserve after the scan doesn't move: the scan's burst sets it, not what stays. The after run's Scan all read 17 sources, the before run's 34 (the rest were read minutes earlier), so step 3 isn't like for like.
- **Logging Hermes in release:** a temporary `setInterval` that `console.log`s `HermesInternal.getInstrumentedStats()` shows up in `adb logcat -s ReactNativeJS:I`; `js_totalAllocatedBytes` between two lines gives the allocation in a step.

**Graphics** (`dumpsys meminfo`'s Graphics = `EGL mtrack` + `GL mtrack`; `dumpsys gfxinfo` lists Skia's GPU cache). Release, cold start, then each tab in turn:

| Moment | Graphics | EGL (window buffers) | GL (Skia cache) | Image textures | Purgeable |
|---|---|---|---|---|---|
| Home, +60 s | 181 | 69 | 112 | 86 | 64 |
| Manga tab (top of Reading) | 183 | 69 | 113 | 85 | 91 |
| Extensions | 175 | 69 | 105 | 85 | 91 |
| Settings | 175 | 69 | 105 | 86 | 92 |
| Home again | 193 | 69 | 124 | 103 | 61 |
| App in the background, +8 s | 100 | 0 | 100 | 69 | 71 |
| Back on Home, +10 s | 151 | 69 | 82 | 69 | 34 |

EGL is the window's buffers at 1440×3088 and doesn't move. GL is HWUI's texture cache, which keeps covers already drawn up to its budget and purges on demand; `RUNNING_CRITICAL` doesn't touch it. The sources sheet adds its own window (~70 MB more) while open.

**Where the native heap goes** (malloc debug build, `am dumpheap -n`, by the first library outside the allocator):

| | Home | After Scan all + Search all |
|---|---|---|
| Tracked | 165 MB | 314 MB |
| hwui (covers: one site, 79 MB at Home) | 87 | 135 |
| expo-modules-core | 15 | 75 |
| Hermes | 33 | 44 |
| React Native | 14 | 31 |

- **expo-modules-core** is the shadow node of every Expo view (@expo/ui's Compose views and our local modules), in Fabric's shadow tree. After the scan, 56,875 of its nodes were Yoga clones (`yogaNodeCloneCallbackConnector` → `cloneChildInPlace` → `clone`, 920 B each, 50 MB). Another 8,556 were nodes JS created (1,744 B each, 14 MB). At Home it was 6,189 clones and 3,109 nodes.
- **Why they stay:** each JS node wrapper keeps an old tree revision, children and layout clones included, until Hermes collects it. React Native 0.88.1 never calls `setExternalMemoryPressure` for them (`ShadowNodeWrapper` in `react/renderer/core/ShadowNode.h`). So Hermes sees a small heap and rarely collects. A GC frees them: step 5 took 81 MB of malloc back, 61 MB of it not covers. RN runs that GC only on `RUNNING_CRITICAL`, `MODERATE`, `BACKGROUND` and `COMPLETE` (`ReactInstance::handleMemoryPressureJs`), so it ignores `UI_HIDDEN` when the app leaves the screen.
- **Small:** ~10,000 garbage `AnimationFrameCallback`s at an idle Home. Not the app: react-native-worklets 0.13's UI-runtime `requestAnimationFrame` polyfill asks for the next frame on every frame, queued callbacks or not (`runLoop/uiRuntime/requestAnimationFrame.js`), and each ask makes one. A probe on the UI runtime's `requestAnimationFrame` saw no caller in 10 s of idle Home. 0.14.1 asks only while callbacks wait, but Reanimated 4.7 takes 0.13.x only: it goes away with the Reanimated upgrade that moves to 0.14.
- **Commits during a scan** (dev, Kagurabachi's sheet over its detail, the counter from "How to measure: Android"): one Scan all of 17 sources is 19 commits, all inside a `Host`. Each source's row renders twice (scanning, then its result), as it should. The detail's `SourcePicker` under the sheet rendered once per source with its whole Switch to menu, though its rows didn't change: it now selects them as a string (`use-source-picker.ts`), 17 renders → 0, and menu items rendered in the scan 520 → 401. Search all moves excluded rows as results land (`byTitleResults`): rows now take first/last flags, not their index (`segmentOf` in `source-list/utils/sheet-items.ts`), so a move re-renders only a row that reaches or leaves an end, 308 → 46 renders.

Release APK at `debf4ce7`, no list filters, PSS / RSS MB:

| Step | PSS | RSS | Biggest parts |
|---|---|---|---|
| 1. Home, cold start | 532 | 652 | graphics 161, native 160, Java 59 |
| 2. Reading grid, end (76 cards) | 665 | 789 | native 228, graphics 216 |
| 3. Scan all + Search all | 781 | 928 | native 333 |
| 4. Home, +60 s | 836 | 982 | native 299, graphics 183, Java 102 |

The runs below had the list filtered to "Unread: only" (25–30 cards at step 2; the before run most likely too). Before the fixes:

| Step | PSS | RSS | Biggest parts |
|---|---|---|---|
| 1. Home, cold start | 516 | 641 | native 154, graphics 152, other 96, Java 51 |
| 2. Reading grid, end | 602 | 727 | native 191, graphics 187 |
| 3. Scan all + Search all | 906 | 995 | native 282, other 198, Java 103; 293 bitmaps = 99 MB |
| 4. Home, +20 s | 995 | 1086 | native 352, graphics 192, unknown 157; 468 bitmaps = 164 MB |

- **Covers (`0957f3c3`):** the image module never cleared Glide's `submit()` targets. Same browse: 480 bitmaps / 119 MB → 247–268 / 88–94 MB, bounded.
- **JS heap, dev build snapshots before/after step 3:** live self size 140 → 156 MB, spread thin (no type over 4 MB). After: `js_heapSize` 208 MB, allocated 69 MB, `js_peakAllocatedBytes` 193 MB. Hermes keeps the segments its peak needed.
- **Title search rails (`285b1b37`):** `LazyRow.Items` with `overscanCount={2}` instead of mapping every card. Hermes reserved 208 → 180 MB, live peak 116 → 99–102 MB (two runs, same scenario).
- **After the fixes (release APK at `debf4ce7`, filtered), PSS / RSS:** 528/645 at Home (native 167, graphics 160); 616/734 after the grid; 798/949 right after Scan all + Search all (native 301); 874/1019 on Home a minute later (native 298, graphics 195, Java 104; 4170 Views). Native at the end went 352 → 298 MB.
- **Stores are small:** serialized, extensions 924 KB, probes 460 KB, Apollo cache 289 KB, sync meta 259 KB, chapters 169 KB.
- **Native heap attribution:** heapprofd on the dev build disconnected (client error 2), and so did it on the profileable release in December (see "How to measure: Android"). The attribution above comes from malloc debug.

</details>

<details>
<summary><b>Detailed numbers: iOS</b></summary>

Simulator, Debug build, `footprint -p` MB (steps 3–4 minus ~100 MB from an attached debugger; the list likely filtered to unread):

| Step | Footprint | Biggest parts |
|---|---|---|
| 1. Home, cold start | 716 | malloc 460, Hermes heap 184 |
| 2. Reading grid, end | 876 | malloc 546, Hermes 188, JVM heap 61 |
| 3. Scan all + Search all | ~1320 | malloc 811, Hermes ~256, JVM ~138, CG images 44 |
| 4. Home, +20 s | ~1300 | the same |

- **Debug-only cold start cost:** 226 MB of 16 KB `CodeBlock`s (one per function as it first runs), 137 MB of compiler data, a 17 MB source copy.
- **Hermes:** heap 188 → 257 MB; live after GC 136 → 173 MB; external 36 → 96 MB during the scan, 80 MB on Home.
- **JVM (`468b7395`):** SerialGC returns heap only after a full GC. `Bridge.call` now runs `System.gc()` 30 s after the last call ends (a new call cancels it); flags `-Xms16m -XX:MinHeapFreeRatio=20 -XX:MaxHeapFreeRatio=40 -XX:-ShrinkHeapInSteps` in `../../packages/extension-runtime/ios/JvmHost.m`.

  | JVM committed heap | Before | After |
  |---|---|---|
  | Home, cold start | 64 MB | 17–29 MB |
  | Scan, Home, +60 s | 64 MB | 29.5 MB |
  | Search all, Home, +60 s | 72.6 MB | 43.5 MB |
  | Peak during work | 64 MB | 75 MB |

- **Covers:** `modules/image/ios/NativeImageModule.swift` waits for the view's size and decodes at it, covering the view as Glide does (`CoverCoder`). Kagurabachi, Search all, rails scrolled, then Home +20 s; `vmmap` CG image + CG raster data, footprint: before 76 MB / 1036 → 42 + 27 = 69 MB / 1013 on Home; after 36 MB / 1001 → 15 + 12 = 27 MB / 975. AniList's own covers are already smaller than their cards, so the library screens don't change.
- **Other:** the challenge page's WebKit ~21 MB stays alive (`idleSeconds` = 10 min in `ChallengeHost.swift`).

</details>

<details>
<summary><b>Detailed numbers: desktop</b></summary>

Packaged app at `468b7395`, synced library, physical footprint MB:

| Moment | Main | GPU | App window | JVM | Hidden pages |
|---|---|---|---|---|---|
| Start | 85 | 176 | 230 | 261 | — |
| Start, +60 s | 69 | 175 | 185 | 75 | — |
| During Scan all | 148 | 524 | 353 | 312 | ~830 (14) |
| Home, +60 s | 123 | 334 | 284 | 294 | ~830 |
| Home, +4 min | 121 | 238 | 291 | 142 | ~780 |
| Home, +11 min | 112 | 192 | 232 | 133 | closed |

- Earlier packaged 0.1.0 (smaller library, no fixes): main 52, GPU 172, renderer 112, JVM 71 = ~407 MB at start; 52 / 278 / 167 / 109 = ~606 MB after the scan.
- The JVM sidecar runs HotSpot's default G1; the same idle `System.gc()` applies.
- Check pages: `IDLE_MS` in `../electron/runtime/host/challenge.js`, 10 → 3 minutes.

</details>

<details>
<summary><b>Detailed numbers: Continue reading re-renders</b></summary>

`bc4e8d57`. `useContinueReading` returns `JSON.parse` of the list's key, so any change to one manga gave every item a new object; the Android and iOS cards took the whole item, so every card's `memo` failed. They now take the values they show, as the web card does.

Measured on the Samsung dev build by changing one Continue manga's stored chapters (then restoring them), one commit:

| | Cards | Menus | Menu rows |
|---|---|---|---|
| Before | 6 | 6 | 12 |
| After | 1 | 1 | 2 |

</details>
