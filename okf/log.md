# Bundle Update Log

## 2027-01-02

* **The native apps send saves to MangaUpdates**: its account in Settings, linking a manga to a series from the tracking sheet, which side's values to keep when they differ, the logos on the tracking card, and what waits or fails in Activity, with the same rules as the earlier apps. Links sync with them. Series AniList doesn't have come later, with the local catalog. Updated [Tracker](concepts/tracker.md), [MangaUpdates account](stores/mangaupdates-account.md), [MangaUpdates sends](stores/mangaupdates-sends.md), [Tracker links](stores/tracker-links.md), [Pending entries](stores/pending-progress.md) and [MangaUpdates series search](operations/mangaupdates-search.md).
* **The native apps tell of new chapters and go on off screen**: a notification per manga and per new season a scan finds, from what each device had seen; scans and downloads that go on with the app off screen, for as long as each system lets them, with their progress outside it; and the notice of a lost connection. Updated [Seen reach](stores/seen-reach.md), [Next seasons](stores/next-seasons.md), [Source probes](stores/source-probes.md), [Downloads](stores/downloads.md), [Settings](stores/settings.md) and [Offline](concepts/offline.md).

## 2026-12-31

* **The native apps have Stats and the rest of the settings**: the week or the month against the one before, the top genres and the last updates, from Home's streak or Settings; the theme and its palettes, which sync with the earlier apps; how often opening the app fetches the list; and the extensions' DNS, which only their engine keeps. Updated [Reading stats](stores/reading-stats.md), [Reading streak](metrics/reading-streak.md), [ReadingActivity](operations/reading-activity.md), [ReadingGenres](operations/reading-genres.md), [Theme](stores/theme.md), [Extension DNS](stores/extension-dns.md), [Settings](stores/settings.md) and [MangaList](operations/manga-list.md).
* **The native apps have Activity, and Settings by pages**: the scans, downloads, changes and syncs that run or wait in one list, with the same queue, retries and filters as before, and an index that says what each page is set to. Its notices of a lost connection, the Stats screen and the rest of the settings come later. Updated [Source probes](stores/source-probes.md) and [Pending entries](stores/pending-progress.md).
* **The native apps download chapters**: the same CBZ files, folders and ids as the earlier apps, from a chapter, a manga or a selection, with the *Downloaded* filter and the count on the cards. Changing the place asks before it moves what is there. The list of the whole queue and downloading in the background come later. Updated [Downloads](stores/downloads.md) and [Settings](stores/settings.md).
* **The native apps have Home**: the same sections, presets and refresh times, with *Continue reading*, *Read next*, the streak, *New seasons* and the sequel's card in the detail. Its layout and the hidden sequels sync with the earlier apps. The Stats screen and the new-season notice come later. Updated [HomeSections](operations/home-sections.md), [Prequels](operations/prequels.md), [ReadingActivity](operations/reading-activity.md), [MangaDetail](operations/manga-detail.md), [MangaSearch](operations/manga-search.md), [Home layout](stores/home-layout.md), [Home fetched](stores/home-fetched.md), [Next seasons](stores/next-seasons.md), [Reading stats](stores/reading-stats.md), [Apollo cache](stores/apollo-cache.md), [Read next](metrics/read-next.md), [Reading streak](metrics/reading-streak.md) and [Continue reading](concepts/continue-reading.md).
* **The native apps search AniList's catalog**: from Home, with the same filters, sorts, recent searches and community figures on the cards as before. Updated [MangaSearch](operations/manga-search.md), [Search history](stores/search-history.md), [Community stats](concepts/community-stats.md) and [SaveMangaTracking](operations/save-manga-tracking.md).

## 2026-12-30

* **The native apps have a reader**: it keeps the page of each manga, saves the progress at the end of a chapter with Undo, and goes on to the next one, with the same rules as before. What was read offline only ever raises the progress on AniList. Home's *Continue reading* and downloads come later. Updated [Reading positions](stores/reading-positions.md), [Reader pages](stores/reader-pages.md), [Chapter](concepts/chapter.md), [Continue reading](concepts/continue-reading.md), [Pending entries](stores/pending-progress.md) and [Season offsets](stores/season-offsets.md).
* **The native apps sync through a folder too**: the same files in the same `sync/` subfolder as the earlier apps, alone or beside the gist. Updated [Sync state](stores/sync-state.md) and [Settings](stores/settings.md).
* **The native apps sync through the GitHub gist**: with the same files as the earlier apps, so both share one gist, the same devices and the same choices, and with the extensions of the other devices installed here. The folder comes later. Updated [Sync stamps](stores/sync-meta.md), [Sync state](stores/sync-state.md), [GitHub account](stores/github-account.md) and [Settings](stores/settings.md).
* **The native apps read a sequel numbered on from its prequel**: the same automatic offset, its reasons and *Chapter offset…*, with the other seasons folded in the chapter list. The sequel isn't suggested yet. Updated [Season offsets](stores/season-offsets.md), [MangaDetail](operations/manga-detail.md), [Prequels](operations/prequels.md), [Source](concepts/source.md) and [Unread chapters](metrics/unread-chapters.md).
* **The native apps search a manga by hand in its sources**: from the source sheet, a source's menu or the *No match* notice, with the same presets, marks, matches taken by title and *Unmatch* as before. Updated [Source](concepts/source.md), [Source exclusion](concepts/source-exclusion.md), [Chosen source](stores/source-matches.md) and [Manual matches](stores/manual-matches.md).
* **The native apps scan the Reading list**: all of it, everything again, or a selection, with the same order, skips, summary and undo as before, and the time to wait on a slow source in Settings. Activity and scanning in the background come later. Updated [Source probes](stores/source-probes.md) and [Settings](stores/settings.md).
* **The native apps scan a manga's sources**: from its source sheet, three at once, with the same probes, exclusions, automatic pick and ranking as before; the library shows and filters by new chapters, and Settings orders the languages. Season offsets and the search by hand come later. Updated [Source](concepts/source.md), [Source exclusion](concepts/source-exclusion.md), [Unread chapters](metrics/unread-chapters.md), [Chosen source](stores/source-matches.md), [Source probes](stores/source-probes.md), [Source chapters](stores/source-chapters.md), [Source exclusions](stores/source-exclusions.md), [Source pins](stores/source-pins.md), [Challenged sources](stores/source-challenged.md) and [Settings](stores/settings.md).

## 2026-12-29

* **The native apps read a manga from a source**: the detail has a button to choose it and lists its chapters, with the same matching, order and numbering as before. Scans, exclusions and the search by hand come later. Updated [Source](concepts/source.md), [Chosen source](stores/source-matches.md), [Source chapters](stores/source-chapters.md) and [Source probes](stores/source-probes.md).
* **The native detail has its banner**: the page asks for it to draw behind the cover. Updated [MangaDetail](operations/manga-detail.md).
* **The native apps manage extensions**: they read the same repositories, ask to trust each one, and install, update and uninstall what they list. What is installed is remembered, so the update count at launch doesn't start the engine. Updated [Extension](concepts/extension.md), [Extension repos](stores/extension-repos.md) and [Extensions](stores/extensions.md).
* **The native apps change many manga at once and manage the custom lists**: the tracking rules apply when a status is picked, and a rename or delete with no answer is settled by the names AniList gives next. Updated [Custom list](concepts/custom-list.md), [Tracking rules](concepts/tracking-rules.md), [SaveMangaTracking](operations/save-manga-tracking.md), [UpdateMangaCustomLists](operations/update-manga-custom-lists.md) and [Pending entries](stores/pending-progress.md).

## 2026-12-28

* **The native apps show the community**: the figures behind the cover, the reviews, and the discussions to read, answer and start. They keep threads and comments in memory only, and read a thread again as it opens. Updated [Community stats](concepts/community-stats.md), [MangaDetail](operations/manga-detail.md), [MangaReviews](operations/manga-reviews.md), [MangaThreads](operations/manga-threads.md), [ForumReplies](operations/thread-comments.md) and [Thread](operations/thread.md).
* **The native apps make custom lists**: from the tracking sheet, and only online. Updated [UpdateMangaCustomLists](operations/update-manga-custom-lists.md).
* **The native library**: the native apps read every list in one query, kept on the device and shown before AniList answers. Updated [MangaList](operations/manga-list.md).
* **The native detail and tracking**: the native apps have a smaller detail query, save one field at a time and keep unsent changes per account. Updated [MangaDetail](operations/manga-detail.md), [SaveMangaTracking](operations/save-manga-tracking.md) and [Pending entries](stores/pending-progress.md).

## 2026-12-27

* **Native sign-in**: the native apps keep the AniList token where the Expo app does, and end the session when AniList refuses it. Updated [Session](stores/session.md).

## 2026-12-25

* **Add manga refuses impossible dates**: a day its month lacks, a month without a year, or an end before the start. Updated [Local manga](concepts/local-manga.md).

## 2026-12-24

* **Every platform reads only exact sync file names**: Android and iOS now ignore a cloud client's conflict copies in the sync folder, as desktop did. Updated [Sync state](stores/sync-state.md).
* **Renamed copies leave the sync folder**: an Android device ignores and deletes its own `… (1).json` files, and its files in a `sync (1)` folder, left there by earlier builds. Updated [Sync state](stores/sync-state.md).
* **A saved page can be cleared by hand**: a chapter row that shows one offers Clear page progress in its menu. Updated [Reading positions](stores/reading-positions.md).
* **A local manga shows its Preferred title**: the form picks English, romaji or native, stored as `userPreferred`, and AniList's title language no longer decides. Updated [Local catalog](stores/local-catalog.md) and [Local manga](concepts/local-manga.md).
* **The viewer no longer keeps their title language**: nothing reads it, and the launch backfill asks only for a missing score format. Updated [Viewer](concepts/viewer.md) and its [query](operations/viewer.md).
* **A local manga's title follows AniList's title language**: the form asks for English, romaji and native titles, at least one, and copies none into another; the shown one is picked as it's read. A MangaUpdates title no longer counts as English. Updated [Local catalog](stores/local-catalog.md), [Local manga](concepts/local-manga.md) and [Source matches](stores/source-matches.md).
* **The viewer keeps their title language**: read with the score format, and filled in once for a viewer saved before. Updated [Viewer](concepts/viewer.md) and its [query](operations/viewer.md).
* **A killed app opens on the last change**: what still waits is shown over the saved lists at launch, before it is sent. Updated [Pending entries](stores/pending-progress.md).
* **Every AniList save is kept first**: a change is written on the device before it is sent, so closing the app mid-save doesn't lose it; lists show it at once, and a refusal puts the old value back. Updated [Pending entries](stores/pending-progress.md), [Offline](concepts/offline.md), [SaveMangaTracking](operations/save-manga-tracking.md) and [DeleteMangaTracking](operations/delete-manga-tracking.md).
* **A save on its way isn't waiting**: badges and marks count a change only once it has to wait, and a MangaUpdates save that waited for AniList goes out by itself. Updated [Pending entries](stores/pending-progress.md) and [MangaUpdates sends](stores/mangaupdates-sends.md).
* **One send per manga**: a change made while another is being sent goes out right after it, over AniList's answer, and adding a manga back while its removal is out creates a new entry. Updated [Pending entries](stores/pending-progress.md).
* **Sending has its own state**: the tracking sheet's row tells a save on its way from one still waiting. Updated [MangaUpdates sends](stores/mangaupdates-sends.md).
* **Trackers at a glance**: the detail's tracking card shows the logo of each site a manga is tracked on, marked when a save isn't there. Updated [MangaUpdates sends](stores/mangaupdates-sends.md).
* **Differs is amber**: the tracking sheet keeps red for a failed save or an ended session. Updated [MangaUpdates sends](stores/mangaupdates-sends.md).
* **Tracking a series again calls off its removal**: one still waiting for MangaUpdates is dropped when this device tracks the series again, and a move no longer loses one. Updated [MangaUpdates sends](stores/mangaupdates-sends.md).
* **Unlink can also remove**: its question offers to take the series off the MangaUpdates list, sent later like any removal, its rating kept. Updated [Tracker links](stores/tracker-links.md) and [MangaUpdates sends](stores/mangaupdates-sends.md).
* **Unlink asks first**: the tracking sheet confirms before it unlinks a series. Updated [Tracker links](stores/tracker-links.md).
* **The linked series is marked**: Change series marks the result the manga is linked to now. Updated [Tracker links](stores/tracker-links.md).

