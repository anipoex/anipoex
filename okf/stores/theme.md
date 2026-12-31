---
type: Persisted Store
title: Theme
description: The theme family and the light / dark / system preference.
resource: ../../apps/expo/src/state/theme/
tags: [theme, preferences, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

Section `theme` of [settings](settings.md).

| Field | Values | Default |
|---|---|---|
| `family` | `default`, `ink`, `moon`, `grass` | `default` |
| `preference` | `system`, `light`, `dark` | `system` |

`default` is the app icon's violet; `ink` is black and white. `mode` (the painted light or dark) is computed, not stored: `system` follows the OS
and re-reads it when it flips.

The native apps read and write the same section, so the choice syncs with the earlier apps.
