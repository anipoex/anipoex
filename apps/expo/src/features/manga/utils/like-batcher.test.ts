import { describe, expect, it } from "bun:test";
import { type LikeState, likeBatcher } from "./like-batcher";

const settle = () => Bun.sleep(20);

function setup(answer: (sent: number) => Promise<LikeState>) {
  const shown: LikeState[] = [];
  const failures: unknown[] = [];
  let sent = 0;
  const likes = likeBatcher({
    delay: 5,
    send: () => answer(++sent),
    show: (_, state) => shown.push(state),
    failed: (_, error) => failures.push(error),
  });
  return { likes, shown, failures, sent: () => sent };
}

describe("likeBatcher", () => {
  it("shows a tap at once and sends it after the pause", async () => {
    const t = setup(async () => ({ liked: true, count: 4 }));
    t.likes.tap("c:1", { liked: false, count: 3 });
    expect(t.shown).toEqual([{ liked: true, count: 4 }]);
    expect(t.sent()).toBe(0);
    await settle();
    expect(t.sent()).toBe(1);
    expect(t.shown.at(-1)).toEqual({ liked: true, count: 4 });
  });

  it("sends nothing for an even number of taps", async () => {
    const t = setup(async () => ({ liked: true, count: 4 }));
    t.likes.tap("c:1", { liked: false, count: 3 });
    t.likes.tap("c:1", { liked: true, count: 4 });
    expect(t.shown.at(-1)).toEqual({ liked: false, count: 3 });
    await settle();
    expect(t.sent()).toBe(0);
  });

  it("puts back what AniList said when the send fails", async () => {
    const t = setup(async () => {
      throw new Error("429");
    });
    t.likes.tap("c:1", { liked: true, count: 9 });
    expect(t.shown.at(-1)).toEqual({ liked: false, count: 8 });
    await settle();
    expect(t.shown.at(-1)).toEqual({ liked: true, count: 9 });
    expect(t.failures).toHaveLength(1);
  });

  it("sends again when taps while it flew changed the wish", async () => {
    let release = () => {};
    const t = setup((n) =>
      n === 1
        ? new Promise((resolve) => {
            release = () => resolve({ liked: true, count: 1 });
          })
        : Promise.resolve({ liked: false, count: 0 }),
    );
    t.likes.tap("c:1", { liked: false, count: 0 });
    await settle();
    expect(t.sent()).toBe(1);
    t.likes.tap("c:1", { liked: true, count: 1 });
    release();
    await settle();
    expect(t.sent()).toBe(2);
    expect(t.shown.at(-1)).toEqual({ liked: false, count: 0 });
  });

  it("keeps likes of different comments apart", async () => {
    const t = setup(async () => ({ liked: true, count: 1 }));
    t.likes.tap("c:1", { liked: false, count: 0 });
    t.likes.tap("c:2", { liked: false, count: 0 });
    await settle();
    expect(t.sent()).toBe(2);
  });
});
