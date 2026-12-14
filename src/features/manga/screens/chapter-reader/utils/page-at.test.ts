import { describe, expect, it } from "bun:test";
import { pageAt } from "./page-at";

// Pages 100 tall, one after another.
const at = (scroll: number, count = 5) =>
  pageAt(
    scroll,
    count,
    (i) => i * 100,
    () => 100,
  );

describe("pageAt", () => {
  it("is page 1 at the top", () => {
    expect(at(0)).toEqual({ page: 1, offset: 0 });
  });

  it("names the page under the top edge and how far into it", () => {
    expect(at(250)).toEqual({ page: 3, offset: 0.5 });
  });

  it("rounds the offset to two decimals", () => {
    expect(at(133.333)).toEqual({ page: 2, offset: 0.33 });
  });

  it("reads pages not yet measured from their estimated positions", () => {
    // Opened at page 4: pages 1–3 were never drawn, so their sizes are unknown.
    const known = (i: number) => (i >= 3 ? 100 : undefined);
    expect(pageAt(350, 5, (i) => i * 100, known)).toEqual({
      page: 4,
      offset: 0.5,
    });
  });

  it("gives no offset into an unmeasured last page", () => {
    const known = (i: number) => (i < 4 ? 100 : undefined);
    expect(pageAt(450, 5, (i) => i * 100, known)).toEqual({
      page: 5,
      offset: 0,
    });
  });

  it("reads a one-page chapter, measured or not", () => {
    const top = () => 0;
    expect(pageAt(50, 1, top, () => 100)).toEqual({ page: 1, offset: 0.5 });
    expect(pageAt(50, 1, top, () => undefined)).toEqual({ page: 1, offset: 0 });
  });

  it("stops at the last page the list has placed", () => {
    // Positions past the list's window aren't filled in yet.
    const placed = (i: number) => (i < 3 ? i * 100 : undefined);
    const none = () => undefined;
    expect(pageAt(250, 5, placed, () => 100)).toEqual({ page: 3, offset: 0 });
    expect(pageAt(50, 5, none, none)).toEqual({ page: 1, offset: 0 });
  });

  it("stays on the last page past the end", () => {
    expect(at(900)).toEqual({ page: 5, offset: 0.99 });
  });
});