## 2026-12-23

* **MangaUpdates, checked on the real site**: adding, changing, rating and removing a series work as written; a chapter change was seen to reset its date added. Updated [MangaUpdates list](operations/mangaupdates-list.md).
* **Trackers by id**: no change in meaning; the account, sends and series tables of MangaUpdates keep their names, now made as `<tracker>-…` by shared code. Updated the `resource` of [MangaUpdates account](stores/mangaupdates-account.md), [MangaUpdates sends](stores/mangaupdates-sends.md), [MangaUpdates series](stores/mangaupdates-series.md) and its two operations.
* **MangaUpdates on screen**: Settings › Account signs in, the tracking sheet shows whether a manga's saves reach MangaUpdates, Activity lists what waits, and removals say what they do there. Updated [MangaUpdates sends](stores/mangaupdates-sends.md), [MangaUpdates account](stores/mangaupdates-account.md) and [Offline](concepts/offline.md).
* **Picking the series to link**: when both sides have data, the user keeps one: MangaUpdates' is saved to AniList or the catalog, or this one's is sent. Updated [Tracker links](stores/tracker-links.md).
* **Saves go to MangaUpdates**: a save of a linked manga is queued once AniList or the catalog has it, and sent from a signed-in device. New [MangaUpdates sends](stores/mangaupdates-sends.md); updated [MangaUpdates account](stores/mangaupdates-account.md).
* **MangaUpdates list requests**: reading, saving, removing and rating a series on the user's MangaUpdates lists, and how statuses and scores map. New [MangaUpdates list](operations/mangaupdates-list.md).
* **Tracker links**: an AniList manga can be linked to its series on MangaUpdates, in a new synced table; catalog manga keep theirs in `trackers`, and a move to AniList takes the link along. New [Tracker links](stores/tracker-links.md); updated [Sync stamps](stores/sync-meta.md).
* **MangaUpdates account**: a device can hold a MangaUpdates session token beside AniList's, its password never kept; AniList's sign-out clears it. New [MangaUpdates account](stores/mangaupdates-account.md); updated [Tracker](concepts/tracker.md).
* **Moves in older builds**: a build from before moves hides moved rows, shows the new entry and shows a moved tracker key in no list (checked against its code). Updated [Local catalog](stores/local-catalog.md).
* **Move to AniList**: a catalog or MangaUpdates manga moves to its AniList entry, saving its list data there first (missing custom lists created) unless AniList's is kept. Updated [Local manga](concepts/local-manga.md).
* **Move to MangaUpdates**: a catalog manga's detail moves it to its MangaUpdates entry, confirmed first, asking which list data to keep when that series is already tracked; old links open the new key. Updated [Local manga](concepts/local-manga.md).
* **Moves**: a manga can move to another key; the old key ends as a tombstone with `movedTo` (a progress-file tombstone for a tracker key), which beats a live copy whatever the times unless that copy was saved over it (`revives`). Each device then carries its own data for the manga once. Updated [Local catalog](stores/local-catalog.md), added [Moved manga](stores/moved-manga.md).

## 2026-12-18

* **Edit and delete a local manga**: the detail of a catalog manga offers Edit details (a new `updatedAt`, progress kept) and Delete (a tombstone, progress dropped, with Undo). Updated [Local manga](concepts/local-manga.md).
* **Add checks for duplicates**: Save on Add manga first looks for the same manga in your lists, then on AniList and MangaUpdates (reads only); a kept match lands in the entry's `trackers`. Updated [Local manga](concepts/local-manga.md).
* **Add entry points**: Add manga opens from a search (after its results or when nothing matches) and from the Manga tab, for the list shown; with no catalog it opens Settings › Sync. Updated [Local manga](concepts/local-manga.md).
* **Add a manga by hand**: the Add manga form makes a local manga, written to the catalog with its first list save (at once when added from a list). Updated [Local manga](concepts/local-manga.md).
* **Format version guard**: a catalog or progress file at a higher `version` than anipoex knows is read but never written; the Sync screen says to update. Updated [Local catalog](stores/local-catalog.md).
* **Catalog writes**: a sync now writes the catalog entries this device changed into the gist's catalog file, leaving every other entry as it is, in the same write as the progress file, and merges any version another app wrote in between. Updated [Local catalog](stores/local-catalog.md).
* **Catalog tombstones**: a removed catalog entry stays as a `{ id, updatedAt, deletedAt }` tombstone that merges like a synced record, ties included, and is dropped after 90 days; new entries get a random id below 2^40. Updated [Local catalog](stores/local-catalog.md).

## 2026-12-17

* **Tracker logos**: an AniList manga names AniList on its own meta line too, with its logo, and a search result from MangaUpdates shows MangaUpdates' logo in its corner badge. Updated [Local manga](concepts/local-manga.md).
* **Source line on the detail**: a local or MangaUpdates manga names its source on its own meta line, above its kind, with the tracker's logo or the Local icon. Updated [Local manga](concepts/local-manga.md).
* **Tracker entries elsewhere**: older anipoex builds and the media app's extension keep `mangaupdates:` entries untouched without showing them. Updated [Local catalog](stores/local-catalog.md) and [Tracker](concepts/tracker.md).
* **Duplicates**: a MangaUpdates hit that is already yours (its own entry, or a local manga linked to it) shows and opens that entry; adding a series checks AniList's title search once, offers Use AniList first, and keeps a confirmed match as `trackers.anilist`. Updated [MangaUpdates series search](operations/mangaupdates-search.md) and [Local catalog](stores/local-catalog.md).
* **MangaUpdates detail**: a MangaUpdates result opens its own detail, credited to MangaUpdates with a link to its page, read on open when the device has no copy or one over a week old; "Add to list" saves it as a tracked entry. Updated [MangaUpdates series](stores/mangaupdates-series.md), [MangaUpdates series request](operations/mangaupdates-series.md) and [Local catalog](stores/local-catalog.md).
* **Search MangaUpdates**: the search screen switches between AniList and MangaUpdates, keeping the text; AniList's empty result offers MangaUpdates. Updated [MangaUpdates series search](operations/mangaupdates-search.md).
* **MangaUpdates series**: manga tracked from MangaUpdates show in the lists, from a device-only cache filled in the background. New [MangaUpdates series](stores/mangaupdates-series.md).
* **MangaUpdates requests**: series search and series details, read only, named, spaced and backing off as MangaUpdates asks; each tracking site has one definition of its addresses and limits. New [MangaUpdates series search](operations/mangaupdates-search.md) and [MangaUpdates series](operations/mangaupdates-series.md); updated [Tracker](concepts/tracker.md).
* **Tracker entries in the progress file**: a manga tracked from MangaUpdates is kept under `mangaupdates:<id>` with its tracker id, saved, removed and merged per entry like a local manga. Updated [Local catalog](stores/local-catalog.md).
* **Undo keeps a sync**: undoing a local manga's save takes back the fields it changed, together, keeping a sync's changes to other fields; if a sync changed one of them, nothing is undone. Updated [Local manga](concepts/local-manga.md).
* **Select mode edits local manga**: a batch status, custom list or Remove reaches local manga, saved on the device; a local card's menu offers Add to Planning and Select. Updated [Local manga](concepts/local-manga.md).
* **Reading local manga saves progress**: finishing a chapter of a local manga saves its progress to the device's copy with AniList's rules. Updated [Local manga](concepts/local-manga.md).
* **Editing local manga**: a local manga's tracking row opens the tracking sheet, which saves into the device's copy (never queues to AniList), says whether the save was sent, and keeps progress, score and dates through Remove. Updated [Local manga](concepts/local-manga.md).
* **No lost writes to the catalog gist**: after each write of the progress file, a version another app wrote in between is found in the gist's history, merged in and written again (up to three rounds). Updated [Local catalog](stores/local-catalog.md).
* **Sending local manga changes**: the device's edits to local manga are sent on every sync, a few seconds after an edit and as the app leaves, writing only the progress file; a read alone never writes; Settings shows unsent changes. Updated [Local catalog](stores/local-catalog.md).
* **Saving local manga**: a tracking save or removal of a local manga changes the device's copy of the progress file (score out of 100, dates as AniList's, lists as names; removal keeps progress, score and dates). Updated [Local catalog](stores/local-catalog.md).
* **Local manga outside the Manga tab**: a local manga in Reading is scanned, notified, and shown in Continue reading and the reading queue beside AniList's. Updated [Local manga](concepts/local-manga.md).
* **Reading local manga**: a local manga's sources, downloads and reading positions are keyed by its own key; finishing a chapter saves no progress yet. Updated [Local manga](concepts/local-manga.md) and [Downloads](stores/downloads.md), whose queue entries carry a local manga's key.
* **Local manga detail**: a local manga opens a detail read from the catalog, without AniList's parts, with a read-only tracking row. Updated [Local manga](concepts/local-manga.md).
* **Local manga in the Manga tab**: local manga join their status and custom lists, their counts, and score sorting in the viewer's format. Updated [Local manga](concepts/local-manga.md).
* **Local catalog name**: the [Local catalog](stores/local-catalog.md) store keeps the gist's description as `name`, shown in Settings as the catalog's name.
* **Local manga**: what a manga from the local catalog gist is and how its status, progress, score and custom lists read from the progress file. New [Local manga](concepts/local-manga.md).
* **Local catalog gist in settings**: `settings` gains `localCatalog.gistId`, the gist of the shared local catalog, synced like any setting; each sync reads that gist (never writes it yet). Updated [Settings](stores/settings.md); new [Local catalog](stores/local-catalog.md) store page.
* **Sync format 2**: sync files are written in format 2, since their keys may name a local manga; a build reads formats 1 and 2 and skips newer ones, and the Devices list marks a device still writing format 1 as on an older version. Updated [GitHub account](stores/github-account.md).

## 2026-12-16

