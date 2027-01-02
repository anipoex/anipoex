---
type: Persisted Store
title: Downloads
description: The chapters waiting to be downloaded, and the CBZ files that make a chapter readable offline.
resource: ../../apps/expo/src/features/downloads/
tags: [downloads, offline, persistence]
generated: { by: claude-code, at: 2026-11-16T00:00:00Z }
---

Key `download-queue`: a record by `mangaKey/sourceId/hash` of a chapter waiting to be
downloaded, where `mangaKey` is the [manga key](../concepts/manga-key.md): the manga (its
id, title, cover, and its key when it isn't AniList's; an entry without one is an AniList
manga, as every entry was before local manga), the source (id, name), the chapter (url, name,
number, scanlator, memo), its place in the queue, its `state`, the last error and, while
paused, the fraction it reached. Default empty. Stays on the device; it is not synced.

- **States**: `queued`, `running` (one chapter at a time per source, sources in
  parallel), `paused` and `failed`, which waits for Retry, one by one or all at once. A
  finished chapter leaves the queue.
- **One chapter paused**: a running chapter can be paused on its own; it keeps its
  progress and the pages it fetched, the next chapter of that source starts, and a resume
  queues it again to go on from its last page. A paused chapter doesn't count as left to
  download.
- **Survives restarts**: at launch a chapter left `running` goes back to `queued`, its
  half-made files dropped, and the queue goes on. A paused chapter stays paused, but its
  fetched pages are dropped, so a resume starts it over.
- **Offline**: with no connection (see [Offline](../concepts/offline.md)) the queue
  waits and starts again by itself when it returns; unlike the user's pause, nothing
  is stored.
- **Paused by the user**: key `downloads-paused` (`{ byUser }`, default not paused, not
  synced) keeps the user's pause across restarts until Resume. When iOS's background time
  runs out the queue pauses too, but only until the app is back: if iOS ends the app
  meanwhile, the next launch downloads again.
- **Not downloaded twice**: a chapter already queued or downloaded is not added again.
- **Not in a browser**: downloads need the extension runtime, so the web app hides them.

# In memory only

What is downloaded (by manga and source, each chapter `local` or `cloud` when its file is
a placeholder the sync app has not fetched yet) and each running chapter's progress are
read from the files and rebuilt at launch; they are not persisted. A pull to refresh reads
them again, for the whole library from the manga list or one manga from its detail, so
files changed by hand show up.

# Where the files live

The root comes from [settings](settings.md) `device.downloadsIn`:

| Value | Root |
|---|---|
| `sync` (default) | `downloads/` beside `sync/` in the [sync folder](sync-state.md); the app's own storage when this device has none |
| `folder` | `downloads/` in `device.downloadsFolder` |
| `device` | the app's own storage |

```
downloads/<Title> [mangaKey]/<Source> [sourceId]/<Chapter> [hash].cbz
```

`mangaKey` is the manga key in a form every file system accepts: an AniList manga's is
its id, as it always was, and any other's has `_` in place of the `:` (`local_…`), since
some file systems refuse a colon. It can never match an AniList id.

`hash` is the FNV-1a of the chapter's URL as 8 hex digits, so a renamed chapter is still
the same file. Each name is stripped of characters a file system or cloud refuses and
cut to 120 characters.

- **One CBZ per chapter**: the pages as the source's client fetched them, stored without
  recompressing, in reading order, plus a `ComicInfo.xml`.
- **Found by id, not by name**: the app finds each manga, source and chapter by the id in
  the last brackets of its name, so the user may rename what comes before. A new chapter
  goes into the existing folders with its ids, not a second folder named after the
  current title. A name that loses its id is no longer the app's: its chapters stop
  counting and read from the source, and they come back once the id does.
- **Deleted only by hand**: from a chapter's menu. The app never deletes a file on its
  own in a folder the user picked.
- **Changing the root moves the downloads**: each file is copied into the new root and
  removed from the old one only once the new has it. A path the new root already holds is
  skipped and kept, since two strings can name one folder and removing it would delete
  the only copy. Only files in the app's own layout move (a folder and a file each named
  with their id): on a disk that ignores case, a root's own `Downloads` folder is
  `downloads/`, and the user's files there stay. One move runs at a time.
- **Reading**: the reader opens a chapter from the current root, then the device's own
  storage, and unpacks it to a cache of the last 3 chapters read.

# In the native apps

They keep the same files, found by the same ids, so a chapter one app downloaded is
downloaded for the other when both use the same folder. `downloadsIn` and `downloadsFolder`
keep their names and values. The queue, under its same key, is each app's own.

What differs:

- **Off screen** the queue goes on with the same limits as a scan ([Source probes](source-probes.md)).
  When the system takes its time back, the chapter under way returns to the queue, which goes on
  by itself once the app is on screen. It isn't the user's pause, and isn't stored.
- **The connection**: a page that fails with no connection sends its chapter back to the
  queue, which tries again every 15 seconds. With one, the first page
  that fails is asked again with fresh addresses; the next failure ends the chapter, with the
  source's reason.
- **Changing the place asks first**: the chapters already downloaded move only if the user
  says so, and it asks again if the place changes while they move. Those left behind stay on disk, and count again once their folder is chosen.
  The device's own are always looked at.
- **Read again** when the app comes to the front after 5 minutes.
- **More than 50 chapters** at once, with *All*, are asked about.
- The whole queue, chapter by chapter, is in Activity; Settings shows it in one line, with pause,
  resume, retry and cancel.
