---
type: GraphQL Query
title: MangaReviews
description: One manga's reviews, most helpful first and 10 at a time, for the detail's Reviews tab past the 3 MangaDetail brings.
resource: ../../apps/expo/src/features/manga/graphql/manga-reviews.gql
tags: [manga, detail, reviews, community]
generated: { by: claude-code/claude-opus-5-5, at: 2026-12-07T00:00:00Z }
---

```graphql
query MangaReviews($mediaId: Int!, $page: Int!) {
  Media(id: $mediaId) {
    id
    reviews(page: $page, perPage: 10, sort: RATING_DESC) {
      pageInfo { currentPage hasNextPage }
      nodes { ...MangaReview }
    }
  }
}
```

- **Asks for** each review's summary, its author and the author's avatar, the author's
  score out of 100, its helpful votes and its link: the same fields as the 3 [MangaDetail](manga-detail.md)
  brings, which the Reviews tab shows first at no cost.
- **Sent** only when the end of the Reviews tab comes into view and those 3 were a full
  set (fewer means there are no more), then one page more each time the end shows
  again, never two at once. Page 1 repeats the detail's 3; repeats are dropped.
- **Paged on the manga**, so each manga keeps its own pages and where they end; `page`
  keeps them apart from the detail's 3. They gather under page 1, which a later visit
  reads without asking. Refreshing the detail after its Reviews tab has loaded asks for
  page 1 again, one request that replaces the pages held; before that it sends nothing.
  A reader at the end of the list still sees its end after that, so the next page, if
  there is one, follows right away: on web the list checks for its end once the shorter list is laid out,
  and on iOS and Android the footer at the end asks again.
- **Ends** when `hasNextPage` is false. AniList still says there is more when the reviews
  fill the last page exactly, so that case costs one empty page.
- Silent: a failed page shows a retry at the end of the list instead of a toast. A page
  the list asked for says so to a screen reader while Reviews shows; a failed refresh
  keeps the pages held and stays quiet.
- Scores at most 250 of AniList's 500 (sent aliased twice and accepted, 2026-12-07).

## The native apps' query

[`Reviews.graphql`](../../packages/shared/src/commonMain/graphql/Reviews.graphql) asks the same, after the same 3 from the detail.
Pages stay in memory while the manga is open, and past 5 in a minute the next one waits
for a Load more tap.
