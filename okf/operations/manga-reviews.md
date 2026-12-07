---
type: GraphQL Query
title: MangaReviews
description: One manga's reviews, most helpful first and 10 at a time, for the detail's Reviews tab past the 3 MangaDetail brings.
resource: ../../src/features/manga/graphql/manga-reviews.gql
tags: [manga, detail, reviews, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

```graphql
query MangaReviews($mediaId: Int!, $page: Int!) {
  Page(page: $page, perPage: 10) {
    pageInfo { currentPage hasNextPage }
    reviews(mediaId: $mediaId, sort: RATING_DESC) { ...MangaReview }
  }
}
```

- **Asks for** each review's summary, its author, the author's score out of 100, its
  helpful votes and its link: the same fields as the 3 [MangaDetail](manga-detail.md)
  brings, which the Reviews tab shows first at no cost.
- **Sent** only when the end of the Reviews tab comes into view and those 3 were a full
  set (fewer means there are no more), then one page more each time the end shows
  again, never two at once. Page 1 repeats the detail's 3; repeats are dropped.
- **A `Page` root**, not the manga's own `reviews`: the detail's 3 keep their place in
  the cache, and the pages gather under page 1, which a later visit reads without asking.
- **Ends** when `hasNextPage` is false. AniList still says there is more when the reviews
  fill the last page exactly, so that case costs one empty page.
- Silent: a failed page shows a retry at the end of the list instead of a toast.
- Scores at most 250 of AniList's 500 (sent aliased twice and accepted, 2026-12-07).
