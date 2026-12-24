---
type: REST Request
title: MangaUpdates series
description: One MangaUpdates series' details, and the rules every MangaUpdates request follows.
resource: ../../src/features/trackers/mangaupdates/mangaupdates.ts
tags: [mangaupdates, tracker]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-17T00:00:00Z }
---

`GET https://api.mangaupdates.com/v1/series/{id}`. Public: no account, no token.

- **Read as** title, other titles, cover (full and thumbnail), type (Manga, Manhwa,
  Novel…), year, genres, description (sent as HTML, kept as plain text), whether it is
  finished, its publishing status in MangaUpdates' own words, and its page's URL. The
  description's markdown emphasis (`**bold**`, `*italic*`) is dropped with the HTML.
- **Chapters** count only once the series is finished: a running series' latest chapter
  is not a total.

# Rules for every MangaUpdates request

From MangaUpdates' acceptable use policy:

- **Named**: every request says it comes from anipoex, with the repository's URL as
  the contact. Never a person's address.
- **Spaced**: at most one request every 600 ms from the app (search allows about 2 a
  second per client).
- **Backs off**: a `412` (its five seconds between updates), `429` or `503` holds every MangaUpdates request for `Retry-After`
  (at least 5 s) and tries once more; a second one, or a wait over a minute, fails as
  "busy".
- **Read only**: anipoex never writes to a MangaUpdates list. The only signed-in requests
  are the [account](../stores/mangaupdates-account.md)'s sign-in, profile and sign-out.
- **Not from a browser**: MangaUpdates refuses requests with a browser `Origin`, so the
  desktop app sends them from its main process.
