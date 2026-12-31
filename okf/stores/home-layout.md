---
type: Persisted Store
title: Home layout
description: Which sections Home shows and in what order — one of three presets, or the user's own.
resource: ../../apps/expo/src/state/settings/
tags: [home, preferences, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-05T00:00:00Z }
---

Section `home` of [settings](settings.md).

| Field | Values | Default | Meaning |
|---|---|---|---|
| `preset` | `balanced`, `discover`, `personal`, `custom` | `balanced` | The preset whose sections Home shows, in its order; `custom` when a toggle or move leaves none matching, and a preset again once one does. |
| `order` | every section id, once | balanced's sections, then the rest | The order sections appear in, shown or not. |
| `on` | section ids | balanced's sections | The sections Home shows. |

Section ids: `continue`, `seasons`, `reading`, `trending`, `because`, `genres`, `following`, `releasing`,
`new`, `top`, `manhwa`, `planning`, `global`. `because` is shown as *Read next*
([Read next](../metrics/read-next.md)); the id stays so saved layouts keep its place.
`reading` is *Your reading*, the streak card ([reading streak](../metrics/reading-streak.md)).
`seasons` is *New seasons*, the sequels the user's sources run on into
([next seasons](next-seasons.md)); Home layout says it comes "From your scans" where the
account sections say "AniList account".

| Preset | Sections shown, in order |
|---|---|
| `balanced` | continue, seasons, reading, trending, because, genres, following, releasing, new |
| `discover` | trending, releasing, genres, new, top, manhwa, global |
| `personal` | continue, seasons, reading, because, planning, following, trending |

Picking a preset puts its sections first, in its order, and hides the rest, which follow
in the list order above. Home shows `order` minus what is off, and asks
[HomeSections](../operations/home-sections.md) for exactly those sections.

A layout saved by another build is read leniently: unknown ids are dropped, missing ones
come back hidden at the end, and anything unreadable reads as `balanced`.

*Your reading* came after layouts were saved, so once per device a layout that is still
exactly the old Balanced or Personal (same sections, same order) gets it in its preset
place; any other layout gets it hidden at the end and shows as `custom` until it matches a
preset. *New seasons* came later still and joins the same way, once per device
(`device.homeSeasonsAdded`), after *Continue reading*; a Balanced or Personal older than
both cards gets both. Discover and a custom layout get it hidden. The device remembers each ran (`device.homeReadingAdded`, not synced), so turning
the card off sticks and a sync from another device doesn't bring it back.

The user edits it in Settings → Home layout (`/settings/layout`), also reached from
"Customize home" at the end of Home: a preset, a switch per section, and its place in the
list (dragged on iOS and web, moved from a row's long-press menu on Android).

The native apps keep the same section, with the same presets and the same lenient reading, so a
layout made in either shows in the other. They do without the once-per-device additions: a layout
without *Your reading* or *New seasons* has them hidden at the end. A section is dragged on Mac,
iPad and iPhone, and moved from its menu on every system.
