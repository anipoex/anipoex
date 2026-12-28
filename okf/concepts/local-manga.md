---
type: Domain Concept
title: Local manga
description: A manga from the shared local catalog gist, not on AniList, and how its list data reads.
resource: ../../apps/expo/src/features/local-catalog/utils/to-manga.ts
tags: [local-catalog, list]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-17T00:00:00Z }
---

A manga in the catalog file of the [local catalog](../stores/local-catalog.md) gist. Its
[key](manga-key.md) is `local:` and its catalog id, so it never meets an AniList manga
of the same number.

The catalog keeps AniList's media shape (titles, synonyms, cover, genres, publication
status, chapters), so a local manga reads like an AniList [manga](manga.md). Its list
data comes from the progress file under the same id:

- **Status**: one of AniList's six [list statuses](list-status.md); with none, the manga
  is in no list.
- **Progress** and **score**: the score is on a 100-point scale, whatever the viewer's
  [score format](score-format.md).
- **Custom lists**: AniList's `{ name: true }` (or a list of names), matched to the
  account's [custom lists](custom-list.md) by name, case aside.
- **Updated** and **added**: epoch milliseconds in the file.

In the Manga tab a local manga shows in its status's list and in each of the account's
custom lists it names, after AniList's manga, and adds to those lists' counts. A custom
list name the account lacks stays in the file, unseen. Sorting by score converts its
100-point score to the viewer's format. Its card carries the Local mark.

Its detail reads the catalog alone, never AniList, offline included: titles, cover,
banner, description, format, origin, dates, status and chapters, with a "Local" line
above its kind in the meta lines (where an AniList manga or a tracker entry names its
tracker, with its logo) and the catalog's site as its website. AniList's parts (community figures,
reviews, discussions, other seasons, history) don't show, and refreshing it reads the
gist. Its tracking row opens the same tracking sheet as an AniList manga: status,
progress, score (shown in the viewer's [score format](score-format.md)), dates and custom
lists save into the device's copy of the progress file, online or offline, and Remove
clears its status and lists. The sheet then says "Saved on this device" until a sync
sends it, and "Sent to your catalog" after. A manga with no status shows "Add to list",
and adding it back keeps the progress, score and dates it had. Sources,
chapters, downloads and reading positions work as for any manga, keyed by its own key;
finishing a chapter saves its progress to the device's copy with the same rules as an
AniList manga, and one taken off its lists asks first to add it back, keeping its score.
Undo, there and after the card's Add to Planning, takes back the fields that save changed,
all together, and keeps a sync's changes to any other field. If a sync changed one of those
fields meanwhile, nothing is undone and the app says so.

A local manga in Reading is scanned with AniList's Reading manga (Scan all and Activity's
scan), notifies its new chapters, and shows in Home's Continue reading and the reading
queue, each opening its own detail or reader.

A manga added by hand (the Add manga form: an English, romaji or
native title is needed) gets a new
catalog id and opens its detail. A date can be a year, a year and month, or a
full day that exists, and the end can't be before the start as far as both say;
links are web addresses and counts whole numbers. An edit checks only the fields
it changed. The form's Preferred title picks which of the
three is shown everywhere, English at first; a blank one falls back to English,
romaji, then native. AniList's title language plays no part. Add opens from a
search, its text as the English title,
and from the Manga tab, for the list shown; with no catalog chosen it opens
Settings › Sync. Before it adds, Save looks for the same manga, stopping at
the first match: one of yours with the same title or synonym (open it or add
anyway), then AniList's and MangaUpdates' top search hit (use that site, add by
hand with its id kept in `trackers`, or call it another manga). Offline, or when
a site doesn't answer, it adds without asking. Added from a list, it is saved
into that list at once; otherwise the tracking sheet opens, and the manga is
written to the catalog with its first save there. Closed without one, nothing
is written.

The detail of a manga in the catalog offers Edit details and Delete. An edit
rewrites the catalog entry with a new `updatedAt`, keeping fields the form
doesn't show; progress and trackers stay. Delete asks first, then leaves a
tombstone in the entry's place and drops its progress entry, on every device
that syncs. Its Undo writes both back, newer than the tombstone, unless a sync
brought the entry back meanwhile. Its queued downloads are cancelled; chapters
already downloaded stay on the device.

A manga of the catalog can also Move to MangaUpdates (not in the browser build,
which can't reach it), and one of the catalog or of MangaUpdates can Move to
AniList (signed in, once the viewer's score format is known). The target is the
site's id the user confirmed for it, else the site's top title search hit when
its title is the manga's; with neither it says it wasn't found. A confirmation
names both and says the old entry goes on every device; when the user already
tracks that series, it asks which list data to keep, the one with more progress
first. There is no Undo.

Keeping its own data on AniList saves the whole entry there first (status,
progress, the score in the viewer's format, dates, custom lists, creating the
lists AniList lacks); only once AniList answers does the old key go, so a failed
or offline save changes nothing on the device. Keeping AniList's writes nothing.
The manga then lives under its new key, with its data
([moved manga](../stores/moved-manga.md)), and its old links open the new key.

Progress keys that aren't a catalog id belong to other apps and are ignored. In select
mode, a status, a custom list or Remove changes local manga too, with the tracking
sheet's rules; their downloads and scans are still left out. A local card's menu offers
Add to Planning (with Undo) and Select only.
