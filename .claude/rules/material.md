---
paths:
  - "packages/compose-ui/**"
  - "apps/android/**"
  - "apps/windows/**"
---

# Material 3 Expressive

Android and Windows follow [Material 3 Expressive](https://m3.material.io); the Apple app follows Apple's guidelines instead.

- **Newest stable library**: `org.jetbrains.compose.material3` in `packages/compose-ui/build.gradle.kts` (1.13.0 is Android's 1.5.0, where Expressive became stable). Never `androidx.compose.material` (Material 2), and no alpha without asking.
- **Before building a screen or component, read its guidelines page** (`m3.material.io/components/<name>/guidelines`), which wins over memory. The site needs JavaScript, so a plain fetch comes back empty: read it with headless Chrome (`--headless=new --user-data-dir=<temp> --virtual-time-budget=10000 --dump-dom <url>`).
- **Theme**: everything sits in the one `MaterialExpressiveTheme` of `AnipoexApp.kt`. Take colors, shapes and type from `MaterialTheme`, never literals.
- **Motion**: `MaterialTheme.motionScheme` springs, not durations and easings: `*SpatialSpec` for what moves, resizes or changes corners, `*EffectsSpec` for color and opacity.
- **Look**: take it from the [example pictures](https://developer.android.com/develop/ui/compose/designsystems/material3). On a wide window that is one tinted background behind the rail and the list, scrolled or not, with the page as a lighter card on it (`Panel` in `shell/AdaptiveShell.kt`); on a phone the bar tints only over scrolled content.
- **Icons**: every menu item has one. An icon copied from Expo's set needs its `@android:color/white` made `#FF000000` and its `android:tint` and `autoMirrored` removed, or Compose Desktop crashes drawing it.
- **Current components**: connected `ButtonGroup` over segmented buttons, `SegmentedListItem` for grouped rows, `DropdownMenuPopup` with groups for menus (never `DropdownMenu`, the old square one), floating toolbars, wavy progress indicators, shape-morphing toggles.
- **Width decides the layout** (dp): under 600 one pane and a navigation bar; 600–839 one pane, or two when content is light; from 840 two panes. Never by device. A navigation rail is the only navigation shown and holds 3–7 items.
- **Sheets**: `AdaptiveSheet` (`shell/AdaptiveSheet.kt`), a bottom sheet on phones and a dialog on wider windows; never `ModalBottomSheet` directly.
- **List and detail**: the back button shows only in one pane, the selected row only in two.
