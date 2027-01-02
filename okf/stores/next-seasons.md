---
type: Persisted Store
title: Next seasons
description: Sequels the user hid from suggestions or was already told about, and the finished manga a scan asked a detail for.
resource: ../../apps/expo/src/features/manga/state/next-seasons.ts
tags: [sources, reading, persistence, notifications]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

A finished manga whose sources carry chapters past its total (the sequel's rows of its
[season offsets](season-offsets.md)) leads to that sequel. The app suggests it in three
places, from what is already cached and with no request of its own:

- **The detail's card**, under Tracking: the sequel with its cover, publication status and
  how many chapters the sources carry ("Releasing · 22 chapters past ch. 81"), opened by
  tapping its row, with *Add to Planning* and a ✕ that hides it (with Undo). A sequel already
  on the list is a plain link showing its status and progress ("Reading · c.5", or "Planning"
  alone before any chapter), with no Add
  and no ✕. When the sources run past a finished sequel's own total too, the card follows
  the chain, up to three entries, one row each ("Continues in 2 entries"), and only the one
  missing from the list gets Add. A sequel no source reaches yet is a quiet link, "Not on
  your sources yet". How far the sources reach is the furthest of their last scan and any
  chapter list opened since launch (an excluded source's left out), so the card and Home's
  row agree with the list's *Next season* rows; a notice counts from the scan alone. Each
  row reads as one link, spelled out: "<title>, not on your list, Releasing, 22 chapters
  after chapter 81".
- **A notice** from a scan, joining the new-chapter notifications ([seen reach](seen-reach.md)):
  the sequel's title, "New season of <prequel> · N chapters" and its cover; a tap opens the
  sequel. The finished manga's own notice no longer counts the sequel's chapters. None for a
  sequel on the list, being added (an offline add waiting to be sent included), hidden or
  already announced on any device.
- **Home's *New seasons*** row ([Home layout](home-layout.md)): one card per sequel, the
  chapters the sources carry in its badge and the manga it follows below; its menu offers
  *Add to Planning*, *Open <prequel>* and *Not interested*, which hides it.

Only the sequel's status and cover are asked for beyond what the detail already brought,
inside the same requests ([MangaDetail](../operations/manga-detail.md),
[Prequels](../operations/prequels.md)). A scan that finds a finished manga past its total
with no detail cached asks for that detail once per device, one manga per scan, only
while the app is on screen (a failed request may try again on a later scan); in the
background it waits for the detail to be opened. When that sequel's own total is passed
too, the same scan follows the chain with [Prequels](../operations/prequels.md), up to two
more requests, as the detail's card does when opened.

Two stores:

- **Sequel marks** (key `sequel-marks`): `{ [anilistId]: { hiddenAt?, noticedAt? } }`, in
  epoch ms. `hiddenAt`: the user hid it, from the card's ✕ or Home's *Not interested*; Undo
  removes it, and so does *Show* on the quiet row under the manga's "Next season" chapters,
  "Hidden: <title>" (or "Hidden: N sequels" with their titles), which brings them back to
  the card. A hidden sequel on the list stays on the card and is not in that row.
  `noticedAt`: a scan posted its notice. Survives sign-out and [syncs](sync-meta.md) per
  field, so a sequel hidden or announced on one device is so on all.
- **Asked** (key `sequel-details-asked`): `{ [anilistId]: true }`, the finished manga a
  scan asked a detail for. Not synced.

## In the native apps

The detail's card, the row that brings the hidden ones back, Home's *New seasons* and the notice
of a scan are the same. The marks are too, and sync with the earlier apps' in both directions.
What differs:

- Home and each scan on screen ask for up to three missing details
  ([Prequels](../operations/prequels.md)), so the *asked* store isn't kept.
- Windows shows no notice of a new season.
- Opening a sequel from the card replaces the open manga: the way back is to the page it was
  opened from, not to the manga before.
