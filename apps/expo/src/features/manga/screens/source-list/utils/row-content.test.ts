import { describe, expect, it, mock } from "bun:test";

// The registry requires native assets; the badges only need a name per icon.
mock.module("@/components/ui/icon", () => ({
  Icons: new Proxy({}, { get: (_, name) => String(name) }),
}));

const {
  excludedBy,
  excludedMenuItems,
  excludeReasons,
  rowLabel,
  statusBadges,
  statusDetail,
} = await import("./row-content");

describe("row content", () => {
  it("splits chapter and age, each when present", () => {
    expect(
      statusDetail({ label: "+11", color: "success", chapter: 374, age: "2h" }),
    ).toEqual({ chapter: "c.374", parts: ["2h"], pieces: ["·\u00a02h"] });
    expect(
      statusDetail({
        label: "+234",
        color: "warning",
        chapter: 597,
        suspicious: true,
        age: "3d",
      }).chapter,
    ).toBe("c.597?");
    expect(
      statusDetail({ label: "error", color: "destructive", age: "10m" }),
    ).toEqual({ chapter: "", parts: ["10m"], pieces: ["10m"] });
    expect(statusDetail({ label: "not scanned", color: "secondary" })).toEqual({
      chapter: "",
      parts: [],
      pieces: [],
    });
    expect(
      statusDetail({ label: "+0", color: "warning", chapter: 0, age: "1d" })
        .chapter,
    ).toBe("c.0");
  });

  it("leaves a counted probe's offset to the sheet's header", () => {
    const status = { label: "+2", color: "success", chapter: 21 } as const;
    expect(statusDetail({ ...status, age: "2h" }, { earlier: false })).toEqual({
      chapter: "c.21",
      parts: ["2h"],
      pieces: ["·\u00a02h"],
    });
    // Not counted (not scanned, or counted with another offset): no offset.
    expect(
      statusDetail({ label: "not scanned", color: "secondary" }).pieces,
    ).toEqual([]);
  });

  it("says a page holds only earlier seasons, with no chapter", () => {
    const status = { label: "+0", color: "warning", chapter: 0 } as const;
    expect(statusDetail({ ...status, age: "2m" }, { earlier: true })).toEqual({
      chapter: "",
      parts: ["2m", "only earlier seasons"],
      pieces: ["2m", "·\u00a0only\u00a0earlier\u00a0seasons"],
    });
  });

  it("speaks a row's parts in words, without the dots between them", () => {
    const detail = statusDetail(
      { label: "+21", color: "success", chapter: 21, age: "4h" },
      { earlier: false },
    );
    const badges = statusBadges({ label: "+21", color: "success" }, false, 0);
    expect(rowLabel("Source A", "en", false, badges, detail)).toBe(
      "Source A, EN, 21 new, chapter 21, 4 hours ago",
    );
    expect(rowLabel("Source A", "en", true, badges, detail)).toBe(
      "Source A, EN, Cloudflare check, 21 new, chapter 21, 4 hours ago",
    );
    const behind = statusDetail({
      label: "-3",
      color: "warning",
      chapter: 9,
      suspicious: true,
      age: "1d",
    });
    const saved = statusBadges({ label: "-3", color: "warning" }, false, 2);
    expect(rowLabel("Source A", undefined, false, saved, behind)).toBe(
      "Source A, 2 downloaded, 3 behind, chapter 9, numbers in doubt, 1 day ago",
    );
    const fresh = statusDetail({
      label: "error",
      color: "destructive",
      age: "now",
    });
    expect(rowLabel("Source A", undefined, false, [], fresh)).toBe(
      "Source A, just now",
    );
  });

  it("puts bad-numbering first when suspicious", () => {
    expect(excludeReasons(false)).toEqual([
      "outdated",
      "bad-numbering",
      "not-matched",
      "error-found",
      "other",
    ]);
    expect(excludeReasons(true)).toEqual([
      "bad-numbering",
      "outdated",
      "not-matched",
      "error-found",
      "other",
    ]);
  });

  it("labels who excluded", () => {
    expect(excludedBy(false)).toBe("auto");
    expect(excludedBy(true)).toBe("you");
  });

  it("offers retry only while an exclusion is automatic", () => {
    const actions = {
      retryAuto: () => {},
      resetAll: () => {},
      searchIn: () => {},
    };
    const labels = (pinned: boolean[], busy = false, searching = false) =>
      excludedMenuItems(
        pinned.map((p, i) => ({ pinned: p, source: { id: `s${i}` } })),
        busy,
        searching,
        actions,
      ).map((item) => `${item.label}${item.disabled ? " (off)" : ""}`);

    expect(labels([true, false])).toEqual([
      "Search titles",
      "Retry auto-excluded",
      "Reset all",
    ]);
    expect(labels([true], false, true)).toEqual([
      "Stop searching",
      "Reset all",
    ]);
    expect(labels([false], true)).toEqual([
      "Search titles",
      "Retry auto-excluded (off)",
      "Reset all (off)",
    ]);
  });

  it("joins downloads to a count, never to a word", () => {
    const labels = (badges: ReturnType<typeof statusBadges>) =>
      badges.map((b) => b.segments.map((s) => s.label));
    const count = { label: "+12", color: "success" } as const;
    expect(labels(statusBadges(count, false, 4))).toEqual([["4", "+12"]]);
    expect(labels(statusBadges({ ...count, label: "-3" }, false, 4))).toEqual([
      ["4", "-3"],
    ]);
    expect(labels(statusBadges(count, false, 0))).toEqual([["+12"]]);
    expect(labels(statusBadges(count, true, 4))).toEqual([
      ["scanning…"],
      ["4"],
    ]);
    expect(
      labels(statusBadges({ label: "no match", color: "warning" }, false, 9)),
    ).toEqual([["no match"], ["9"]]);
  });
});
