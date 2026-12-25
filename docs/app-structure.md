# App Structure Convention

Expo Router (v57) app. Routes live in `src/app/`, everything else in `src/`. Import alias is `@/*` → `src/*` (and `@/assets/*` → `assets/*`), configured in [tsconfig.json](../tsconfig.json).

## Directory layout

```
anipoex/
├── src/
│   ├── app/                         # Expo Router file-based routes (thin wrappers)
│   ├── features/                    # group screens by feature (all folders kebab-case)
│   │   └── <feature>/               # global folders below + screens/
│   │       ├── providers/
│   │       ├── hooks/
│   │       ├── utils/
│   │       ├── ...
│   │       └── screens/
│   │           ├── <screen>/
│   │           │   ├── components/  # only used in this screen
│   │           │   ├── hooks/       # only used in this screen
│   │           │   ├── constants.ts # only used in this screen
│   │           │   ├── <screen>.tsx
│   │           │   └── index.ts     # export * from './<screen>'
│   │           └── home.tsx         # simple screen — single file, no folder
│   │
│   ├── components/                  # global — reused across features
│   │   ├── ui/                      # design system (button, icon, typography…)
│   │   ├── layout/                  # structure (header, tabs, toolbar…)
│   │   ├── blocks/                  # product pieces built from ui/ (empty-state, palette-rail…)
│   │   │   ├── <component>/         # complex or multi-platform component
│   │   │   │   ├── <sub-component>/ # only used by this component (no nested components/)
│   │   │   │   ├── <component>.tsx
│   │   │   │   └── index.ts         # export * from './<component>'
│   │   │   └── <component>.tsx      # simple component — single file, no folder
│   │   └── native/                  # native Text, Image, TopAppBar, ButtonGroup, DropdownMenu, SegmentedListItem and constants for SwiftUI / Compose; plain Android views at its root (BitmapRegionImage)
│   ├── hooks/                       # global hooks
│   ├── providers/                   # global providers
│   └── utils/                       # global helpers
├── modules/extension-runtime/{android,jvm}  # Mihon extension host: Android module, shared JVM core (desktop + iOS)
├── desktop/                         # Electron app (macOS, Windows) that runs the JVM core as a sidecar
│   ├── main/                        # main process: window, IPC, the app's own features (entry main.js)
│   │   └── requests/                # what the window loads: its schemes, cover headers
│   ├── runtime/                     # the JVM side: sidecar.js starts it
│   │   └── host/                    # what the JVM asks the app for (`Host`), one file per ios/*Host.swift
│   ├── preload/                     # what runs inside a renderer: the app's window, sources' WebViews
│   ├── scripts/                     # dev and build helpers, not packaged
│   └── build/                       # electron-builder resources: the macOS app icon
├── scripts/app-icon/                # generates the app icon, splash and favicon (docs/app-icon.md)
└── assets/                          # images, fonts, icons (@/assets/*)
```

Every global component sits in one of the four groups; nothing loose at the root of `components/`.

Constants live next to what uses them (`constants.ts` inside the screen or component folder), not in a global `constants/`.

Global resources (`components/`, `hooks/`, `providers/`, `constants/`, `utils/`) sit at the **root of `src/`**, as siblings of `features/` — there is no `shared/` wrapper. Anything reused by two or more features lives here; anything tied to one feature lives under `src/features/<feature>/`.

## Screen pattern

Each screen is a **single file** (`<screen>.tsx`) that owns its data-fetching, state, and UI. No container/presentational split — extract logic into **hooks** in the screen's `hooks/` folder, or keep it in the screen file.

Styles go in the screen file unless large enough to warrant `<screen>.styles.ts`.

```
anime/
└── screens/
    └── anime-detail/
        ├── anime-detail.tsx         # screen (data + UI in one file)
        ├── hooks/                   # extracted logic if the screen is complex
        │   └── use-anime.ts
        ├── components/              # private sub-components
        │   ├── episode-list.tsx
        │   └── episode-sheet/       # its own pieces sit beside it, not in components/
        │       ├── episode-row/
        │       ├── episode-sheet.tsx
        │       └── index.ts
        └── index.ts                 # export * from './anime-detail'
```

## Route files (`src/app/`)

Route files are **thin wrappers** — they only import the screen from `src/features/` and render it. All logic lives in the feature screen.

