import { describe, expect, test } from "bun:test";
import { ScoreFormat } from "@/graphql/types.generated";
import { becauseLabel, cardLabel } from "./read-next-card";

describe("becauseLabel", () => {
  const pick = { id: 1, weight: 1, title: "Title A" };

  test("quotes the user's score in their format", () => {
    expect(
      becauseLabel({ ...pick, score: 8.5 }, 12, ScoreFormat.Point_10Decimal),
    ).toBe("You gave Title A an 8.5 · 12 agree");
  });

  test("says a or an as the number sounds", () => {
    const gave = (score: number) =>
      becauseLabel({ ...pick, score }, 1, ScoreFormat.Point_100);
    expect([9, 11, 18, 80, 100, 110].map(gave)).toEqual(
      ["a 9", "an 11", "an 18", "an 80", "a 100", "a 110"].map(
        (s) => `You gave Title A ${s} · 1 agree`,
      ),
    );
  });

  test("falls back to having read it", () => {
    expect(becauseLabel({ ...pick, score: 0 }, 3, ScoreFormat.Point_10)).toBe(
      "Because you read Title A · 3 agree",
    );
  });
});

describe("cardLabel", () => {
  test("reads every value it has, the why last", () => {
    expect(
      cardLabel("Title B", {
        why: "Because you read Title A · 3 agree",
        score: 81,
        members: "12k members",
      }),
    ).toBe(
      "Title B, score 81 percent, 12k members, Because you read Title A · 3 agree",
    );
  });
});