* **Per-manga stores keyed by manga key**: positions, picks, hand matches, probes, exclusions, pins, offsets, seen reach and stored chapter lists are keyed by a [manga key](concepts/manga-key.md), the AniList id for AniList manga, so nothing stored moves. A sync drops a read position only for an AniList manga. Updated those [stores](stores/index.md), [source](concepts/source.md) and [sync stamps](stores/sync-meta.md).
* **Downloads keyed by manga key**: a manga's download folder and what is downloaded are named by its [manga key](concepts/manga-key.md), in path-safe form in a folder name (`local_…`); an AniList manga's stay its id, so existing downloads and the queue are found as before. Updated [Downloads](stores/downloads.md).

## 2026-12-15

* **Discussions is a tab, the figures a popover**: the detail's switch reads Chapters | Discussions | Reviews (`?tab=discussions`; an old `?tab=community` opens Chapters), and Discussions opens straight on the threads. The community figures and readers bar moved out of it into a popover the detail's cover opens. Updated [community stats](concepts/community-stats.md), [MangaThreads](operations/manga-threads.md) and [MangaDetail](operations/manga-detail.md).

* **What a manga is and where it's from**: [MangaDetail](operations/manga-detail.md) now asks for the format and country of origin, which the detail shows beside the cover as two lines ("Manhwa" and "South Korea", "Light novel" and "Japan") in place of the weighted score, already on the cover and in Community.

## 2026-12-14

* **Starting a thread**: signed in, Discussions offers New thread, a sheet with a title and a post; once AniList has it, it opens and sits first after any pinned threads in Latest and New. Manga threads go in AniList's Manga forum (category 2), as a sample of existing ones shows. Added [SaveThread](operations/save-thread.md).

* **Deleting your own thread**: signed in, the opening post's menu in a thread you wrote offers Delete thread, behind a confirm; once AniList deletes it the sheet closes and its row leaves Discussions. Added [DeleteThread](operations/delete-thread.md).

* **What a delete does to replies is unconfirmed**: the delete dialog no longer says a comment's replies stay. [DeleteThreadComment](operations/delete-thread-comment.md) says AniList's handling is unconfirmed and the next read shows it.

* **Writing in a thread**: signed in, a thread's sheet replies to the thread or a comment, edits and deletes the viewer's own comments, likes the post and comments, and subscribes. Nothing is sent offline, a failed reply keeps its draft, likes wait for taps to pause, and a 429 pauses paging and the minute's poll but never a send. Added [SaveThreadComment](operations/save-thread-comment.md), [DeleteThreadComment](operations/delete-thread-comment.md), [ToggleLike](operations/toggle-like.md) and [ToggleThreadSubscription](operations/toggle-thread-subscription.md); [ForumReplies](operations/thread-comments.md) notes the pause.

* **Discussion paging is paced**: after 5 pages in a minute, the Discussions list and a thread's comments load the next page only on a Load more tap, so a fling can't spend the shared 30 a minute. Updated [MangaThreads](operations/manga-threads.md) and [ForumReplies](operations/thread-comments.md).
* **Discussions read in the app**: the detail's Community tab lists the manga's threads and opens one as a sheet, so [MangaThreads](operations/manga-threads.md), [Thread](operations/thread.md) and [ForumReplies](operations/thread-comments.md) (was ThreadComments) are now sent; each page says when. Replies do come signed out: AniList dropped them only because of the old operation name and its fragment, so the query is renamed and written out. An open thread asks its last page again every minute while it's in use. [Settings](stores/settings.md) keeps the Discussions sort per device (`device.threadSort`).
* **Forum threads and comments**: three queries for the detail's coming Discussions: a manga's threads, one thread, and a thread's comments. A thread's comments come oldest first whatever the sort asked, since AniList ignores newest-first there, and their replies come only on a signed-in request (signed out, AniList sends none). Each manga's and thread's pages are kept apart. Nothing sends them yet. Added [MangaThreads](operations/manga-threads.md), [Thread](operations/thread.md) and [ThreadComments](operations/thread-comments.md).

* **Reviews bring the author's avatar**: each review in the detail and its Reviews tab now asks for its author's avatar, shown beside the author's name; no request is added. Updated [MangaReviews](operations/manga-reviews.md) and [MangaDetail](operations/manga-detail.md).

## 2026-12-13

* **An unnumbered chapter's top keeps the page read; a sync keeps the newest record**: leaving an unnumbered chapter at its top never replaces a page read. In a sync the newest record still wins, so a device that hasn't pulled a page read elsewhere can replace it everywhere by leaving a chapter at its top. Updated [reading positions](stores/reading-positions.md).

* **A look at an earlier chapter keeps the saved page**: leaving a chapter at its top moves the saved place only when there's none, it's itself a top, or the chapter comes after it, so opening an earlier chapter without scrolling no longer drops the page read in a later one. Updated [reading positions](stores/reading-positions.md).

* **A chapter's top keeps the chapter, not a page**: opening a chapter and leaving at its top still records that chapter when nothing else is saved, or when the record is for another chapter, so Continue opens it (a manga off the list moves on after a finished chapter). It never replaces a page saved in that chapter, and the row shows no "Page 1 of N", even for an older record. Updated [reading positions](stores/reading-positions.md).

* **The reader keeps no place at a chapter's top**: page 1 with no offset is never saved, so opening a chapter and going back without scrolling leaves no "Page 1 of N", and a resumed chapter keeps its page when left. Updated [reading positions](stores/reading-positions.md).

## 2026-12-11

* **Continue reading counts as the manga list does**: its unread count is the chosen source's, the same as the list's badge and Unread filter (the probe, synced, before the stored list), so the two no longer disagree. A manga whose stored list lacks what is unread (none fetched on this device, or older than the probe) shows too, without the play mark, and opens its detail. A `.5` past the progress alone no longer brings a manga in. Updated [continue reading](concepts/continue-reading.md) and [unread chapters](metrics/unread-chapters.md).

## 2026-12-08

* **Hidden sequels come back from the detail**: under a finished manga's "Next season" chapters, a quiet row names the sequels hidden from its card ("Hidden: <title>", or "Hidden: N sequels" with their titles), and *Show* clears their hidden marks on every device, so the card shows them again. No request. Updated [next seasons](stores/next-seasons.md).

## 2026-12-07

* **Next seasons**: a finished manga whose sources run past its total suggests the sequel they carry: a card on its detail under Tracking (Add to Planning, hide with ✕; a listed sequel shows its status and progress; up to three entries when sources pass a sequel's total too), a notice from a scan ("New season of …", which the manga's own notice no longer counts), and Home's *New seasons* row, on in Balanced and Personal. All read the cache: the detail's relations now bring each one's status and smallest cover (196 of 500), and a scan asks a missing detail at most once per device and one per scan, only on screen. Probes keep the last chapter past the end, and a chapter list opened since launch counts too for the card and Home, so they match the list's Next season rows (notices still count from scans only). Hidden and announced sequels are one synced store, so a hide or a notice holds on every device; an offline Add to Planning waiting to be sent counts as added. Added [next seasons](stores/next-seasons.md); updated [MangaDetail](operations/manga-detail.md), [Prequels](operations/prequels.md), [HomeSections](operations/home-sections.md), [Home layout](stores/home-layout.md), [season offsets](stores/season-offsets.md), [source probe](concepts/source-probe.md), [settings](stores/settings.md) and [sync](stores/sync-meta.md).

* **Stats, reviewed**: the chart's series are "Last 7 days" and "7 days before" (28 for Month), since Week is rolling days, not Home's week from Monday; a read needs a chapter number in its progress, so one without it counts only as a completion; an answer without statistics keeps genres for 12 hours like any other; Recently updated no longer has "View all". Updated [reading streak](metrics/reading-streak.md), [ReadingActivity](operations/reading-activity.md) and [reading stats](stores/reading-stats.md).

* **Reviews pages are each manga's own**: [MangaReviews](operations/manga-reviews.md) pages the manga's reviews rather than a shared page, so one manga's last page no longer ends another's list, and refreshing the detail after Reviews has loaded asks for page 1 again (one request), which replaces the pages held; a reader at the end of the list gets the next page, if there is one, right after. A review without a score leaves it out. Updated [community stats](concepts/community-stats.md).

* **Reviews is a tab of the detail**: Chapters | Community | Reviews, `?tab=reviews` opens on it. The detail's 3 most helpful reviews show first at no cost, and the rest load 10 at a time as the end of the list comes into view; Community keeps its figures, the readers' bar and Discussions. Added [MangaReviews](operations/manga-reviews.md); updated [community stats](concepts/community-stats.md) and [MangaDetail](operations/manga-detail.md).

* **Stats by period**: the Stats screen shows Week (last 7 days) or Month (last 28), each against the days just before it: chapters, days read, finished and the streak with its best run in 56 days, a chapters chart of now against before, each top genre's share of all chapters read, and the five most recently updated entries from the cached list. The 8-week calendar and chapters per week are gone; Stats keeps 56 days of reads. Updated [reading streak](metrics/reading-streak.md), [reading stats](stores/reading-stats.md), [ReadingActivity](operations/reading-activity.md) and [ReadingGenres](operations/reading-genres.md).

* **Community figures read as the cover's legend**: each figure sits under the cover's badge for it, with its name and a line on what it counts, two to a row (one at large text). Updated [community stats](concepts/community-stats.md).

* **Community is a tab of the detail**: a Chapters | Community switch under the synopsis, Chapters first; `?tab=community` opens on Community, and switching sends no request. The detail's cover shows the score, rank and members as search's covers do. Discussions is a plain link to AniList's forum, with no thread count. Updated [community stats](concepts/community-stats.md) and [MangaDetail](operations/manga-detail.md).

* **Reading stats**: Home's *Your reading* card (section `reading`, in the Balanced and Personal presets) and a Stats screen at `/stats` show the current reading streak, the last 14 days, chapters per week for 8 weeks and the top genres by chapters read, from the viewer's AniList list activity and statistics. Activity moved from `/settings/activity` to `/activity`; the old path still opens it. Added [ReadingActivity](operations/reading-activity.md), [ReadingGenres](operations/reading-genres.md), [reading stats](stores/reading-stats.md) and [reading streak](metrics/reading-streak.md); updated [Home layout](stores/home-layout.md), [Home fetched](stores/home-fetched.md) and [HomeSections](operations/home-sections.md).

* **Reading stats, refined**: a refresh asks only for activity newer than the saved reads (a day of overlap) and pages by time; rereads count as reads; the Stats screen pages until its 8 weeks are in and spends the 10-page cap only on a longer streak; days roll over at midnight; a saved Balanced or Personal layout gets *Your reading* once. Stats also shows the 8 weeks as a calendar under the streak. Updated [ReadingActivity](operations/reading-activity.md), [reading stats](stores/reading-stats.md), [reading streak](metrics/reading-streak.md) and [Home layout](stores/home-layout.md).

* **Reading stats, cheaper**: after a break longer than the window a refresh starts cold rather than paging the gap; genres keep for 12 hours; reads saved before they had ids are fetched again. The calendar's summary is the line under it, with its first date and Today. Updated [ReadingActivity](operations/reading-activity.md), [ReadingGenres](operations/reading-genres.md), [reading stats](stores/reading-stats.md) and [reading streak](metrics/reading-streak.md).

## 2026-12-06

* **A viewer whose first load failed is loaded again**: on reconnect, and from Home's "Couldn't reach AniList" Try again, which Home now shows when there's a token but no viewer; a token AniList turns down shows "Couldn't load your AniList profile" with Sign in again instead. Updated [viewer](concepts/viewer.md).

