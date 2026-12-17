# Concepts

Domain ideas and rules. Read these before the [operations](../operations/) and
[stores](../stores/): their field names assume this vocabulary.

# Identity

* [Tracker](tracker.md) - The service that holds the list (only AniList) and how the app signs in to it.
* [Viewer](viewer.md) - The signed-in AniList user as the app keeps it: id, name, avatar, score format.

# The list

* [Manga](manga.md) - An AniList media of type MANGA: titles, cover, genres, publication status, chapter total.
* [Local manga](local-manga.md) - A manga from the shared local catalog gist, not on AniList, and how its list data reads.
* [Manga key](manga-key.md) - The one name of a manga in every per-manga store and route: the AniList id, or `source:id`.
* [List entry](list-entry.md) - The user's row for one manga: status, progress, score, dates; created on first save.
* [List status](list-status.md) - The six places a manga can be filed, their labels, and the `?list=` param.
* [Custom list](custom-list.md) - A named group of manga already on the list, a label over the statuses; kept by position on AniList.
* [Tracking rules](tracking-rules.md) - The side effects a status or progress change applies, shown before or as they are saved.
* [Score format](score-format.md) - The viewer's scoring scale; scores are read and saved in it.
* [Community stats](community-stats.md) - AniList's weighted score, members and best rank, and the cover cards that show them.
* [Fuzzy date](fuzzy-date.md) - AniList's year/month/day dates, how the form reads them, and why a save leaves a partial one alone.

# Offline

* [Offline](offline.md) - When the app counts as offline, what that changes, and what waits until it is back.

# The app

* [App updates](app-updates.md) - The app's version, where newer ones come from, and when the Android app offers to install one.

# Reading (scaffolding)

* [Source](source.md) - A site chapters come from, from an installed extension in any language; each manga remembers one.
* [Source probe](source-probe.md) - What one scan learned about one source for one manga, and its five outcomes.
* [Source exclusion](source-exclusion.md) - Dropping a source for one manga: reasons, pins, retry/reset, and auto-exclusion after a scan.
* [Extension](extension.md) - A source as an installable, versioned package from an added repo. Android, iOS (sideload) and the desktop app (macOS).
* [Chapter](chapter.md) - A chapter row on the detail screen, read from the matched manga in the chosen source.
* [Continue reading](continue-reading.md) - Home's started mangas whose chosen source has chapters past their progress, newest release first.
