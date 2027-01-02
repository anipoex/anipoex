---
type: Persisted Store
title: Settings
description: Every setting in one table, so it can travel as one object; the device's own values kept apart.
resource: ../../apps/expo/src/state/settings/
tags: [preferences, persistence]
generated: { by: claude-code/claude-opus-5-5, at: 2026-11-09T00:00:00Z }
---

Key `settings`, one object:

| Section | Holds | Page |
|---|---|---|
| `version` | `0` until the older tables were moved in, then `1` | |
| `theme` | family and light / dark / system preference | [Theme](theme.md) |
| `home` | Home's sections and their order | [Home layout](home-layout.md) |
| `mangaList` | grid density and title position, and `refresh`: `onOpen` (on by default) and `minutes` (15 by default), whether and how often opening the app fetches the whole list; edited in Settings → Sync | [Manga list view](manga-list-view.md), [MangaList](../operations/manga-list.md) |
| `extensions.repos` | the repos extensions come from | [Extension repos](extension-repos.md) |
| `sources` | `autoPick` (on by default), `languages`, the user's order, and `slowSkip`, the seconds a Reading scan waits on a source before skipping it (60 by default, 0 never skips); edited in Settings → Sources | [Source](../concepts/source.md) |
| `localCatalog` | `gistId`, the gist the shared local catalog lives in: one id every device shares; absent while none is chosen, `null` once the user turned it off. While it is absent and GitHub is connected, the app looks through the user's gists for the catalog file and binds the gist when only one has it; with none or several, Settings → Sync asks. Choosing another gist, turning it off or disconnecting GitHub forgets the device's copy ([Local catalog](local-catalog.md)). Each sync reads that gist when GitHub is connected and the device is online, and only reads it for now | [GitHub account](github-account.md) |
| `device` | values that belong to this device only, never synced: the extension DNS, `id` (a random name for this device's sync files, made on first launch) `folder`, the folder it syncs through (on iOS its name and bookmark), and `syncInterval`, the minutes between syncs while the app is open (0: none) ([sync state](sync-state.md)), `listRefreshedAt`, when opening the app last fetched the whole list ([MangaList](../operations/manga-list.md)), `downloadsIn` (`sync`, `folder` or `device`: where chapter downloads go; `sync` follows `folder`) and `downloadsFolder` (the folder used when `downloadsIn` is `folder`, in the format of `folder`) ([downloads](downloads.md)), and `mangaList`, the manga list's filters (`unread`, `started`, `downloaded`, `completed`, each `any`, `include` or `exclude`) and sort (`by` one of `title`, `unread`, `chapters`, `updated`, `added`, `score`; `ascending`), absent until the user changes something and kept per device because what is unread or downloaded differs by device ([Manga list view](manga-list-view.md)), and `updateCheck` (look for an app update once a day; on unless turned off, Android, iOS and the desktop app) and `updateCheckedAt`, when the app last looked for one ([App updates](../concepts/app-updates.md)), and `newChapterNotifications`, a notification per manga a scan finds new chapters for (on unless turned off; Android and iOS; edited in Settings → Sources), and `homeReadingAdded` / `homeSeasonsAdded`, whether *Your reading* and *New seasons* already joined a saved [Home layout](home-layout.md) once, and `threadSort`, how a manga's Discussions are sorted (`latest`, `new` or `popular`; Latest until chosen) ([MangaThreads](../operations/manga-threads.md)) | [Sync stamps](sync-meta.md) |

The native apps keep each section as a value of its own, with the same shape; `device` has `id`, `folder` (its name and bookmark on Apple systems, its name and address on Android, its path on Windows), `syncInterval`, `downloadsIn` and `downloadsFolder` (in the format of `folder`). The manga list's filters and sort are a value of their own, `device.mangaList`, and so are `device.listRefreshedAt` and `device.newChapterNotifications` (on Mac too; not on Windows, which has none per manga). The DNS is the engine's alone ([Extension DNS](extension-dns.md)).

Per-item data (chosen sources, probes, exclusions, chapters, search history) and the
session keep their own tables: they grow with use, and the session is the account's.

A value saved by another build is read leniently: each section a stored value lacks, or
holds something unreadable, takes its default.

**Moving in**: before `settings` existed, each section had its own table (`theme`,
`home-layout`, `manga-list-view`, `extension-repos`). The first launch with a `version`
of `0` copies what those held, sets `version` to `1` and deletes them, so it runs once; a
fresh install just starts on the defaults.
