---
type: GraphQL Mutation
title: SaveThreadComment
description: Post a comment on a thread, reply to a comment, or edit one of the viewer's own comments.
resource: ../../apps/expo/src/features/manga/graphql/thread-mutations.gql
tags: [manga, discussions, mutation]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-14T00:00:00Z }
---

Wraps AniList's `SaveThreadComment`.

| Variable | Sent as |
| --- | --- |
| `threadId` | The thread, for a new comment or reply |
| `parentCommentId` | The comment answered, for a reply |
| `id` | The comment edited, for an edit |
| `comment` | The text, AniList markdown, 1 to 12,000 characters |

- **Answers** with the saved comment (text, author, time, likes, link). A reply is shown
  under its parent at once; a comment on the thread joins the end of the list only when
  the last page is loaded, and comes with paging otherwise. The thread's comment count
  goes up by one.
- **Never queued**: sent only online. A send that fails keeps the draft in the field with
  "Not sent" and a Retry; it doesn't toast.
- Not offered on a locked thread or under a locked comment, nor signed out.
- One request of the 30 a minute; a 429 on reads never blocks it.
