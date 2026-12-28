# AniList operations

Every GraphQL operation the app sends to AniList, one page each. Documents live in
`apps/expo/src/**/*.gql` and are typed by codegen against AniList's live schema. Shared rules for
all of them:

- Sent with the session token as `Authorization: Bearer`.
- One retry, then a toast with the operation's own message, unless the call is marked
  `silent`. A failed query's toast offers **Retry**, which runs the same query again; a
  failed mutation's does not: the user redoes the change instead.
- Results land in the [Apollo cache](../stores/apollo-cache.md), which is persisted.

# Queries

* [Viewer](viewer.md) - The signed-in user and their score format.
* [MangaList](manga-list.md) - One list status of the viewer's manga, or the whole collection for a custom list, as cards.
* [MangaListCounts](manga-list-counts.md) - Entry ids per list, to count each status.
* [MangaDetail](manga-detail.md) - One manga with its detail fields and full list entry, and the recommendations Read next suggests from.
* [MangaReviews](manga-reviews.md) - One manga's reviews, most helpful first, a page at a time past the detail's 3.
* [Prequels](prequels.md) - A prequel's relations, to follow a sequel's prequels past the nearest.
* [HomeSections](home-sections.md) - Every visible Home section in one request.
* [MangaSearch](manga-search.md) - One page of AniList manga matching a submitted search.
* [MangaReadDates](manga-read-dates.md) - The viewer's list activity for one manga, to date a late Completed.
* [MangaHistory](manga-history.md) - The viewer's list activity, a page at a time, for every manga or one.
* [ReadingActivity](reading-activity.md) - The viewer's manga list activity since a date, for the reading streak and the Stats screen's week and month figures.
* [ReadingGenres](reading-genres.md) - The viewer's five genres with the most chapters read, all time.
* [MangaThreads](manga-threads.md) - One manga's forum threads, 20 a page, with their opening posts.
* [Thread](thread.md) - One thread with its opening post, for a link with no row cached.
* [ForumReplies](thread-comments.md) - One thread's comments, oldest first, with their reply trees.

# Mutations

* [SaveMangaTracking](save-manga-tracking.md) - Create or edit the viewer's list entry for a manga.
* [DeleteMangaTracking](delete-manga-tracking.md) - Remove a list entry.
* [UpdateMangaCustomLists](update-manga-custom-lists.md) - Replace the custom list names, to make or delete one.
* [SaveThreadComment](save-thread-comment.md) - Post a comment on a thread, reply to one, or edit your own.
* [SaveThread](save-thread.md) - Start a thread on a manga.
* [DeleteThread](delete-thread.md) - Delete one of your own threads.
* [DeleteThreadComment](delete-thread-comment.md) - Delete one of your own thread comments.
* [ToggleLike](toggle-like.md) - Flip your like on a thread's post or a comment.
* [ToggleThreadSubscription](toggle-thread-subscription.md) - Subscribe to a thread, or unsubscribe.

# MangaUpdates requests

* [MangaUpdates series search](mangaupdates-search.md) - Series by title, for manga AniList lacks.
* [MangaUpdates list](mangaupdates-list.md) - One series on the user's MangaUpdates lists: read, add, change, remove, rate.
* [MangaUpdates series](mangaupdates-series.md) - One series' details, and the rules every MangaUpdates request follows.
