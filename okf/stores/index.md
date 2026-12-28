# On-device stores

Everything the app keeps on the device, one page each. Native persists to MMKV (the
token to the Keychain / Keystore via SecureStore); web persists to `localStorage` (the source chapters to
IndexedDB), and nothing persists during web's server render.

# Identity

* [Session](session.md) - The AniList token and the cached viewer; what sign-out clears.
* [MangaUpdates account](mangaupdates-account.md) - The MangaUpdates session token and username, on this device only.

# Data

* [Apollo cache](apollo-cache.md) - Every AniList response, persisted as one snapshot.
* [Downloads](downloads.md) - The chapters waiting to download, and the CBZ files that make a chapter readable offline.
* [Reading positions](reading-positions.md) - Per manga, the chapter being read and its page, until that chapter is read; synced.
* [Tracker links](tracker-links.md) - For each AniList manga, the series linked on other tracking sites; synced.
* [Pending entries](pending-progress.md) - Entry changes made offline or by a select-mode batch (progress, edits, removals, additions), sent to AniList later; never lower AniList's progress.
* [MangaUpdates sends](mangaupdates-sends.md) - Saves waiting to be sent to the user's MangaUpdates list.

# Preferences

* [Settings](settings.md) - Every setting in one table; the pages below are its sections.
* [Manga list view](manga-list-view.md) - Grid density and title position.
* [Theme](theme.md) - Theme family and light / dark / system preference.
* [Home layout](home-layout.md) - Which Home sections show and in what order; a preset or the user's own.
* [Reading stats](reading-stats.md) - The viewer's reads and top genres from AniList, for Home's streak card and the Stats screen.
* [Home fetched](home-fetched.md) - When each Home section last came from AniList; only stale ones are asked for again.
* [Search history](search-history.md) - The last 10 AniList searches submitted, suggested while typing.
* [Extension installs](extension-installs.md) - The extensions kept on every device; sync installs and removes them to match.
* [Extension repos](extension-repos.md) - The repos extensions are installed from; none until the user adds one.
* [Extension DNS](extension-dns.md) - The resolver extensions use; Cloudflare over HTTPS unless the user picks another.
* [Extension cookies](extension-cookies.md) - Cookies sites set for extensions, kept like a browser's; Cloudflare challenges solved on Android.

# Sources

* [Chosen source](source-matches.md) - The source picked for each manga.
* [Manual matches](manual-matches.md) - A manga's page on a source, picked by hand from a title search.
* [Source exclusions](source-exclusions.md) - Sources dropped from a manga's list, and why.
* [Source pins](source-pins.md) - Exclusions and inclusions the user decided by hand.
* [Source probes](source-probes.md) - What the last scan found for each source and manga.
* [Challenged sources](source-challenged.md) - Sources whose site has served a Cloudflare challenge.
* [Seen reach](seen-reach.md) - Per manga, the furthest chapter this device's scans have seen and its source; new-chapter notifications start past it.
* [Source chapters](source-chapters.md) - The last chapter list each manga's source answered with.
* [Season offsets](season-offsets.md) - A manga's prequels, and per source the chapters its page counts before this manga; synced.
* [Next seasons](next-seasons.md) - Sequels the user hid, and the ones this device noticed or asked a detail for.
* [Reader pages](reader-pages.md) - Page images as their source's client downloaded them; the newest 500.

# Sync

* [Local catalog](local-catalog.md) - The device's copy of the shared local catalog gist and how its last sync went.
* [Moved manga](moved-manga.md) - The moves this device has carried its own per-manga data for.
* [Sync stamps](sync-meta.md) - When each record of a synced store last changed; what syncs and how two copies settle.
* [Sync state](sync-state.md) - What this device last pushed, when it last synced, and when syncs run.
* [GitHub account](github-account.md) - The token, the GitHub user and the sync gist; how connecting works.
* [MangaUpdates series](mangaupdates-series.md) - What the device last read from MangaUpdates for each manga tracked from it.

# Moving to the native app

* [Copy for the native app](native-export.md) - The file with the user's data the native app reads when it replaces this one.

# In memory only

* [Extensions](extensions.md) - The extension list, rebuilt from the added repos and what is installed.