* **Community on the manga detail**: the detail's request also brings favourites, readers per status, the 3 most helpful reviews (still one AniList request, now scoring 191 of 500), shown in a Community section under the synopsis; the weighted score replaces the average score wherever the detail showed it. Updated [MangaDetail](operations/manga-detail.md), [community stats](concepts/community-stats.md) and [manga](concepts/manga.md).

* **Offline from the system is checked again**: a reported loss of network counts only if the device still reports it after the grace, and while it does the device is asked again with each retry, so Android's off-screen block no longer leaves "You're offline" on a working Wi-Fi ([offline](concepts/offline.md)).

## 2026-12-03

* **iOS filters sheet confirms**: its OK applies the filters; Cancel or a swipe down drops the change, as the app's other iOS sheets do ([manga-search](operations/manga-search.md)).

* **A search needs no text**: submitting an empty search field, or emptying it (the clear button), drops the text and keeps the filters, so a search can run on filters alone, and a search with no text and no filter lists every manga by popularity instead of asking for a title. Updated [MangaSearch](operations/manga-search.md).

* **Season start in the source sheet, Next season in the detail**: a source row no longer says "from ch. 82"; while the selected source has an offset, the source sheet's header says "This season starts at chapter 82" under its status, warning-colored, opening an info popover that explains it. A finished manga whose sequel AniList lists ends at its chapter total, which only its detail sets (a scan's cached list could flip it back): chapters a page lists past it (a .5 stays with the chapter below) are the sequel's, shown in a closed "Next season" group and left out of `+N`, Continue and its order, downloads, missing chapters and notifications, with no reading position saved or followed. Without a known sequel they are ordinary chapters. Each probe keeps the end it was counted with and is recounted when it moves; one with no list here stops at it. No setting turns the automatic offset off for every manga: the user decided so today. Updated [Season offsets](stores/season-offsets.md) and [source probe](concepts/source-probe.md).

* **AniList charges each section of Home**: AniList counts each root field that runs as one request against its per-minute limit, so batching Home's sections in one query saved nothing (Balanced 5, all on 9 on every fetch). Home now asks for each section alone, and only when it is missing or stale: catalog sections after 12 hours, Planning, Following and Reading now on AniList after 10 minutes, checked when Home shows, when the app comes back and when the connection returns, after the queued changes are sent. A fresh Home sends nothing, and turning a section on costs one request, not the whole Home. At most three sections are asked for at once; a failed one waits a minute before the next try, unless the connection returns. AniList's rate limit holds the sections and the send queue together: nothing else goes out until its wait ends, and then the queue sends again by itself instead of waiting for the next answered query. Added [Home fetched](stores/home-fetched.md); updated [HomeSections](operations/home-sections.md) and [Pending changes](stores/pending-progress.md).

## 2026-12-02

* **More sources… always in the detail's source menu**: the menu on the source's name at the top of a manga now always ends with *More sources…*, which opens the source sheet, not only when more than five other sources matched. Above it, the menu says when nothing matched: "No source matched" while no source is picked, "No other source matched" otherwise. Updated [Unread chapters](metrics/unread-chapters.md).

* **New chapters told once per device**: each device keeps, per manga, the furthest chapter its scans have seen and the source that had it, and a scan notifies only past it and past the reader's progress, comparing with the probes only when the device has none. A source that failed or found no match at the last scan no longer tells the same chapters again when it reads, a manga whose sources all failed last time still notifies the next time, and chapters another device's scan found first (synced probes) are told. The seen reach is given up when its source is excluded, suspicious, no longer counted or renumbered. The manga's first match is still no news; a new source matching past the seen reach is. Known limit: progress crossing a missing chapter can tell older chapters past it. Kept per device, unsynced. Added [Seen reach](stores/seen-reach.md).

* **List counts wait for the queue at launch**: MangaListCounts shows the cache at launch and is read from AniList only once the queued changes are sent, as on return. Updated [MangaListCounts](operations/manga-list-counts.md).

* **Chapter offset from the detail**: the menu on the source's name at the top of a manga offers *Chapter offset…* for the selected source, on the same condition as the source row (a matched page, with prequels kept or an offset already set). Updated [Season offsets](stores/season-offsets.md).

* **Season offsets from AniList, not the page title**: a source's automatic offset no longer needs its page to carry a prequel's title, which many sources don't. It weighs the page's own chapter numbers against AniList's count of the season's chapters (the total once finished, or the time since it started at the prequel's own pace, from its start to its end date): an offset wins only by a clear margin over starting at 1 (10% against a finished season's exact total, half again against a running season's guess), and a page is the prequel's alone (no match) only when it ends within 5% of that prequel's total. The title, and a page starting past a total, decide only when AniList gives no count or a guess that even 1 misses by more than 3× (the title not for a page short of the guess); a page ending at a prequel's total under its title is that prequel's when the count fits both (against an exact total, only one that ends nearer the prequel's); a page counted from 1 that way counts for no pick, `+N` or notification while one AniList placed has matched. A page holding only earlier seasons says so in its row and sheet. Each probe now keeps the offset it was counted with: a probe without it, or with another than the user's, counts for no pick or `+N` and reads *not scanned* until read again, and a scan doesn't notify a source whose offset changed. A page the app matched by title is no pick by hand, so a prequel-only one is dropped. MangaDetail and Prequels bring each relation's start and end dates (118 of AniList's 500), and a "prequel" that started after its sequel or a one-shot no longer counts; a record from the first build still reads. Updated [Season offsets](stores/season-offsets.md), [Source probe](concepts/source-probe.md), [MangaDetail](operations/manga-detail.md) and [Prequels](operations/prequels.md).

* **Deselect sticks**: deselecting the chosen source used to remove the key, so opening the detail auto-picked the same source again and the list kept the best source's `+N`. It now stores a deselected mark that opening the detail doesn't replace and that shows no `+N`; a scan of the manga still picks the best source, as with none chosen. Updated [chosen source](stores/source-matches.md), [source exclusion](concepts/source-exclusion.md) and [unread chapters](metrics/unread-chapters.md).

* **Sequels numbered on from their prequel**: a source that carries a sequel on its prequel's page and keeps counting (Chapter 121 for AniList's 40 after a prequel of 81) now reads in AniList's numbers. MangaDetail brings the manga's relations, and a new Prequels query follows the chain up to three back; when a source's page has a prequel's title, its numbers drop by the prequels' chapters, a row shows "c.N on AniList", and the prequel's rows show read in a closed *Earlier seasons* group that no count includes. The source row's *Chapter offset…* sets a source's offset by hand, offered only with prequels kept or an offset already set. A page that holds only the prequel's chapters is *no match*, read by a scan or on opening, unless it was picked by hand or the source has its own offset; a scan that sees an offset change posts no new-chapter notification. Scans search the prequels' titles last. The progress saved, Continue, +N, probes, Home, downloads and notifications all count in AniList's numbers. Added [Season offsets](stores/season-offsets.md) and [Prequels](operations/prequels.md); updated [Sync stamps](stores/sync-meta.md), [MangaDetail](operations/manga-detail.md), [Chapter](concepts/chapter.md) and [Unread chapters](metrics/unread-chapters.md).

* **A notification per manga with new chapters**: when the Reading scan or a manga's own Scan all finds chapters past the reader's progress, Android and iOS show one notification per manga (its cover, its title, "Chapter 29" or "Chapters 114–116"), the newest upload on top, at most 20 a run; a tap opens the manga, and opening it clears its notification. They replace the Reading scan's end summary. `device.newChapterNotifications` turns them off. Updated [Settings](stores/settings.md).

* **Review fixes to the filters and Read next**: the mode is named *For you* everywhere; *Relevance* is offered only with text or in For you, and a link asking for it elsewhere sorts by popularity; a rank shows its kind's glyph (trophy for top rated, heart for most popular); Read next's fallback names the year when it shows, and a signed-out Home leaves out the "Open a manga you read" hint. Updated [MangaSearch](operations/manga-search.md), [Community stats](concepts/community-stats.md) and [Read next](metrics/read-next.md).

* **Read next from cached details, and AniList's search filters**: the ReadNext query is gone. MangaDetail now brings each manga's top 10 recommendations, and Read next picks from the first 10 read manga whose detail is cached, with no request of its own; with none it shows the year's top rated manga, and so does a signed-out Home. The search gains AniList's filters: status (now also Not Yet Released and Cancelled), country (Taiwan added), an exact start year, and ranges of years, chapters and volumes, all in the URL; sorts add Title, Favorites, Date Added and Release Date. Format is All, Manga or One-shot, with manhwa and manhua under Country, and novels are never listed. *For you* narrows and sorts by all of them on the device. Moved Read next to [metrics](metrics/read-next.md); updated [MangaDetail](operations/manga-detail.md), [MangaSearch](operations/manga-search.md), [Community stats](concepts/community-stats.md), [HomeSections](operations/home-sections.md), [MangaList](operations/manga-list.md) and [Home layout](stores/home-layout.md).

* **Read next goes as two requests**: with the fields *Recommended for you* filters by, one request of ten blocks scored 530 against AniList's complexity limit of 500 and was refused (asking 9 recommendations a manga instead of 10 changes nothing). Picks 1 to 5 and 6 to 10 now go as two requests of 265 each, cached apart; one failing leaves the other's suggestions. Updated [ReadNext](metrics/read-next.md).

* **Community stats on cover cards**: the search (Recommended for you included) and Home's Popular releasing, New this year, Top rated and Manhwa show each cover's AniList score, best top-100 rank and members in place of the viewer's unread, downloads and progress. The three come in one shared selection in every query that asks for them. In *Recommended for you* the text, filters and sorts now all work on the device on the suggestions already loaded, with no request (Read next asks for their format, country, trending and start year for it), and the `id_in` request is gone. "Search AniList" in its empty state turns the mode off with the same text and filters. Added [Community stats](concepts/community-stats.md); updated [MangaSearch](operations/manga-search.md), [HomeSections](operations/home-sections.md) and [ReadNext](metrics/read-next.md).

* **Text searches the recommendations**: in *Recommended for you* the field reads "Search recommendations", and submitted text narrows the suggestions with the same `id_in` request, together with any filter, instead of leaving the mode; emptying the field shows them all again with no request. Updated [MangaSearch](operations/manga-search.md).

* **Read next replaces "Because you read"**: Home's `because` section now shows the viewer's suggestions as wide cards (weighted score, members, top-100 rank, why), and HomeSections no longer asks for the old block. "See all" opens the search with *Recommended for you* on, where the other filters still apply: they narrow the suggestions through one request with `id_in`, none without a filter. Every cover's menu offers "Add to Planning" for a manga not on the list, with Undo. Updated [HomeSections](operations/home-sections.md), [ReadNext](metrics/read-next.md), [MangaSearch](operations/manga-search.md), [SaveMangaTracking](operations/save-manga-tracking.md) and [Home layout](stores/home-layout.md).

## 2026-12-01

