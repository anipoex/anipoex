import { expect, test } from "bun:test";
import { toReviews } from "./reviews";

const review = (id: number) => ({
  id,
  summary: "Good",
  score: 80,
  rating: 12,
  siteUrl: `https://example.com/review/${id}`,
  user: { id: 1, name: "user_a" },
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
