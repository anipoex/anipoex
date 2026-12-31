---
type: GraphQL Mutation
title: SaveMangaTracking
description: Create or edit the viewer's list entry for a manga — status, progress, score and both dates in one call.
resource: ../../apps/expo/src/features/manga/graphql/manga-tracking.gql
tags: [tracking, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-10-18T00:00:00Z }
---

Wraps AniList's `SaveMediaListEntry`.

| Variable | Sent as |
|---|---|
| `id` | The entry id; omitted on the first save, which creates the entry. |
| `mediaId` | The manga's AniList id. Always sent. |
| `status` | The [list status](../concepts/list-status.md), or omitted. |
| `progress` | Chapters read. |
| `score` | In the viewer's [score format](../concepts/score-format.md). |
| `startedAt`, `completedAt` | [Fuzzy dates](../concepts/fuzzy-date.md), each only when the user changed it; a cleared one is the null triple, which erases. |
| `customLists` | The names of the [custom lists](../concepts/custom-list.md) holding it, only when the user changed them; it replaces the entry's lists. |

- Returns the entry's `MangaTracking` fields and its media in the list shape
  (`MangaMedia`); Apollo merges both by id. The media's `mediaListEntry` comes back
  null, so the app writes that link itself after every save.
- Nothing is refetched: the app files the entry under its status in the cached
  [MangaList](manga-list.md) and [MangaListCounts](manga-list-counts.md) results, first
  in its list, and takes it out of the others. A list not cached yet fetches it when opened.
  It moves between the cached custom lists by the `customLists` AniList returns.
- Sent from [Pending entries](../stores/pending-progress.md), where the change is kept until
  AniList answers. The entry and its lists show it at once.
- Success and failure each get a haptic; a refusal also toasts "Couldn't save your changes"
  and puts the field back to what AniList still has.
- `notes` is never sent, so AniList keeps it.
- **Add to Planning** (a cover's menu for a manga not on the list, and the Read next
  cards) creates the entry with `status: PLANNING`, `progress: 0` and `score: 0`. The card leaves as it is pressed;
  "Added to Planning" offers Undo for 10 s, which deletes the new entry
  ([DeleteMangaTracking](delete-manga-tracking.md)). Offline it is queued like any edit,
  and Undo then drops it from the queue, so nothing is sent. A failure toasts as any save
  does and the card comes back.

## In the native apps

The same call
([`Tracking.graphql`](../../packages/shared/src/commonMain/graphql/Tracking.graphql)),
with these differences:

- Every variable but `mediaId` is sent only when it changed.
- The sheet has one page per field, and its OK saves that field at once. Status and
  progress say what else changes with them
  ([tracking rules](../concepts/tracking-rules.md)) before they are saved.
- An entry added with any field but the status is saved as Reading.
- A refusal is said inside the sheet while it is open.
- Select mode sends one save per manga, one after another. Refusals are said once at the
  end, with how many, and wait in Settings.
- *Add to Planning* is in the menu of the search's cards, which stay where they are. Undo does
  nothing once the entry has changed again.
- An entry created or deleted makes the app ask for the
  [library](manga-list.md) again.