* **Read next has its data**: suggestions come from the manga the viewer read last (Reading, Rereading or Completed, most recently updated first, high scores first and low ones left out), at most 10, read from the cached list with no request. One request asks AniList for each one's recommendations, already filtered to manga not on the list and with positive votes; it is sent again only when those 10 change. Nothing shows on Home yet. The whole collection now carries each entry's status. Added [ReadNext](metrics/read-next.md); updated [MangaList](operations/manga-list.md).

## 2026-11-30

* **The +N stops at a gap too**: a source with 125–128 and 133 (read: 124) showed +9, though only 4 can be read in order. Every `+N` (the list, Home's continue reading, the source sheet, the Switch to menu, a scan's toast and Activity rows) and "another source is ahead" now count only to the first missing chapter past the progress, as the source order does. Updated [Unread chapters](metrics/unread-chapters.md).

* **A gap in the unread chapters stops a source's count**: a source with 125, 126 and 128 ranked above one with 125 and 126 (read: 124), though its 128 can't be read in order. Probes now keep the missing chapter numbers, and sources rank by how far they can be read in order, a gap losing a tie; a scan's pick and the source sheet follow. Updated [Source](concepts/source.md) and [Source probe](concepts/source-probe.md).

* **A scan replaces a pick by hand that falls behind**: with auto-pick on, a scan kept a source the user picked (or one a scan picked before picks were marked) even when another had new chapters it lacked. It now switches when the best source has more whole chapters, and that pick syncs like the user's. Updated [Source matches](stores/source-matches.md).

* **Continue reading reads the cached list**: its own query went out once per manga as the web build loaded each stored chapter list, up to 86 times at a launch, until AniList refused one and the app showed "You're offline". Status and progress now come from the whole list the list refresh already keeps in the cache, asked of AniList only when the cache lacks it. Updated [Continue reading](concepts/continue-reading.md).

* **Off screen on a phone, AniList's silence isn't offline**: Android cuts a background app's network without saying so, so a request sent as the app left failed, marked it offline and showed "You're offline" on return, on Wi-Fi. A request with no answer while the app is off screen on Android or iOS no longer counts. Updated [Offline](concepts/offline.md).

* **Continue reading shows only Reading and Rereading**: it never checked the list status, so Completed, Paused and Dropped mangas with chapters past their progress, and Planning or unlisted ones with a reading position, showed too. A status changed in the app takes the manga out at once. Updated [Continue reading](concepts/continue-reading.md).

