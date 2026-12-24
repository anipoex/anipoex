---
type: Domain Concept
title: Viewer
description: The signed-in AniList user as the app keeps it — id, name, avatar, score format and title language — fetched by the Viewer query.
tags: [auth, anilist, user]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

The **viewer** is the signed-in user, normalized to the app's `User`:

| Field | Meaning |
|---|---|
| `id` | AniList user id. Every list query is scoped to it (`userId`). |
| `name` | Display name ("Hi, <name>" in Settings). |
| `avatarUrl` | `avatar.large`, or null. |
| `scoreFormat` | The user's [score format](score-format.md). **Null until fetched.** |
| `titleLanguage` | The title AniList shows the user: romaji (AniList's default), English or native, each plain or stylised. Missing until fetched. |

Loaded by the [Viewer](../operations/viewer.md) query right after sign-in and persisted
in the [session](../stores/session.md), so later launches have it without a request.

# Backfill

A viewer persisted before `scoreFormat` or `titleLanguage` existed lacks it, and one whose load failed at
sign-in (offline, AniList down) is missing. On launch, if there is a token and
either is missing, the viewer is fetched again in the background; a complete one isn't, so
a setting changed on AniList is read at the next sign-in. Without `scoreFormat` the score
can't be edited ([score format](score-format.md)). A failed fetch is tried again when the
connection comes back ([offline](offline.md)). A load that ends after a sign-out, or
after a sign-in to another account, is dropped. With no viewer at all, Home can't ask
for its sections: it shows "Couldn't reach AniList" with Try again, which loads the
viewer, and Home fills once it lands. When AniList turns the token down (a 400 or 401),
trying again can't help: Home shows "Couldn't load your AniList profile" with Sign in
again, which signs out, and a reconnect doesn't ask again; a new launch does. Any other
failure (a block page, a reply that isn't AniList's) keeps Try again.
