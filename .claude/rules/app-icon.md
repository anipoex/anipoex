---
paths:
  - "apps/expo/assets/expo.icon/**"
  - "apps/expo/assets/images/**"
  - "apps/electron/build/**"
  - "apps/expo/scripts/app-icon/**"
---

# App icon

The icon, splash and favicon files are generated: read [apps/expo/docs/app-icon.md](../../apps/expo/docs/app-icon.md), change `CONFIG` in `apps/expo/scripts/app-icon/build.ts` and run `bun run icon:build` in `apps/expo`. Never edit `apps/expo/assets/expo.icon`, the `android-icon-*`, `splash-icon*`, `favicon`, `icon.png` or `apps/electron/build/icon.png` files by hand.
