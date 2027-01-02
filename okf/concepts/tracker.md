---
type: Domain Concept
title: Tracker (AniList)
description: The service that holds the user's list; AniList is the only one, signed in to with an OAuth implicit grant.
tags: [auth, anilist, tracker]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

A **tracker** is the service that owns the user's list. The `Tracker` contract has two
calls, `authorize()` and `fetchViewer()`, so a second provider could be added without
touching callers; today `id` can only be `"anilist"`.

# Tracking sites

AniList holds the list. Other tracking sites are read for what AniList lacks:
[MangaUpdates](../operations/mangaupdates-series.md) finds manga AniList doesn't have.
Each site has one definition with its API address, website and request limits, which
every request and link to it reads, so adding a site is one more definition.

A manga tracked from another site lives in the [local catalog](../stores/local-catalog.md)'s
progress file under `<site>:<id>`, with the ids it has elsewhere in `trackers`
(`anilist` once a match is confirmed). AniList stays the base: adding one first checks
whether AniList has it.

# Signing in

- **Implicit grant, not code grant.** AniList's code grant needs `client_secret` at the
  exchange and has no PKCE, so on a device the only safe option is implicit: the
  token arrives in the redirect URL's fragment (`#access_token=…`).
- **The token is a one-year credential with no scopes.** There is no refresh token;
  when it expires the user signs in again.
- **Two AniList client IDs**, because AniList allows one redirect URL per registered
  app: native redirects to `anipoex://auth`, web to `<origin>/auth`. AniList matches
  the redirect exactly, so web must run on the origin registered for its ID.
- **The desktop app signs in with the web client ID**, in a window of its own: the
  sign-in ends at the first redirect carrying the token or the error, which is read from
  its URL and never loaded, so the desktop app needs no origin of its own registered.
- **Cancelling is not an error**: `authorize()` resolves `null`.
- After the token, `fetchViewer()` loads the [viewer](viewer.md). Both end up in the
  [session](../stores/session.md).

# MangaUpdates account

A second, optional sign-in ([account](../stores/mangaupdates-account.md)). MangaUpdates
has no browser sign-in: the username and password are sent once to its API, which
answers a session token. Only the token is kept.

# Access

Every route except `/sign-in` is guarded by the presence of a token; with one,
`/sign-in` redirects home. Every request carries it as `Authorization: Bearer`.

# Signing out

Clears the [session](../stores/session.md) and the [Apollo cache](../stores/apollo-cache.md),
memory and disk. A failure in either is toasted, not swallowed. It signs out of
MangaUpdates too, so the next AniList account can't write to this person's list there.

In the native apps, a session AniList ends by itself leaves the MangaUpdates one for when the
same person comes back; another AniList account signing in ends it.
