import { describe, expect, test } from "bun:test";
import { timeAgo } from "./time-ago";

describe("timeAgo", () => {
  const now = 1_000_000_000_000;
  const at = (secondsAgo: number) => now / 1000 - secondsAgo;

  test("under a minute is just now", () => {
    expect(timeAgo(at(30), now).short).toBe("just now");
  });

  test("minutes, hours, then days", () => {
    expect(timeAgo(at(5 * 60), now).short).toBe("5m ago");
    expect(timeAgo(at(3 * 3600), now).short).toBe("3h ago");
    expect(timeAgo(at(2 * 86400 + 10), now).short).toBe("2d ago");
  });

  test("weeks, months, then years", () => {
    const days = (n: number) => at(n * 86400 + 10);
    expect(timeAgo(days(7), now).short).toBe("1w ago");
    expect(timeAgo(days(29), now).short).toBe("4w ago");
    expect(timeAgo(days(30), now).short).toBe("1mo ago");
    expect(timeAgo(days(364), now).short).toBe("11mo ago");
    expect(timeAgo(days(1451), now).short).toBe("3y ago");
  });

  test("spoken says the unit in words", () => {
    expect(timeAgo(at(60), now).spoken).toBe("1 minute ago");
    expect(timeAgo(at(3 * 3600), now).spoken).toBe("3 hours ago");
    expect(timeAgo(at(7 * 86400 + 10), now).spoken).toBe("1 week ago");
    expect(timeAgo(at(1451 * 86400), now).spoken).toBe("3 years ago");
    expect(timeAgo(at(30), now).spoken).toBe("just now");
  });
});