```tsx
// src/app/anime/[id].tsx
import { AnimeDetail } from '@/features/anime/screens/anime-detail'

export default function AnimeDetailScreen() {
  return <AnimeDetail />
}
```

- Function name is `PascalCase` + `Screen` suffix (`AnimeDetailScreen`, `HomeScreen`).
- Per-screen navigation UI (`Stack.Title`, `Stack.Toolbar`, search bar) lives **in the feature screen** — the v57 declarative API renders it from there, next to the state it reads.
- Options shared by every route in a stack (header, presentation defaults) go in the route's `_layout.tsx`.

## Rules

### Naming

- **kebab-case** for every folder and file inside `src/` (files, hooks, components alike).
- Route files follow Expo Router conventions (`_layout.tsx`, `[id].tsx`, `(group)/`).
- Platform-specific files use a suffix before the extension: `.ios`, `.android`, `.native` (iOS + Android), `.web`.

### Barrel exports (`index.ts`)

- Every folder-based component/screen **must** have an `index.ts` re-exporting the main file.
- Re-export the file **without** a platform suffix: `export * from './tabs'` (Metro resolves `tabs.web.tsx` automatically).

### Scope of internal folders

- `components/`, `hooks/`, `utils/` nested inside a screen or component folder are **private** to it.
- **One `components/` per path.** A component that already sits under a `components/` folder (global, a feature's or a screen's) keeps its private pieces directly in its own folder (`tracking-sheet/status/`, `manga-card/cover-image/`), never in another `components/`.
- Anything reused across screens or features belongs in the global folders at the root of `src/`.

### Hooks, utils and constants

- A hook extracted from a screen or component goes in that folder's `hooks/` (`status/hooks/use-status.ts`), never loose next to the component.
- A non-hook helper goes in that folder's `utils/` (`source-list/utils/row-content.ts`).
- The only loose files allowed are one generic `constants.ts` and/or one generic `utils.ts` at the folder root, while it's the only file of its kind there. A second helper moves them all into `utils/`.

### Code style

- Module-level constants (`const LABEL = …`) go after the last import, never between imports.
- A prop or function of a cross-platform module that applies to one platform says so with a JSDoc `@platform web` (or `ios`, `android`) tag on its own line under the one-line text, not a `Web:` prefix (`src/components/ui/bottom-sheet/bottom-sheet.tsx`). Code in a web-only file needs neither.
- An icon in `Icons` (`src/components/ui/icon/icons.ts`) is always referenced from there, never as its glyph name, so changing the registry changes every place: also SwiftUI `systemImage` (`sfSymbol(Icons.refresh)`) and toolbar `icon` props. Only glyphs it doesn't hold stay inline.

### Feature vs global