* **Pending extension updates flag the Extensions tab**: the count of installed extensions with an update shows as a red badge on the Extensions tab (phones' tab bar, web dock, desktop rail) and on the rail's Updates filter, like Activity's. The list is built at launch, so the count shows before Extensions is opened; the desktop app checks once online and stays silent on failure. Updated [Extension](concepts/extension.md), [Extensions](stores/extensions.md).

## 2026-11-29

* **Custom lists match in any case**: AniList returns a custom list's group with its name's first letter capitalized, so a list named in lowercase showed 0 manga and opened empty. Groups now match the account's names in any case. Adding manga to a custom list leaves them under their status. Updated [Custom list](concepts/custom-list.md).

## 2026-11-28

* **Changing many manga at once**: select mode on the manga list sets a status, adds to or takes out of a custom list, or removes from the list for every manga picked. The changes go through the pending entries, one per manga, and a batch status runs the tracking rules when sent, with Completed's dates as today. Updated [Tracking rules](concepts/tracking-rules.md) and [Pending entries](stores/pending-progress.md).
* **Another source ahead**: with a source chosen, another readable source at least one whole chapter past it and past the progress puts a green dot in the manga list's `0` badge and on the detail's source picker, whose menu lists the other sources with their latest chapter, `c.{latest}`, and their `+N`. Updated [Unread chapters](metrics/unread-chapters.md).

## 2026-11-21

* **A Windows app, which updates itself too**: each release carries a Windows installer, and the Windows app finds it once a day like the others and runs it silently over itself. Updated [App updates](concepts/app-updates.md) and [Settings](stores/settings.md).
* **The Mac app updates itself**: it looks for the release's DMG once a day like Android and iOS, and its update swaps the app for the DMG's and restarts it. Updated [App updates](concepts/app-updates.md) and [Settings](stores/settings.md).

## 2026-11-20

* **iOS offers app updates too**: it looks for the release's IPA once a day like Android, and its update hands the IPA to SideStore or AltStore, whichever the device has. Updated [App updates](concepts/app-updates.md) and [Settings](stores/settings.md).
* **Forget a device**: another device's row in Settings → Sync → Devices can be forgotten, which takes its files off the gist and the folder once this device's carry all its records (a reinstall's old id). Updated [Sync state](stores/sync-state.md).
* **The Android app updates itself**: it looks at the GitHub repo's latest release once a day (setting `updateCheck`, on by default) and offers a newer one, with its notes, once its APK is attached; prereleases are skipped. Settings → About shows the version on every platform. Added [App updates](concepts/app-updates.md). Updated [Settings](stores/settings.md).

## 2026-11-19

* **The list refreshes on open**: opening the app or coming back to it fetches the whole AniList list, quietly, when it's online and the last such fetch is older than the chosen minutes (Settings → Sync → AniList list: on, 15 minutes by default; 5, 15, 30 or 60), so progress read on another device shows. Updated [MangaList](operations/manga-list.md), [Settings](stores/settings.md).
* **The list search matches words, not the whole phrase**: a manga matches when one of its titles or synonyms holds every word searched, in any order, in the manga list and History's search. Updated [Manga](concepts/manga.md).
* **What sync shares across accounts**: it isn't tied to the AniList account (signing in with another keeps every synced record), and connecting another GitHub account merges this device's data into that account's gist. Manual matches and source pins sync, which their pages still denied. Updated [Sync stamps](stores/sync-meta.md), [GitHub account](stores/github-account.md), [Manual matches](stores/manual-matches.md), [Source pins](stores/source-pins.md).

## 2026-11-18

* **History**: the viewer's list activity, a page of 50 at a time and filterable by manga; `mediaId` is left out without a filter, since AniList reads null as one. Added [MangaHistory](operations/manga-history.md).
* **Pending folds into Activity**: the changes waiting to be sent, with Retry and Discard, are the To send filter of Settings › Activity; the Settings row shows the count as a badge and a status line. Updated [Offline](concepts/offline.md), [Pending entries](stores/pending-progress.md).
* **The reader keeps your page, on every device**: a new synced store, [Reading positions](stores/reading-positions.md), holds per manga the chapter being read and its page; the reader opens there, its row shows "Page N of M", and Continue (detail and Home) picks that chapter. It is removed once the chapter is read, its tombstone kept one day, and each sync removes a position the cached progress already reads. Changes made while the app goes to the background sync at once. Updated [Sync stamps](stores/sync-meta.md), [Sync state](stores/sync-state.md), [Continue reading](concepts/continue-reading.md), [Chapter](concepts/chapter.md).
* **A chapter read offline shows at once**: the reader's kept progress is written to the cache like a hand edit, so the manga list's and Home's unread badges drop before it is sent; Undo and Discard put AniList's back. A progress the device wrote to the cache is still sent, checked against AniList's entry. Updated [Pending entries](stores/pending-progress.md).
* **A folder alone syncs 3 seconds after each change**: the once-a-minute limit for changes that keep coming applies only while a gist is connected, since it exists for GitHub's write limit. Updated [Sync state](stores/sync-state.md).
* **Custom lists offline**: a change to a manga's custom lists made offline is kept with its other changes and sent later, without lists the account no longer has; making, renaming and deleting lists needs a connection. Updated [Offline](concepts/offline.md), [Pending entries](stores/pending-progress.md), [Custom list](concepts/custom-list.md).
* **The list entry's fields for filters and sort**: the manga list query also returns each entry's `progress`, `updatedAt`, `createdAt` and `score`, and the detail's list entry carries `updatedAt` and `createdAt`. Updated [MangaList](operations/manga-list.md), [MangaDetail](operations/manga-detail.md).
* **The manga list's filters and sort are kept per device**: four tri-state filters (unread, started, downloaded, completed) and a sort, stored in `device.mangaList` and absent until changed; a value from another build falls back to the defaults. Updated [Settings](stores/settings.md), [Manga list view](stores/manga-list-view.md).
* **Renamed download folders keep their chapters**: a new chapter of a manga whose folder the user renamed goes into that folder, found by its id, instead of a second folder whose chapters the app ignored. Updated [Downloads](stores/downloads.md).
* **A pull to refresh reads the downloads again**: the manga list's for the whole library, a detail's for its manga, so folders and files changed by hand show without a restart. Updated [Downloads](stores/downloads.md).

## 2026-11-16

* **Only AniList decides offline**: a GitHub sync that can't connect no longer makes the app offline, and a network the device reports as having no internet is offline only if AniList doesn't answer either; AniList is asked again every 30 seconds only while it can't be reached. Updated [Offline](concepts/offline.md).
* **Offline mode**: the app is offline when the device or AniList (or the sync's GitHub) can't be reached, and says so after 3 seconds; list edits and removals made offline are kept and shown at once, sent over AniList's current entry when it returns, with Retry and Discard in Settings › Pending; scans don't start offline and downloads pause. Added [Offline](concepts/offline.md); rewrote [Pending entries](stores/pending-progress.md) (formerly reading progress only); updated [Downloads](stores/downloads.md), [Tracking rules](concepts/tracking-rules.md).
* **Custom lists**: the Manga tab opens the account's custom lists after the statuses, the tracking sheet puts a manga in any of them, and Manage lists makes, renames and deletes them. AniList keeps membership by position, so deleting a list saves its entries and its later lists' again. The counts and list names are read again on mount and when the app returns, so lists made on another device show up. Added [Custom list](concepts/custom-list.md), [UpdateMangaCustomLists](operations/update-manga-custom-lists.md); updated [MangaList](operations/manga-list.md) (custom groups skipped, the whole collection for a custom list), [MangaListCounts](operations/manga-list-counts.md), [SaveMangaTracking](operations/save-manga-tracking.md), [List entry](concepts/list-entry.md), [List status](concepts/list-status.md), [List counts](metrics/list-counts.md).
* **One chapter's download pauses and resumes**: a running chapter pauses on its own and keeps its progress and fetched pages; a resume goes on from its last page, or starts over after a restart. Updated [Downloads](stores/downloads.md).
* **Undo for a reading save kept offline**: the reader's notice says "Saved on this device" and Undo restores the pending entry the keep replaced, without calling AniList; an entry already sent or changed is left alone. Updated [Pending entries](stores/pending-progress.md).
* **A pause survives a restart**: the user's pause of the downloads holds until Resume; iOS's pause when its background time runs out does not. Updated [Downloads](stores/downloads.md).
* **A move takes only the app's downloads; failed downloads retry all at once**: a root's own `Downloads` folder (the same folder on a disk that ignores case) keeps the user's files, and Activity's Downloads offers Retry all. Updated [Downloads](stores/downloads.md).
* **Chapters download for offline reading**: a chapter downloads as one CBZ (pages as fetched, plus `ComicInfo.xml`) into the sync folder's `downloads/`, another folder or the app's storage, one chapter at a time per source, deleted only by hand and moved when the root changes. Added [Downloads](stores/downloads.md); updated [Settings](stores/settings.md) (`downloadsIn`, `downloadsFolder`), [Sync state](stores/sync-state.md), [Extension](concepts/extension.md) (pages go through the source's client) and [Tracking rules](concepts/tracking-rules.md). [Pending progress](stores/pending-progress.md) now says its status is kept but not sent.
* **Offline reading progress is sent and shown**: the reader keeps a save the connection dropped and says so; it is sent at launch, when the app comes back, and once AniList answers again, checked first against AniList's current entry so it never lowers progress read elsewhere nor undoes a status set there. Chapters read and Continue count it, progress AniList turned down waits in Activity for Retry or Discard, and signing out empties it. Updated [Pending progress](stores/pending-progress.md), [Tracking rules](concepts/tracking-rules.md).
* **Offline reading progress is kept**: progress made while AniList is unreachable waits on the device and is sent later; an entry AniList already reached is dropped. Added [Pending progress](stores/pending-progress.md).
* **A synced extension no repo lists is skipped**: a device no longer shows "Extension not found" on each sync for a package its repos dropped. Updated [Extension installs](stores/extension-installs.md).
* **Another device's scan picks again here**: a manga with no source chosen picks the best one by its probes when its detail opens, and loads its chapters then; until then the list's `+N` is that source's. Updated [source matches](stores/source-matches.md), [unread chapters](metrics/unread-chapters.md).
* **A failing source stays on its device**: failed probes, exclusions for errors and a scan's pick of a source don't sync, so a source that fails on one device no longer marks it failed, excludes it or switches the pick on the others; a pick by hand still syncs and wins. Updated [sync stamps](stores/sync-meta.md).
* **Extension installs keep their signing key**: a device installs a synced extension from the repo signed with the same key, not whichever lists it first. Updated [Extension installs](stores/extension-installs.md).
* **Sync stays under GitHub's limit**: changes that keep coming push at most once a minute, and when GitHub asks to wait the gist pauses until the time it gives. Updated [sync state](stores/sync-state.md).
* **Extensions sync**: the extensions a user keeps sync as a list, and each device installs and removes extensions to match it. Added [Extension installs](stores/extension-installs.md); updated [sync stamps](stores/sync-meta.md).
* **Device icons**: each device's sync files say what it is (phone, tablet, computer, browser), and the Sync section's device rows show it as an icon. Updated [GitHub account](stores/github-account.md).
* **Sync interval per device**: each device picks how often an open app looks for other devices' changes (1, 5 or 15 minutes, or never; 5 by default), and a folder sync on Android and iOS reads again only the files that changed. Updated [sync state](stores/sync-state.md), [settings](stores/settings.md).

## 2026-11-15

* **Folder sync on iOS**: the Files picker chooses the folder and a bookmark keeps the access across launches; reads wait for iCloud's download. Updated [sync state](stores/sync-state.md), [settings](stores/settings.md).
* **Leaving a target takes the device's files**: Disconnect (gist) and Stop syncing (folder) sync once more, then remove this device's files when another device's files carry every record in them, so nothing is lost and the others stop listing it; otherwise they stay. Updated [GitHub account](stores/github-account.md), [sync state](stores/sync-state.md).
* **Sync through a folder**: desktop (watched) and Android (through the system picker, a folder a sync app keeps in the cloud) can sync through a folder as well as, or instead of, the gist; each target keeps its own state. Updated [sync state](stores/sync-state.md), [settings](stores/settings.md).
* **Sync downloads only what changed**: an unchanged gist answers "not modified" and unchanged files aren't fetched again, where every sync downloaded every device's files (megabytes once scans are in). Android devices go by the name set on the phone instead of the model code. Updated [GitHub account](stores/github-account.md).
* **Settings → Sync**: under Account, connect GitHub (a code sheet in the apps, a token on the web), see the last sync and the devices in the gist, Sync now, open the gist, disconnect, and Reconnect when access was revoked; the first sync says what it merged. Each device's files carry its name. Updated [GitHub account](stores/github-account.md).
* **Sync connects to GitHub**: the apps sign in with GitHub's code flow (desktop through its main process), the web with a pasted token; a private "Anipoex sync" gist is found by its manifest or made, and syncing runs while a token is set. No screen offers it yet. Added [GitHub account](stores/github-account.md); updated [sync state](stores/sync-state.md).
* **The sync engine**: a sync reads every device's files, merges them with this device's records, writes what won into the stores unstamped and writes this device's changed files; runs never overlap and start on launch, foreground, every 5 minutes, after a local change and when the web is back online. Nothing calls it until a target connects. Added [sync state](stores/sync-state.md).
* **Synced stores stamp their changes**: every change to settings, chosen sources, manual matches, exclusions, pins, probes and search history records when each record changed (and a removal as a tombstone), ahead of syncing between devices; each device gets a random `id` in settings. Added [sync stamps](stores/sync-meta.md); updated [settings](stores/settings.md).
* **A late Completed takes its dates from activity**: choosing Completed in the tracking sheet dates the finish by the newest chapter read in the viewer's list activity, and the start by the first one when it was chapter 1, instead of today; so does raising progress to the last chapter. A reread (Rereading, or a repeat count) gets no start. Added [MangaReadDates](operations/manga-read-dates.md); updated [tracking rules](concepts/tracking-rules.md), [list entry](concepts/list-entry.md) and [MangaDetail](operations/manga-detail.md).

## 2026-11-14

* **The default theme is the icon's violet**: `default` paints the app in the app icon's violet, light and dark; its old black and white moves to a new `ink` family, which a saved `default` doesn't follow. Updated [theme](stores/theme.md).
* **A Reading scan's queue can change while it runs**: each manga is taken from the queue as it starts, so Activity can scan one next or drop it from the run, and a source skipped as slow can be retried, with no time limit, for the manga it was left out of. Updated [source probes](stores/source-probes.md).

## 2026-11-10

* **A suspension doesn't make a source slow**: a read that iOS suspended in the background gets a fresh window once the app is back; before, every source read at that moment was left out of the run. Updated [source probes](stores/source-probes.md).
* **Skip slow sources is a setting**: Settings → Sources sets how long a Reading scan waits on a source before skipping it for the rest of the run: Off, 30 s, 1 min (default) or 2 min. Updated [settings](stores/settings.md), [source probes](stores/source-probes.md).
* **Reading scan skips slow sources and runs up to four manga**: a read past 60 seconds is stopped and its source left out of the rest of the run, named in the summary ("Skipped slow: …"); up to four manga run at once, and the view counts those behind ("Finishing 2 manga · 3 sources left"). Updated [source probes](stores/source-probes.md).

## 2026-11-09

* **Reading scan overlaps manga; toasts name what they undo**: the next manga starts once the one before has 2 sources left (at most two at once, one read per source at a time), and the view shows "Finishing <manga> · N left" for the one behind. The pick toast says "Now reading from <source>" with *Undo pick*, the Reading summary counts the picks with *Undo picks*, the title-match toast offers *Unmatch*. Updated [source probes](stores/source-probes.md), [chosen source](stores/source-matches.md), [source](concepts/source.md).
* **A probe reuses the page it found**: a source that already matched the manga reads that page's chapters without searching again, in every scan; it searches only when the page fails or is empty, not when it hangs. Updated [source probe](concepts/source-probe.md).
* **Reading scan skips week-old no-matches and counts any source**: unless "Rescan everything", it also skips sources that found no match in the last 7 days; "with new chapters" counts a manga when any readable source is ahead, not only the picked one. Updated [source probes](stores/source-probes.md).
* **Scan the Reading list**: the Reading list's header runs each manga's Scan all in turn, stalest first, skipping sources probed within 60 minutes unless "Rescan everything"; one summary toast with one Undo for the picks it made. Updated [source probes](stores/source-probes.md).
* **Home layout matches its preset again**: a toggle or move that brings back a preset's sections, in its order, selects that preset instead of staying custom. Updated [Home layout](stores/home-layout.md).
* **One settings table**: the theme, Home layout, manga list view and extension repos move into one `settings` object, with a `device` section for values that never leave the device. The first launch moves the old tables in once and deletes them. Added [settings](stores/settings.md); updated [theme](stores/theme.md), [Home layout](stores/home-layout.md), [manga list view](stores/manga-list-view.md), [extension repos](stores/extension-repos.md).
* **DNS in settings**: the extension DNS is kept in settings' device section, and the runtime is handed it at launch; a device with none yet keeps the runtime's. Updated [extension DNS](stores/extension-dns.md).
* **Multi-language extensions follow your languages**: a multi-language extension offers only the languages of the installed single-language ones (by base language), plus its all-languages source; a chosen source stays listed. Languages have an order, the device's first. Updated [source](concepts/source.md), [settings](stores/settings.md).
* **Sources behind Cloudflare are remembered**: the runtime notes the hosts that answer with a Cloudflare challenge, and a scan marks the sources on those sites for good. Added [challenged sources](stores/source-challenged.md). Their row in the source sheet shows Cloudflare's logo.
* **One order for the sheet and the pick**: sources rank by new chapters (whole chapters), then no Cloudflare check, then language order, then name; the sheet's first available row is what a scan picks. Updated [source](concepts/source.md).
* **A scan updates its own pick**: a scan's pick is marked automatic, so a later scan may replace it with a better source, never a pick the user made; it toasts "Picked <source> · +N" with Undo, and Settings can turn it off. Updated [chosen source](stores/source-matches.md).
* **Sources in Settings**: a Sources section holds "Auto-pick a source" and Languages, where the installed languages are reordered (dragged on iOS and web, from a row's long-press menu on Android). Updated [settings](stores/settings.md).
* **Extensions in your languages**: the Extensions tab lists extensions to install in the user's languages and Multi by default; "All languages" shows the rest. Updated [extension](concepts/extension.md).

## 2026-11-08

* **Scan progress in the sheet's header on iOS and web**, as on Android: `Scanning {done} of {total}` and a bar while Scan all runs. Updated [source](concepts/source.md).
* **Behind shows as -N**: in the source sheet, a source behind the progress but within the gap shows how many read chapters it lacks, `-N` in amber, instead of `+0`; the manga list's badge is unchanged. Updated [unread chapters](metrics/unread-chapters.md).
* **Matching learns from manual matches**: a manual match's title is a known title of the manga on its other sources, searched and matched like an AniList one; so is what follows a title's colon when it has two words or more; up to five queries. An edition tag (`official`, `colored`, `remake`) is the only bracketed tag dropped. Measured on 95 pages known by hand: 19 right and 2 wrong before, 56 and 1 after. Updated [chosen source](stores/source-matches.md), [manual matches](stores/manual-matches.md).
* **One unread count**: the manga list's badge and Home's continue reading count unread chapters the way a source's row does, `floor(latest − read)`, so a `.1` release is no longer one more (189 read of 192.1 is 3, not 4), and the badge follows a change of source at once. Updated [unread chapters](metrics/unread-chapters.md).
* **A scan picks a source**: a scan that ends with no source chosen picks the best one, so a newly scanned manga shows its `+N` in the list. The sources sheet sorts live as probes land. A source that takes a page by title, or whose match the user picks from its results, ends its search; an undone take isn't taken again until restart, and a chosen source stays chosen. Updated [chosen source](stores/source-matches.md), [source](concepts/source.md).
* **Search by title takes and suggests**: a picked match is taken by the other sources whose loaded results hold its title, with Undo; a landing page is checked the same way; the closest title is marked as a suggestion. The header's menu searches presets (unmatched, excluded, all) into one growing set, and while searching each section puts sources with results first. Excluded sources are ordered by reason. Updated [source](concepts/source.md), [manual matches](stores/manual-matches.md).

## 2026-11-06

* **Saves update the cached lists**: a save or delete files the entry under its status in the cached lists and counts instead of refetching them, so a manga added from search shows in a list that wasn't open; the save returns the entry's media. Updated [SaveMangaTracking](operations/save-manga-tracking.md), [DeleteMangaTracking](operations/delete-manga-tracking.md), [MangaList](operations/manga-list.md), [MangaListCounts](operations/manga-list-counts.md), [list entry](concepts/list-entry.md).

* **Tracking total falls back to the source**: the manga detail's tracking summary takes the selected source's last chapter as the total when AniList has none. Updated [reading progress](metrics/reading-progress.md).

## 2026-11-05

* **Split title position**: a third choice for the manga grid's titles puts the progress caption on the cover's foot and leaves the title under it; Home's rails follow it. Updated [manga list view](stores/manga-list-view.md).
* **Rails keep the split title**: Home's rails always show the title under the cover and the progress on its foot, whatever the grid's setting; the grid's default is now `split`. Updated [manga list view](stores/manga-list-view.md).
* **Because you read skips what you finished**: the rail leaves out recommendations the viewer has on the list as Completed, so it can show fewer than 10. Updated [HomeSections](operations/home-sections.md).
* **Because you read follows your reading**: the rail's reference is the Reading or Completed entry updated most recently, not only the last Completed one, so advancing a chapter moves it. Updated [HomeSections](operations/home-sections.md).
* **Settings is a tab**: the account, Sign out, Home layout, theme and DNS move from a page pushed over Home to a tab of their own. Updated the [overview](overview.md).
* **Home shows its sections**: Home draws the layout's sections from AniList (trending, rails, genres, activity) and Continue reading, and Settings → Home layout edits which ones show and in what order. Typing in Home's search suggests recent searches; submitting opens the AniList search. Updated [Home layout](stores/home-layout.md).
* **Continue reading on Home**: mangas with a chosen source whose stored chapter list for the matched page has chapters past a progress above 0, newest release first. A tap opens the reader at the first unread chapter. Lists are only as fresh as the last detail visit or scan. New [continue reading](concepts/continue-reading.md), linked from [unread chapters](metrics/unread-chapters.md).
* **Home loads in one request**: every visible Home section comes from a single AniList query; each section is switched on by the Home layout, so hidden sections cost nothing and a load is one request against AniList's rate limit. Added [HomeSections](operations/home-sections.md).
* **Home has a layout**: which sections Home shows and in what order is kept on the device. It defaults to the *balanced* preset, *discover* and *personal* are the other two, and it becomes *custom* once the user toggles or moves a section. Added [Home layout](stores/home-layout.md).
* **Recent searches**: the last 10 AniList searches submitted are kept on the device, newest first and once per text in any letter case. Added [search history](stores/search-history.md).
* **AniList search**: a submitted search pages 30 manga at a time, never adult, sorted by match when there is text and by popularity otherwise. Manhwa and manhua are manga from Korea and China, and a year means started that year or later. Its params live in the `/search` URL. Added [MangaSearch](operations/manga-search.md).
* **Settings has its own page**: the greeting, Sign out, theme and DNS that Home showed move to `/settings`, opened from Home's account button; Home becomes a stack of its own. Updated [viewer](concepts/viewer.md), [extension DNS](stores/extension-dns.md) and the [overview](overview.md).

## 2026-11-04

* **Each source is judged as it lands**: a scan no longer waits for all its sources before excluding any; each one's probe decides for it alone, on the state of that moment. Before, a source *Scan all* was rechecking and the user included meanwhile was excluded again when the scan ended (shown as `· you`).
* **An excluded source being probed shows it**: its row shows *scanning…*, a spinner and Stop in place of Include. A page picked by hand on an excluded source now keeps it excluded, unpinned, until that probe drops or keeps the exclusion; before, it moved to the available ones first. Updated [source exclusion](concepts/source-exclusion.md), [source probes](stores/source-probes.md) and [manual matches](stores/manual-matches.md).

## 2026-11-03

* **A page picked by hand reopens an excluded source**: setting a manual match on an excluded source now drops its exclusion and pin, whoever set them, so it moves to the available ones while it is probed again, and that probe can exclude it again (behind, failing, no chapters); before, it only dropped an automatic *no match* exclusion. The Excluded section's menu also searches titles in just its sources. Updated [manual matches](stores/manual-matches.md) and [source exclusion](concepts/source-exclusion.md).
* **A source's scan can be stopped**: while a source is being probed it offers Stop, which drops it from the scan and keeps its last probe; Include on an excluded row now waits only for that source, not for any scan of the manga. Updated [source probes](stores/source-probes.md).
* **A repo keeps its website**: adding a repo now saves the site it names (`meta.website`, or a v2 store's `contact.website`), and removing one asks first. Updated [extension repos](stores/extension-repos.md).

## 2026-11-02

* **A source's own data for a manga is kept**: what a source attaches to a manga in its search results (`memo`, as Mihon stores it) now stays with the match, the manual match and the stored chapters, and goes back to the source when it lists the chapters; some sources list none, or fail, without it. Matches made before keep none until the source is picked again. Updated [chosen source](stores/source-matches.md), [manual matches](stores/manual-matches.md) and [source chapters](stores/source-chapters.md).
* **iOS counts a loaded site as passed too**: a Cloudflare check that lets the app through without a `cf_clearance` no longer waits for the banner to time out on iOS. Updated [extension cookies](stores/extension-cookies.md).
* **Chapters get 3 minutes**: a chapter load waits 3 minutes before it fails, not the search's 30 s, since some sources build their list in a web view for about two; a retry meanwhile joins the load still running. Updated [source probe](concepts/source-probe.md) and [chapter](concepts/chapter.md).
* **A Cloudflare check belongs to the host that sent it**: after a domain redirect the check runs on the new host, and on desktop a site that let the browser through without a `cf_clearance` counts as passed, instead of waiting for the banner to time out. Updated [extension cookies](stores/extension-cookies.md).

## 2026-10-23

* **The desktop Cloudflare window waits until it needs you**: it stays see-through and click-through while the app tries and shows only at 15 seconds, when the banner asks the person to complete the check. Updated [extension cookies](stores/extension-cookies.md).

## 2026-10-22

* **Pages come through their source**: the reader shows each page as the source's own client downloaded it, as in Mihon, so sources that scramble their pages show them in order (on Android too, where they came out scrambled) and image hosts get the cookies and headers they want. Pages a source draws back together also work on desktop and iOS now. Added [reader pages](stores/reader-pages.md).
* **The Cloudflare banner says the app tried first**: the banner above a site's check, now one page shared by desktop and iOS in the app's blue, says the app is trying, and only at 15 seconds that it couldn't and the person should complete the check; it offers Skip source and shows when the check passed. Updated [extension cookies](stores/extension-cookies.md).
* **Cloudflare windows explain themselves**: the window (desktop) or sheet (iOS) that shows a site's Cloudflare check now says which site is checking and what to do. On desktop the check now passes on its own, where before it asked for a click and then refused it. Updated [extension cookies](stores/extension-cookies.md).
* **Cloudflare on desktop and iOS**: a challenge is solved in the app's own browser, which shows itself when the check wants a click or tap, and that site is then fetched from the solved page. Source covers load with their source's headers everywhere. Updated [extension cookies](stores/extension-cookies.md).

## 2026-10-21

* **Extensions keep cookies**: sources now send back the cookies sites set, as in Mihon, so sites that verify the browser with a cookie (before, their lists and searches came back empty) or check a session token on search work; on Android a Cloudflare challenge is solved in a hidden WebView. Added [extension cookies](stores/extension-cookies.md).
* **The current match keeps its cover**: a stored chapter list now keeps the cover of the source's page, so the current-match card in a source's title results shows it whatever the query; before, it showed only when the results held that page. Lists stored earlier get it on their next scan, or when a title search finds their page. Updated [source chapters](stores/source-chapters.md).
* **Extensions resolve over HTTPS**: sources look hosts up with Cloudflare DNS over HTTPS by default, so an ISP resolver that blocks a manga site no longer breaks it; Home has a DNS menu (System, Cloudflare, Google, AdGuard, Quad9). Added [extension DNS](stores/extension-dns.md).
* **Unread count in the manga list**: a card with a chosen source shows the chapters left in its stored list as a badge. Updated [chapter](concepts/chapter.md).
* **Manual matches don't decide exclusion**: setting one no longer includes or pins the source; it only drops an automatic no-match exclusion, and excluding or including leaves it alone. Search all covers excluded sources; a card's tap opens its menu, the only place a match is used or removed. Updated [manual matches](stores/manual-matches.md), [source exclusion](concepts/source-exclusion.md) and [source](concepts/source.md).
* **Search a source by hand**: the source list can search one source, or all, with the user's own title and show each source's results as cover cards under its row; a result can be used as that source's match, which is kept as a manual match. The detail's No match state offers Search on <source> beside Choose another source. Updated [source](concepts/source.md).
* **Manual matches**: a manga's page on a source can be set by hand; picking that source and every scan read it before searching by title, so a scan never reports it as no match. Added [manual matches](stores/manual-matches.md); updated [chosen source](stores/source-matches.md) and [source probe](concepts/source-probe.md).
* **No match offers another source**: when the chosen source finds no match, the detail's empty state has a Choose another source button that opens the source list; a pick by hand is never excluded for finding nothing, only a scan does that. Updated [source exclusion](concepts/source-exclusion.md).
* **The chosen source can be excluded and deselected**: its row offers Deselect, which clears the choice, and Exclude, which clears it too; a scan that finds no match for the chosen source auto-excludes and unchooses it (an error or a lag still spares it). The detail then asks to pick a source. Updated [source exclusion](concepts/source-exclusion.md) and [chosen source](stores/source-matches.md).
* **See why a source errored**: an error probe keeps the message the source threw, and a row with one offers See error, showing it with Rescan (Include on an excluded row). Updated [source probe](concepts/source-probe.md) and [source probes](stores/source-probes.md).
* **Source matching finds more, still never a near match**: titles now also compare without spaces, apostrophes and romaji long vowels, and a result whose only difference is a bracketed tag (not a novel) matches when nothing equals; Latin-script synonyms are searched after the romaji and English titles, up to four queries. Similarity scores (as in seanime, Mihon, Kotatsu) were left out: they pick sequels and near titles. Updated [chosen source](stores/source-matches.md) and [source probe](concepts/source-probe.md).
* **Rescans run together, the sheet shows each source's language**: a Rescan is off only while its own source is probed, so several run at once (Scan all still runs alone); every row of the source sheet shows its language as the first badge and the name without it; a chapter list on screen follows a scan of its source. Updated [source](concepts/source.md), [source probes](stores/source-probes.md) and [source chapters](stores/source-chapters.md).
* **Scans store chapters, chapter loads count as probes**: a scan keeps the chapters of every source it finds the manga in, so picking one afterwards neither searches nor loads; reading the chosen source outside a scan (picking it, or a refresh) records its probe, chapters, no match or error, so the sheet no longer says "not scanned" for it. Updated [source chapters](stores/source-chapters.md) and [source probes](stores/source-probes.md).
* **Each source keeps its chapters**: stored chapter lists are kept per manga and source, with the source's page for the manga, so switching back to a source already loaded is instant: no search, no fetch. A source that becomes excluded loses its list. Updated [source chapters](stores/source-chapters.md), [chosen source](stores/source-matches.md) and [chapter](concepts/chapter.md).
* **Bundle index lists every store**: the [stores](stores/) summary now names extension repos and source chapters, in the order of the stores index.
* **Source stores renamed to `source-*`**: the chosen source, exclusions, pins and probes are kept under `source-matches`, `source-exclusions`, `source-pins` and `source-probes` (were `manga-source` and `msu-*`). Nothing is migrated: after the update every manga asks for its source again and scans start fresh. Updated [chosen source](stores/source-matches.md), [source exclusions](stores/source-exclusions.md), [source pins](stores/source-pins.md) and [source probes](stores/source-probes.md).
* **Chapter lists are stored**: the chapters a manga's source answers with are kept on the device without expiry, so the detail and the reader open without asking the source again; pull to refresh (or Refresh) fetches them again, and a failed refresh keeps the rows. Each manga's list is its own entry (MMKV on native, IndexedDB on web and desktop), read only when that manga opens. Added [source chapters](stores/source-chapters.md); updated [chapter](concepts/chapter.md).

## 2026-10-20

* **Chapter numbers are read like Mihon**: a chapter whose source gives no number is numbered the way Mihon numbers it today, over the whole chapter list: from its name without the manga title (volume/season ignored, Mihon's extra/omake/special, letter and part rules), with numbers every similar name shares ignored, repeated chapter urls counted once, and unnumbered rows filled from the chapters around them (after the newest only bonus rows, before the oldest only a prologue). Names like "Capítulo 51" now count; a negative number the source gives on purpose is kept and never read. Updated [chapter](concepts/chapter.md).
* **The source sheet keeps its order while open, auto-exclusion reads the latest progress, and a hung chapter load fails**: the available order is set on every open and never moves while the sheet stays open, even through a first scan; a scan judges its bad outcomes against the progress when it ends; a chapter load that doesn't answer in 30 s fails, so the next one asks again. Updated [source](concepts/source.md), [source exclusion](concepts/source-exclusion.md) and [chapter](concepts/chapter.md).
* **A source picked mid-scan is spared**: auto-exclusion skips the source chosen when the scan ends, not the one chosen when it started. Updated [source exclusion](concepts/source-exclusion.md).
* **Sources are probed and can be excluded**: added [source exclusions](stores/source-exclusions.md), [source pins](stores/source-pins.md) and [source probes](stores/source-probes.md) (MSU's gist layout); scanning from the source sheet probes the installed sources for the manga (never on open); [source](concepts/source.md) now splits available / excluded with a stable order; [unread chapters](metrics/unread-chapters.md) adds suspicious numbering and probe age.
* **Source exclusions**: added [source exclusion](concepts/source-exclusion.md) — reasons, pins, retry/reset, and auto-exclusion after a scan; MSU's records, with two departures (an error must repeat, auto-exclusions are rechecked after 7 days).
* **Source probes and unread count**: added [source probe](concepts/source-probe.md) (the five outcomes of a scan) and [unread chapters](metrics/unread-chapters.md) (the +N per source), in MSU's terms.

## 2026-10-19

* **A chapter keeps its source's memo**: the data a source stores on a chapter now reaches
  the source again when the chapter's pages load, so sources that rely on it no longer
  fail with "Refresh Chapter List". Updated [chapter](concepts/chapter.md).
* **The reader shows a save as it starts**: the changed fields appear while the save is in
  flight, so leaving the chapter early never hides a write; adding an unlisted manga at its
  last chapter adds it as Completed. Updated [tracking rules](concepts/tracking-rules.md)
  and the [concepts index](concepts/index.md).
* **Reading a chapter sets progress**: reaching the end of a chapter in the reader raises
  progress with the usual rules; a manga not in the list is added as Reading only after
  confirmation. Updated [tracking rules](concepts/tracking-rules.md).
* **Chapter at the progress counts as read**: AniList progress is the last chapter read, so
  a chapter whose number is at or below it is read (progress 0 reads nothing); chapters
  also carry their scanlator. Updated [chapter](concepts/chapter.md).
* **Extensions run on iOS too**: a sideloaded iOS build installs and runs extensions like
  the desktop app, in a Java runtime built into the app; only the web app in a browser still
  lists nothing and says "Extensions run in the Android, iOS and desktop apps." and "Sources
  run in the Android, iOS and desktop apps". Updated [extension](concepts/extension.md),
  [source](concepts/source.md) and the [concepts index](concepts/index.md).
* **Desktop sign-in**: the desktop app signs in to AniList with the web client ID in its
  own window, and the registered redirect is never loaded. Updated
  [tracker](concepts/tracker.md).
* **Extensions run in the desktop app too**: the desktop app (macOS) installs and runs
  extensions like Android does; iOS and the web app in a browser still list nothing and say
  "Extensions run in the Android and desktop apps." and "Sources run in the Android and
  desktop apps". Updated [extension](concepts/extension.md), [source](concepts/source.md)
  and the [concepts index](concepts/index.md).
* **Every installed source shows, in any language**: the source picker and sheet no longer
  keep only `all`, `en` and the device language; an extension installed in another language
  is listed too. Updated [source](concepts/source.md).
* **Picking a source is immediate, finding the manga is separate**: the pick is stored before
  the search, so a source with no `manga` yet is a pending (or failed) search that resumes on
  open and retries on refresh. Updated [chosen source](stores/source-matches.md).
* **Repos are keyed by their index address**: two v2 stores in one folder are two repos, and
  removing one keeps the other. Updated [extension repos](stores/extension-repos.md).
* **Open a source's website**: each extension row opens its source's site, and the Android
  manga detail opens the matched manga's page on its source. Updated
  [extension](concepts/extension.md) and [source](concepts/source.md).
* **Repos resolve the way Mihon does**: a repo can be added by its folder, `repo.json`,
  `index.min.json` or `index.pb`; the format is told by the first byte, a `repo.json` with
  `index_v2` leads to the v2 store, v2 stores are read in JSON or protobuf (gzip or not)
  and may keep their list at a separate address. Saved repos gained `indexUrl`, `legacy`
  and `extensionListUrl`; older ones read as legacy. Unspecified content warnings count as
  safe. Updated [extension](concepts/extension.md) and
  [extension repos store](stores/extension-repos.md).
* **Logos fill their tile**: the installed APK's icon is cut to its opaque body (no
  launcher padding, shadow or mask) and the tile's colour shows only behind the initials,
  so no colour frames a loaded logo. Updated [source](concepts/source.md).
* **What extensions can run is stated honestly**: library 1.4/1.6 extensions work as far
  as what they commonly use; rate limiting, the JavaScript engine and source-side image
  fetching are not provided yet. A source's `id` is its own, not its extension's. Updated
  [extension](concepts/extension.md) and [source](concepts/source.md).
* **Empty source lists say why**: the source sheet tells iOS and web that sources run on
  Android only, and Android with nothing installed to install an extension from the
  Extensions tab; the detail's "Pick a source" says the same on iOS and web. A source whose
  extension was uninstalled reads as no choice. Repos must be added over `https`. Updated
  [source](concepts/source.md), [chosen source](stores/source-matches.md) and
  [extension repos store](stores/extension-repos.md).
* **Every installed extension has a name**: an older APK without a name in its metadata
  goes by its app label, else its package, instead of breaking the Extensions tab.
  Updated [extension](concepts/extension.md).
* **Source logo**: a source's tile shows its logo instead of the initials when it has
  one (the installed APK's icon, else the repo's), falling back to the initials while it
  loads or if it fails. Updated [source](concepts/source.md).
* **No repository of its own**: the app ships with no extension repo; the store starts
  empty and the user adds each one by URL. With no repo and nothing installed the
  Extensions tab says so. Updated [extension repos store](stores/extension-repos.md) and
  [extension](concepts/extension.md).

## 2026-10-18

* **Chapters come from the source**: the detail lists the chapters of the manga matched
  in the chosen source, no longer eight mocked ones; the number is the source's or, when
  it gives none, read from the name, and a row with no number is never dimmed as read.
  Rewrote [chapter](concepts/chapter.md).
* **Picking a source matches the manga in it**: the source is searched by the manga's
  romaji then English title and only an exact title (or synonym) match is kept; no match
  is remembered as such. Old bare source ids are ignored. Updated
  [chosen source](stores/source-matches.md).
* **Sources are the installed extensions' own**: the source picker and sheet list the
  sources of installed extensions in `all`, `en` and the device language, no longer a
  mocked list. Updated [source](concepts/source.md).
* **Extension repos can be added and removed**: the Extensions tab has a Repositories
  screen where the user adds a repo by URL (accepting its signing key) or removes one;
  removing a repo does not uninstall what came from it. New
  [extension repos store](stores/extension-repos.md); updated
  [extension](concepts/extension.md).
* **Extensions are real**: the Extensions tab lists what the added repos offer, merged
  with what is installed on the device, and Install / Update / Uninstall act on the
  device (Android only; iOS and web install nothing). An unreachable repo is skipped
  with a toast. Updated [extension](concepts/extension.md) and
  [extensions store](stores/extensions.md).
* **Failed saves don't stick on screen**: a tracking field whose save fails goes back to
  what AniList still has, and a failed removal leaves the sheet open. Updated
  [SaveMangaTracking](operations/save-manga-tracking.md) and
  [DeleteMangaTracking](operations/delete-manga-tracking.md).
* **No score before the format is known**: while the viewer has no score format, the
  tracking sheet's score cell is disabled instead of running on a 10-point guess that
  saves on the wrong scale. The window is not always short: a failed viewer fetch keeps
  it open for the whole session. Updated [score format](concepts/score-format.md) and
  [viewer](concepts/viewer.md).
* **Retry only where it works**: the error toast's **Retry** now re-runs a failed query
  even when nothing on screen watches it, and is no longer offered for a failed
  mutation, where it did nothing. Updated [operations](operations/index.md).
* **Verification**: [Tracking rules](concepts/tracking-rules.md) and
  [List entry](concepts/list-entry.md) reviewed by a human; now human-reviewed.
* **Partial dates survive a save**: the tracking sheet now sends a start or finish
  date only when the user changed or cleared it, so a partial AniList date it reads
  as unset is left alone. Updated [fuzzy date](concepts/fuzzy-date.md) and
  [SaveMangaTracking](operations/save-manga-tracking.md).
* **Initialization**: Created the bundle from the code as of this date: the
  [overview](overview.md), 11 [concepts](concepts/), the 6 AniList
  [operations](operations/), 6 on-device [stores](stores/) and 2 [metrics](metrics/).
* **Known lossy save**: saving the tracking sheet erases a partial AniList date (year
  only, or year and month), because the form reads it as unset and sends a null
  triple. Documented in [fuzzy date](concepts/fuzzy-date.md), not fixed.
