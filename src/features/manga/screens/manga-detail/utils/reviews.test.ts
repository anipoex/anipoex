import { expect, test } from "bun:test";
import { InMemoryCache } from "@apollo/client";
import {
  MangaReviewsDocument,
  type MangaReviewsQuery,
} from "@/features/manga/graphql/manga-reviews.generated";
import { dropReviewPages, toReviews } from "./reviews";

const review = (id: number) => ({
  __typename: "Review" as const,
  id,
  summary: "Good",
  score: 80,
  rating: 12,
  siteUrl: `https://example.com/review/${id}`,
  user: { __typename: "User" as const, id: 1, name: "user_a" },
});

const page = (
  mediaId: number,
  ids: number[],
  hasNextPage: boolean,
): MangaReviewsQuery => ({
  Media: {
    __typename: "Media",
    id: mediaId,
    reviews: {
      __typename: "ReviewConnection",
      pageInfo: { __typename: "PageInfo", currentPage: 1, hasNextPage },
      nodes: ids.map(review),
    },
  },
});

test("reviews need a link and show once", () => {
  const reviews = toReviews([
    review(9),
    { id: 10, siteUrl: null },
    null,
    review(11),
    review(9),
  ]);
  expect(reviews.map((r) => r.id)).toEqual([9, 11]);
  expect(reviews[0]?.spoken).toBe(
    "Good. By user_a, scored 80 out of 100, 12 found it helpful",
  );
  expect(toReviews([{ ...review(1), summary: "Great! " }])[0]?.spoken).toBe(
    "Great! By user_a, scored 80 out of 100, 12 found it helpful",
  );
});

test("a review without a score leaves it out", () => {
  const [unscored] = toReviews([{ ...review(1), score: null }]);
  expect(unscored?.score).toBeUndefined();
  expect(unscored?.spoken).toBe("Good. By user_a, 12 found it helpful");
});

test("each manga keeps its own pages, kept as the same rows", () => {
  const cache = new InMemoryCache();
  const read = (mediaId: number) =>
    cache.readQuery({
      query: MangaReviewsDocument,
      variables: { mediaId, page: 1 },
    })?.Media?.reviews;
  const write = (data: MangaReviewsQuery) =>
    cache.writeQuery({
      query: MangaReviewsDocument,
      variables: { mediaId: data.Media?.id ?? 0, page: 1 },
      data,
    });
  write(page(1, [1, 2], true));
  write(page(2, [3], false));
  expect(read(1)?.pageInfo?.hasNextPage).toBe(true);
  expect(read(2)?.pageInfo?.hasNextPage).toBe(false);

  const before = toReviews(read(1)?.nodes ?? []);
  write(page(1, [1, 2, 4], false));
  const after = toReviews(read(1)?.nodes ?? []);
  expect(after[0]).toBe(before[0] as (typeof after)[0]);
  expect(after.map((r) => r.id)).toEqual([1, 2, 4]);

  dropReviewPages(cache, 1);
  expect(read(1)).toBeUndefined();
  expect(read(2)?.nodes).toHaveLength(1);
});
