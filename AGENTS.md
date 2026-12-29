# Repo layout

- `apps/`: one folder per app. `android`, `apple` (iPhone, iPad, Mac) and `windows` are the native ones. `expo` (iOS, Android, web) and `electron` (desktop) are today's apps, until the native ones replace them: their dependencies are frozen, each keeps its own `bun.lock`, and neither is a moon project.
- `packages/`: code the apps share. `shared` is the Kotlin logic, `compose-ui` the interface of Android and Windows, and `extension-runtime` runs Mihon extensions for the Expo and native apps alike.
- Before touching `apps/expo` or `apps/electron`, read [apps/expo/AGENTS.md](apps/expo/AGENTS.md). Run their `bun` commands from their own folder.

# Native apps

Native apps are replacing the Expo and Electron ones: Kotlin Multiplatform for the logic, Compose on Android and Windows, SwiftUI on Mac, iPad and iPhone. moon runs their tasks, the same on `android`, `ios`, `mac` and `windows`: `run` opens the app and follows every save, `build` only compiles it and `release` opens the optimized one (`moon run :test :build` checks them all). `ios` and `mac` are one Xcode target, so their moon projects are folders inside `apps/apple`; Gradle and Xcode build them.

- After a change, run the tests of every target it touches, and build all the configured targets before calling it done: one platform compiling says nothing about the others. After a linker or dependency change, open the Apple app too: a missing symbol can pass the build and stop it at launch.
- A Mac build that starts and never shows its window is waiting on the Keychain, which asks again for every ad hoc signature: sign with your own identity (`apps/apple/Signing.xcconfig`).
- Lists are virtualized with the native piece for their shape: a grid (`LazyVerticalGrid`, `LazyVGrid`, on the Mac `NSCollectionView`: `LazyVGrid` dropped most frames there, and a `List` froze for seconds selecting 2,000 rows, so rows go there too, and sections with titles in `ExtensionGrid.swift`) where the content is a grid, `LazyColumn`, `LazyRow` or `List` only for a column or a row. Never rows of covers built by hand, as Expo had to.
- SwiftUI: on the Mac `scenePhase` stays active behind other apps, so coming back to the front is `NSApplication.didBecomeActiveNotification`; and a page pushed by `navigationDestination` reads the model in its own body (`DetailPane`), or it keeps showing old data. A sheet takes its title from `sheetTitle` (`Detail/TrackingFields.swift`): on the Mac `navigationTitle` renames the window and stays after the sheet closes. And a sheet that edits is presented from the shell (`AdaptiveShell.swift`): inside a pane, a rotation remakes the pane and closes it with what wasn't saved.
- SwiftUI: an `.id` that changes remakes the list, so its cards can't slide to a new order: keep the identity and scroll to the top instead (`MangaGridTouch.swift`). Only the iOS `List` fades that way on purpose, since it went blank doing both (`MangaRows.swift`).
- SwiftUI bars are the system's: title, buttons and search go in `navigationTitle`, `.toolbar` and `.searchable`, with an icon on every menu item, never a drawn header, which has no glass and nothing scrolls under it. An AppKit scroll view under the Mac's toolbar has to be told its height (`MangaGrid.swift`), and art behind that toolbar needs its background off, with each pane drawing its own (`BarBack` in `DetailPane.swift`).
- SwiftUI on the Mac: `glassEffect` on every card halves the frames of a scroll, so card glass is drawn there (`MangaCard.swift`); and a grouped `Form`'s radio buttons take clicks only on their label, so a page that is one choice is a `List(selection:)` (`TrackingFields.swift`). In a sheet, Return presses whatever is `.primaryAction`, even a toggle, and ends a multi-line `TextField` selecting its text: place the first elsewhere (`ThreadSheet.swift`) and give the second `returnBreaksLine()` (`ReplyField.swift`).
- SwiftUI on iPhone and iPad: a sheet with a draft takes `keepsOpen` (`KeepsOpen.swift`), since `interactiveDismissDisabled` ignores a swipe or a tap outside without letting the app ask; and an iPad's bar has the tabs where the title would go, so a page's name must also be on the page (`DetailPane.swift`).
- SwiftUI: `.interactive()` glass on a card swallows the first tap of its context menu (`MangaCard.swift`); an iOS `List` empties its selection as it enters edit mode, as if the user had (`MangaRows.swift`); the Mac ignores focus asked for in `onAppear`, so ask in `.task` (`ListNameSection.swift`); and reading a Kotlin `Set` copies it whole, so read it once, never in each row.
- Compose: `Surface(onClick)` and `SegmentedListItem` have no role, so add it with `semantics`; and what must survive a change between one and two columns (an open sheet, an unsaved choice) is held above both layouts (`DetailPane.kt`), or moves in `movableContentOf` when it can't be (`AdaptiveSheet.kt`). A color that fades in starts from its own `copy(alpha = 0f)`: `Color.Transparent` is black and passes through grey.
- Apollo: `dataOrThrow()` hides why a request failed, so throw `response.exception` first (`AniList.kt`); and generated inputs order their parameters alphabetically, so name every argument.
- Keep JSON types (`JsonElement` and maps of them) `internal` in `shared`: they compile in Swift, then crash the app when read.
- Keep platform APIs out of `commonMain`: review each change for one that leaked in. [packages/shared/README.md](packages/shared/README.md) says where each kind of code goes; update it when that changes.
- Look for a multiplatform library with the `klibs` MCP server, and for moon and proto docs with `titon`, before answering from memory: moon is on a 3.0 alpha.

# No source names

The repo stays unassociated with any source, like the open-source apps it follows.

- Code, tests, fixtures, mocks, docs, `okf/`, comments and commit messages never name a real source, extension, extension repository or its maintainers: no site names, domains, package names or source ids. Where an example helps, say "a source" or "some sources".
- Placeholders are plainly generic (`Example`, `Source A`, `source-1`), never invented brand-like names, which can collide with real sources.
- Open-source apps that stay neutral too (Mihon, Suwayomi) may be named and credited.

# Domain knowledge

`okf/` is the domain bundle in [Open Knowledge Format](okf/README.md) and the single owner of what things mean: the AniList operations, what the device stores, and the domain rules (list entry, statuses, tracking rules, score format, sources). Read it on demand, when the question is "what is X?" rather than "how do I code X?"; start at [okf/index.md](okf/index.md). When one of those changes, update its page and `okf/log.md` in the same change (`.claude/rules/okf.md` loads with those files).

Where guidance goes: what something *means* → `okf/`; how an app's code is organized → its own folder (`apps/expo/docs/app-structure.md`); needed only when editing certain files → a `.claude/rules/` file with `paths:`. Never two copies: the other side gets a one-line pointer. Claude Code reads this file directly; don't add a `CLAUDE.md` or `CLAUDE.local.md`, since either one makes it skip `AGENTS.md`. When a task teaches something worth keeping, [.claude/rules/agents-md.md](.claude/rules/agents-md.md) says when it earns a line and where.
