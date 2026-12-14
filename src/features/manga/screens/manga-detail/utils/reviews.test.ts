import { expect, test } from "bun:test";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { of } from "rxjs";
import {
  MangaReviewsDocument,
  type MangaReviewsQuery,
} from "@/features/manga/graphql/manga-reviews.generated";
import { mergeReviewPage, refreshReviews, toReviews } from "./reviews";

const review = (id: number) => ({
  __typename: "Review" as const,
  id,
  summary: "Good",
  score: 80,
  rating: 12,
  siteUrl: `https://example.com/review/${id}`,
  user: {
    __typename: "User" as const,
    id: 1,
    name: "user_a",
    avatar: {
      __typename: "UserAvatar" as const,
      medium: "https://example.com/a.png",
    },
  },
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
  expect(reviews[0]?.avatar).toBe("https://example.com/a.png");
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
});

test("a refresh replaces an open tab's pages with page 1, and asks nothing else", async () => {
  const asked: { mediaId: number; page: number }[] = [];
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink((operation) => {
      const vars = operation.variables as { mediaId: number; page: number };
      asked.push(vars);
      const ids = vars.page === 1 ? [1, 2] : [3, 4];
      return of({ data: page(vars.mediaId, ids, vars.page === 1) });
    }),
  });
  // Held as the Reviews tab holds it; results reach it a tick after a fetch.
  const query = client.watchQuery({
    query: MangaReviewsDocument,
    variables: { mediaId: 1, page: 1 },
  });
  let ids: (number | undefined)[] | undefined;
  const held = query.subscribe(({ data }) => {
    ids = data?.Media?.reviews?.nodes?.map((node) => node?.id);
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  await settle();
  await query.fetchMore({
    variables: { page: 2 },
    updateQuery: mergeReviewPage,
  });
  await settle();
  expect(ids).toEqual([1, 2, 3, 4]);

  await refreshReviews(client, 1);
  await refreshReviews(client, 2);
  await settle();
  expect(ids).toEqual([1, 2]);
  expect(asked.map((v) => `${v.mediaId}:${v.page}`)).toEqual([
    "1:1",
    "1:2",
    "1:1",
  ]);
  held.unsubscribe();
});
