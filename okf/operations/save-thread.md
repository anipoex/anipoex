---
type: GraphQL Mutation
title: SaveThread
description: Start a forum thread on a manga.
resource: ../../apps/expo/src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `SaveThread`, used only to create a thread (no `id`).

| Variable | Sent as |
| --- | --- |
| `title` | Trimmed, 6 to 120 characters |
| `body` | The opening post, AniList markdown, trimmed, 10 to 30,000 characters |
| `categories` | `[2]`, AniList's Manga forum |
| `mediaCategories` | `[the manga's id]`, which puts it in that manga's Discussions |

- **Categories**: AniList's schema doesn't mark either list required. A sample of the
  Manga forum's threads (2026-12-14) shows every manga thread carries category 2,
  "Manga", beside its manga in `mediaCategories`, so that's what is sent. The length
  limits are the ones AniList's schema states for `title` and `body`.
- **Answers** with the new thread as a Discussions row with its post. It goes first,
  after any pinned threads, in the manga's cached Latest and New lists and its sheet
  opens; Popular shows it on its next read. Closed while posting, the sheet doesn't
  open the thread.
- Offered from Discussions (its header and its empty state), signed in only; a link
  opened signed out says to sign in. Post stays off until both fields reach AniList's
  minimums, and says why.
- **Never queued or retried**: a retry could post it twice. Sent only online; a failure
  toasts and keeps the draft. One request of the 30 a minute.