| Location                      | When to use                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/features/<feature>/`     | Code tied to a specific feature (screens, feature-level providers, hooks, utils)                |
| `src/{components,hooks,...}/`  | Code used by two or more features, or truly generic (design-system components, global hooks)    |

### Platform-specific files

Any module (component, hook, util) with more than one platform implementation **must** live in its own kebab-case folder with an `index.ts` — no flat `foo.tsx` + `foo.web.tsx` pairs at the parent level. The **default file** (`<name>.tsx`) is the fallback implementation and owns the shared props/types; platform files import them from it.

```
chart/
├── chart.tsx           # default (also web) — exports ChartProps type
├── chart.ios.tsx       # iOS override — imports ChartProps from './chart'
├── chart.android.tsx   # Android override
└── index.ts            # export * from './chart'
```

With `.ios` + `.android` (or `.native`) files, the default file is the web implementation: never add a `.web` file beside them (`src/components/ui/calendar/`).

Metro resolves the correct file at build time; `index.ts` always points to the unsuffixed one. Consumers import the folder (`@/components/ui/chart`) and never a platform file directly.

The default file takes the same extension as its platform files, even without JSX: Metro tries every platform for `.ts` before any for `.tsx`, so a default `chart.ts` beats `chart.ios.tsx` and native runs the web code.

A platform file can import **types** from `./chart`, but never runtime values: inside `chart.ios.tsx`, `./chart` resolves back to `chart.ios.tsx` itself. Logic shared by every platform lives in the folder's `hooks/` or `utils/`.

A module that only does something on web (keyboard behavior, a web-only wrapper) keeps the default file as the native passthrough, which owns the props, and puts the web code in `<name>.web.tsx` (`src/components/ui/hidden-range/`).

A component that only adds props to a `panelui-native` one keeps its default file as `export * from "panelui-native/components/<name>"`, never a wrapper, and declares the props in a `types.d.ts` beside it with `declare module`. The file needs an `export {}` (or an import): without one it replaces the module instead of extending it (`src/components/ui/progress/types.d.ts`).

### Native screens

Native screens (`.ios.tsx` / `.android.tsx`) write SwiftUI / Jetpack Compose through `@expo/ui` directly; the web file keeps PanelUI and Uniwind. No shared component API translates one into the other.

- **Inside a `Host`, no `className`.** Layout and styling are the platform's own stacks and `modifiers`. Uniwind classes are for React Native views (web, the `Host` itself, headers, lists).
- **Text** comes from `@/components/native/swift-ui/text` or `@/components/native/jetpack-compose/text`: the native `Text` in the app's font. On Android it always takes a `typography` (default `bodyLarge`), since `@expo/ui`'s Compose `Text` never inherits a slot's text style; name the slot's style where M3 sets one (`labelLarge` in a button, `labelSmall` in a badge). A span nested in a SwiftUI `Text` must be `@expo/ui`'s own `Text`, imported under a biome-ignore: `@expo/ui` drops any other child, the house `Text` included, without a warning (the readers legend in `manga-detail/components/community/community.ios.tsx`), and the outer `Text` doesn't redraw when a span's string changes in place: key it on what changes so it remounts (`thread-sheet/components/thread-text/thread-text.ios.tsx`). An empty Compose `Text` still takes a line's height, where SwiftUI's takes none: render it only when it has text (the over-cover title in `manga-card.android.tsx`).
- **Remote images** come from `@/components/native/swift-ui/image` or `@/components/native/jetpack-compose/image` (`modules/image`: SDWebImage / Glide, the engines behind expo-image). Never `@expo/ui`'s Compose `Image` for a URL: it decodes at full size, and a source's oversized cover (5492×8000) kills the app with "Canvas: trying to draw too large bitmap".
- **A person's picture in a circle** is the house `Avatar` (`@/components/ui/avatar`) on every platform, never a hand-built `ZStack`/`Box` with `clipShape`: it sizes, fills and loads the image the same way everywhere (`review-item.ios.tsx`).
- **No RN view per list item inside a `Host`.** An `RNHostView` in every grid card (an RN `LinearGradient` scrim) took the Android manga grid from 7% to 19% janky frames. Draw it in Compose: a gradient is the `linearGradient` modifier (`@/components/native/jetpack-compose/linear-gradient`, registered by `modules/modifiers`), on any component (`manga-card.android.tsx`).
- **Colors** on Android come from one `useThemeM3Colors()`; Ink is Material's monochrome scheme (`useMonochromeColors`, passed to every house `Host` as `colorOverrides`), since `@expo/ui`'s seed builds only TonalSpot and tinted Ink teal; destructive actions use `m3.error` / `m3.onError`, not a second scheme seeded from `destructive`. They are `#rrggbbaa`: a tint replaces the last byte (`touchable-native-feedback.tsx`); an alpha put in front crashes Compose with "Unknown color".
- **Spacing** in dp: `GUTTER` from `@/components/native/constants`, plain numbers otherwise.
- **Side insets on Android are ours to add, once**: Compose in a `Host` sees no window insets, so in landscape the camera cutout covers the content. The page or list adds them (`useSidePadding`, or `insets.left`/`right` in `contentPadding`) and its rows pad only by `GUTTER`; a rail that scrolls to the edge takes them in its own `contentPadding`. On iOS the `Host` insets its content by itself, except with `ignoreSafeArea` (`toast.ios.tsx`).
- **Android header** is an M3 top app bar in Compose (`TopAppBar`, `modules/top-app-bar`), drawn by the stack's `header` option (`header.android.tsx`) from the screen's options; `Toolbar` puts its items in `headerRight`. A bar that must leave as the list scrolls (with its tabs) goes in the screen's own Host with `headerShown: false` (`manga-list.android.tsx`): the header's Host is another Compose tree and never sees the list's scroll. A screen's own title (`Stack.Title asChild`) is Compose on Android, for the bar's title slot (`chapter-reader/components/reader-title/reader-title.android.tsx`). The header fills when a Compose list scrolls through `pinnedScrollBehavior` (`modules/modifiers`, M3's nested-scroll behavior) on a `Box` around the list (`extension-list/components/list-content/list-content.android.tsx`): a 1dp top sentinel left the lazy list before reporting a move, and `@expo/ui` drops the events of modifiers on a `LazyColumn` itself.
- **A Compose search field that filters in place is `SearchBarDefaults.InputField` in our own row, never M3's `AppBarWithSearch` or collapsed `SearchBar`**: they wrap the field in `DisableSoftKeyboard` and leave typing to an expanded search view, so the keyboard never opens (`TopAppBarView.kt`). The system back that should close a focused field is caught by the field's `onPreviewKeyEvent`: with the keyboard gone the back reaches the field first and Compose clears its focus, so a `BackHandler` or dispatcher callback keyed on focus is already gone and a pushed screen pops.
- **An `enterAlways` bar above its content takes `snapAnimationSpec = null`**: the bar moves the content with it, so M3's default snap undid every drag shorter than half the bar once the finger lifted (`TopAppBarView.kt`).
- **A choice of a few options** on Android is `ButtonGroup` (`modules/button-group`), M3 Expressive's connected group, not `SegmentedButton`, which M3 no longer recommends (`options-sheet.android.tsx`).
- **A list of choices or actions in a sheet** on Android is `SegmentedListItem` rows (`modules/segmented-list-item`, M3 Expressive's segmented list item) 2dp apart, not rows with dividers: M3 keeps dividers for lists with no container. A single-select row passes `selected` and gets the radio role; per M3 it holds no second action, which goes in its long-press menu (`tracking-sheet/status/status.android.tsx`). A choice whose second press does something (Sort reverses) leaves `selected` out and marks the chosen row with colors: Compose drops a chosen radio's click for TalkBack (`options-sheet/sort-row/sort-row.android.tsx`).
- **Menus** on Android are M3 Expressive's grouped dropdown menu (`modules/dropdown-menu`), built by the house `Menu`; not `@expo/ui`'s `DropdownMenu`.
- **A popover of rows** on Android is M3's rich tooltip (`TooltipBox` `isPersistent focusable`, heading and rows in `RichTooltip.Text`, no `Title` or `Action`): with `focusable` only its rows are in the accessibility tree while open. Either slot makes M3 pad the text from its first baseline: empty, a ~40dp gap; scrolling, the gap grew as the list moved (`manga-detail/components/titles/titles.android.tsx`).
- **A row's long-press menu** is the house `ContextMenu` (`@/components/ui/menu`), on every platform: SwiftUI's `ContextMenu` on iOS, the Expressive menu opened by a long press on Android, Base UI's context menu (right-click) in panelui-web's menu parts on web. The row keeps its tap; its items are the same `MenuItem`s as `Menu` (`source-list/utils/row-menu.ts`).
- **A local Compose module keeps the Compose names**: the component, its module and its props are named after what it wraps (`TopAppBar`, `DropdownMenu`, `scrollBehavior="enterAlways"`), not new ones.
- **A Compose slot that comes or goes after mount doesn't show**: `@expo/ui`'s slotted components (`ListItem`, `TopAppBar`…) and ours find their `SlotView`s as they compose, and a new child recomposes only the last `Children` call, so a slot added later shows only if a prop changes too. Keep the slot mounted and change what's inside; `SegmentedListItem` remounts by its slot names instead (`segmented-list-item.tsx`), as `RNHostView` keys its native view.
- **An `@expo/ui` Compose `colors` prop never goes back to `undefined`**: most of its records (`ButtonColors`, `AssistChipColors`) aren't nullable, so an object then `undefined` throws "Cannot set prop 'colors'… Could not cast dynamic value to ReadableMap" (the source sheet's title search, on Stop). Pass `{}` for the default colors (`toolbar.android.tsx`).
- **An icon button in a `Host` with list rows** is the house `IconButton` / `IconToggleButton` (`@/components/native/jetpack-compose/icon-button`), which sets its own colors: `@expo/ui`'s without a `contentColor` takes the one M3 saved from the first icon button drawn under the `Host`'s color scheme, and after a theme switch that is the old theme's, from a row still animating (the tracking sheet's ⋮ stayed pale, reopened too).
- **A local Compose view's event can't share a name with a React Native bubbling event** (`onChange`, `onSelect`…): the view throws "Event cannot be both direct and bubbling" (`ButtonGroup` uses `onToggle`, the menu `onItemPress`).
- **iOS list rows**: tap is the row's primary action; secondary actions go in a `ContextMenu` (all of them) and `SwipeActions` (the frequent ones), never as trailing icon buttons. The trailing edge only shows state (checkmark, loader) or one labeled action when the row exists for it: text for the common one, a pill for the one that should stand out (Install and Update in the extension list). In `SwipeActions`, destructive actions (Delete, Remove, Uninstall) take the leading edge and the rest the trailing one (`extensions/screens/repo-list/repo-list.ios.tsx`). The content takes `ROW_FILL` (`@/components/native/swift-ui/constants`) so every gesture lands anywhere on the row. See `source-list/components/available-item/available-item.ios.tsx`, `extension-list/components/list-item/list-item.ios.tsx`. On a pushed screen, iOS 26's full-width back swipe takes a rightward drag, so a leading `SwipeActions` edge never opens: put its swipes on the trailing edge (`activity/screens/activity/components/queue-item/queue-item.ios.tsx`). An inset-grouped section's first row clips its text at the rounded corner, even with a clear background and no insets: pad it (the Stats range lost a "1", `stats/screens/stats/stats.ios.tsx`).
- **A collapsible group in a `List` is a `Button` row with an Expanded/Collapsed `accessibilityValue`, not a `DisclosureGroup`**: VoiceOver reads its row as a heading of its own with no state, a state on the label made a second element, and one on the `DisclosureGroup` reached every row in it (`manga-detail/components/detail-list/detail-list.ios.tsx`). On Android the row takes `role("button")`, `heading()` and `stateDescription("Expanded" | "Collapsed")` (`@/components/native/jetpack-compose/`, registered by `modules/modifiers`): M3's clickable list item sets no role, and `@expo/ui`'s `semantics` takes only `contentDescription`, which on the chevron TalkBack read as a label, not a state (`detail-list.android.tsx`).
- **`expo-widgets` layouts** (`'widget'` functions: Live Activities, custom notifications) run in their own runtime: only raw `@expo/ui` components, no house `Text`/`Icon`, no module-scope values; pass icons and strings in props. Android's notification text is black unless colored: take colors from `getMaterialColors()`, the device palette in the shade's scheme. Their folders are exempt from the restricted-imports lint in `biome.json` (`manga/utils/scan-activity/`, `downloads/utils/download-activity/`).
- **Widget images and buttons**: an image is only a local file in `widgetsDirectory`, never a URL (`src/utils/widget-image.ts`). A `Button`'s `target` reaches JS through `addUserInteractionListener` with no activity id, so the target names what it acts on (`stop:<key>`, `scan-activity/utils/widget-props.ts`). Android sheds notification updates above ~5/s per app, the final `ongoing: false` included: every notification shares one limiter and coalesces to the latest props (`notificationLimiter`, `coalesce` in `src/utils/widget-updates.ts`). An Android notification's `post()` and `update()` reject any `undefined` value in their props, nested ones too, and the scan's limiter swallowed the error: a notification froze at its first post, or never showed: post and update through `src/utils/post-notification/`, which drops them. Work that must keep running off screen: see "Background work" in `AGENTS.md`.
- **Nothing in a `Host` sits over a native sheet.** A SwiftUI sheet covers the root view, and inside react-native-screens' `FullWindowOverlay` the `Host`'s SwiftUI content never mounts. A native sheet that shows toasts mounts `SheetToastHost` in its own screen, and the root's host steps aside while it's up (`src/components/ui/toast/toast.ios.tsx`, `repo-list.ios.tsx`). On Android an M3 sheet is its own window over the snackbar: the house `BottomSheet` mounts a `SheetToastHost` at the top of its content, so toasts show there while it's open and an unanswered one moves with the host; a screen adds nothing (`toast.android.tsx`). On iOS a browser (`openExternal`) started while a SwiftUI sheet is closing never shows: open it over the sheet, which it covers, and close the sheet only after (`update-sheet.ios.tsx`).
- **A `Host` takes every touch in its box, empty parts included.** A `Host` laid over other views (the Android snackbar's) is offset to clear them, never padded: 88dp of Compose padding left it over the select toolbar and no menu opened (`toast.android.tsx`). What floats at a screen's foot (the tab bar, a FAB, the select toolbar) claims its room with `useToastInset`, and the snackbar rises above the highest.
- **A `Host` empties the moment React unmounts it**: `@expo/ui` drops its SwiftUI children at once, so a Reanimated `exiting` animates an empty box. Play the exit in SwiftUI first (`opacity`, `offset` under `animation`), then unmount (`present` in `toast.ios.tsx`).
- **A `Host` that slides in by transform takes `ignoreSafeArea="all"`.** Started above the safe area, it gets a top inset that SwiftUI keeps after it settles, so the content draws below the `Host` while Yoga's box stays in place (`toast.ios.tsx`). It also keeps the window position it had mid-slide for VoiceOver: the toast's frames sat 54–81pt above where it drew, and a label change didn't move them. With VoiceOver on the toast doesn't slide: it fades in place through PanelUI's per-toast `reduceMotion`. Not a remade `Host` (a new `key`) after the slide: it dropped VoiceOver's focus and cancelled a tap on Undo at that moment.
- **A carousel that moves by itself**: @expo/ui's Compose carousels can't be scrolled from code, so Android uses the local `HorizontalMultiBrowseCarousel` (`modules/horizontal-multi-browse-carousel`, `autoAdvanceInterval`), which waits out a drag in Compose. M3 places each item's mask and offset from the scroll state, and Compose stops watching that while its view is detached (a push over Home, the app in the background): a scroll meanwhile left blank, mis-sized cards on return, so the module recreates the carousel, keeping its state, on each reattach. On iOS, `scrollPosition` written inside `withAnimation` takes `anchor: "leading"`, or the card stops at the trailing edge (`home/components/hero-section/hero-section.ios.tsx`).
- **Loops run in Reanimated, not Compose.** In the source sheet's list, `@expo/ui`'s `background` with `animationSpec` jumps to its target, and it has no repeating animation: a pulse is PanelUI's `Skeleton` in an `RNHostView` (`rail-content/rail-content.android.tsx`). Its `graphicsLayer` ignores every value, plain or `animated` (58.0.29's `resolveAnimatable` gets RN `Dynamic`s and falls back to the defaults).
- **A fade that something must follow is the local `animatedAlpha` modifier** (`@/components/native/jetpack-compose/animated-alpha`, registered by `modules/modifiers`): a tween that reports when it ends, even with nothing to fade (a toast done in the same frame it started). `AnimatedVisibility`'s exit is a spring with no spec whose tail runs ~340 ms: the Android toast's outcome either scaled in over the fading bar or waited on an empty screen (`toast.android.tsx`).
- **`@expo/ui`'s Compose `RangeSlider` keeps its own value while dragged** and takes its props again only when they change: fed each drag value back as `startValue`/`endValue`, it collapsed the M3 sheet it sat in. Pass the committed ends, show the live value in a label, and commit in `onValueChangeFinished` from a ref, since a tap's finish comes in the same frame as its change (`search-filters/filters-panel/filters-panel.android.tsx`).
- **A Compose list in a native `formSheet` takes `nestedScrollInteropConnection()` on its parent** (`@/components/native/jetpack-compose/nested-scroll-interop-connection`, registered by `modules/modifiers`). Without it the sheet's `BottomSheetBehavior` and the list both take the drag: after a pause, a drag back up moved the sheet instead of scrolling the list. The interop marks the whole `Host` as the list, so the header goes in its own `Host` (`matchContents`) or it no longer drags the sheet (`source-list.android.tsx`, `repo-list.android.tsx`).
- **Sheets sit beside lists, not in their rows.** A `BottomSheet` inside a Compose `LazyColumn` row closes and reopens when the list re-lays out (it empties while scrolled): render it next to the list and share its open state through an observable (`manga-list/components/options-sheet/options-sheet.android.tsx`).
- **A Compose `BottomSheet` is a window of its own**: a link to another tab left the tracking sheet drawn over it. The house `BottomSheet` shows only while its screen is focused and comes back with it (`useScreenFocused`, `src/components/ui/bottom-sheet/`), so a sheet needs no focus check of its own.
- **Moving the screen reader's focus to an element in a `Host`** is `accessibilityFocus(label, { watching, armed, fallback })` (`@/components/native/swift-ui/accessibility-focus`, `@/components/native/jetpack-compose/accessibility-focus`, registered by `modules/modifiers`): Compose has no API for TalkBack's focus and SwiftUI's `accessibilityFocused` reaches only a view it marks, so the modifier finds the element by its label and focuses it through Compose's node provider or UIKit (Home's Try again, `home.android.tsx`). Watch from the action that may take the focused element away, and arm as it leaves: the reader's first move after arming is its own, any other is the user's and cancels the move, and `fallback` is said whenever focus stays put.
- **A tap on a container that isn't a TalkBack action is `onTap`, not `clickable`** (`@/components/native/jetpack-compose/on-tap`, registered by `modules/modifiers`): a `clickable` parent merges its children into one TalkBack node, which made a whole sheet one item. `onTap` still gets the taps its children leave (`src/components/ui/bottom-sheet/bottom-sheet.android.tsx`).
- **A clickable with its own `contentDescription` still reads its children's text after it**: TalkBack said a Read next card's title and reason twice, and "Japan, JP" for a country chip. Put `clearAndSetSemantics()` (`@/components/native/jetpack-compose/clear-and-set-semantics`) on the children the description already says, never on a child with its own action (`read-next-section.android.tsx`). A `SegmentedListItem` takes `accessibilityLabel` instead, which clears its headline, overline, supporting and leading (`sort-row.android.tsx`); a `clearAndSetSemantics()` last in a `clickable` modifier's chain keeps its label and click and clears all inside (`manga-card.android.tsx`), but on an `@expo/ui` button, which adds its click inside its `modifiers`, it clears the click too: put it on the button's children (`comment-item.android.tsx`). A labelled group that isn't clickable needs that too: with only its children cleared it's no leaf, and TalkBack reached it out of reading order (`described` in `stats/screens/stats/stats.android.tsx`).
- **A Compose `BottomSheet` opens half-expanded** (M3's partial state), and content taller than half the screen runs under the navigation bar, footer included. A sheet that can grow past half opens `expanded` (`manga/components/offset-sheet/offset-sheet.android.tsx`).
- **A `Dialog` in an iOS `List` goes inside a row's stack**, never beside the rows: as a section's own child it gets an empty row (`account/components/sign-out/sign-out.ios.tsx`).
- **A row of an iOS `Form` or `List` still off screen doesn't exist**: `focus()` on its field does nothing. To take the user there, give the field `autoFocus`, which focuses as the row appears, and the list `scrollToFocus` (`@/components/native/swift-ui/scroll-to-focus`, registered by `modules/modifiers`), which pages until it does (a refused Save, `local-catalog/screens/add-manga/add-manga.ios.tsx`).
- **A glass field goes above the `List`, not in a row**: an inset-grouped section clips its rows and the list its top edge, cropping the shadow. It sits in the header's `VStack` (`source-list/source-list.ios.tsx`, `repo-list.ios.tsx`). Glass cards in a horizontal `ScrollView` give it `scrollClipDisabled()`, or the scroller crops their shadow above and below (`home/components/continue-section/continue-section.ios.tsx`).
- **A SwiftUI menu `Picker` keeps the tint it was built with**: a theme switch recolors toggles but leaves its value in the old `primary`. Key it on the color (`key={primary}`, `settings/settings.ios.tsx`). With a two-line label it drops its value below the label: put the text in an `HStack` beside the picker with `labelsHidden()` and `fixedSize()` (Skip slow sources, same file).
- **A sheet's title row is `SheetHeader`** (`@/components/blocks/sheet-header`): title, optional count, subtitle and icon actions, on every platform. On iOS one action is a glass circle and two or more share one glass capsule, with a selected one tinted primary. An edit bar (Cancel, title, OK or Post) is not a title row: iOS field views keep `manga/components/field-header.ios.tsx`, and the new-thread sheet its own. A `Section` header's action is text, a borderless button or a `Menu` from `@/components/ui/menu` with a text label (`source-list.ios.tsx` "Manage", the extension list's "Update all").
