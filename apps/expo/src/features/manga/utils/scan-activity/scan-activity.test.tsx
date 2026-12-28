import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mangaKey } from "../manga-key";

const opened: { label: string; dismiss: ReturnType<typeof mock> }[] = [];
const success = mock((_label: string) => {});
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(() => {}, {
    success,
    progress: (label: string) => {
      const live = { label, dismiss: mock(() => {}) };
      opened.push(live);
      return { ...live, update() {}, done() {} };
    },
  }),
}));
const ScanCard = () => null;
mock.module("../../components/scan-card", () => ({ ScanCard }));
// A plain browser: another file's desktop mock has no Dock bar.
mock.module("@/utils/desktop", () => ({ desktop: undefined }));

const { shownPath$ } = await import("../../state/scan-views");
const { startScanActivity } = await import("./scan-activity");

const realDocument = globalThis.document;
globalThis.document = { hasFocus: () => true } as Document;
afterAll(() => {
  globalThis.document = realDocument;
  shownPath$.set("");
});

const start = (id: number, source?: { id: string; name: string }) =>
  startScanActivity({
    key: mangaKey("anilist", id),
    name: "Example",
    total: 1,
    source,
    sources: [
      { id: "source-1", name: "Source A", initials: "SA", state: "pending" },
    ],
  });
const shown = () => opened.filter((t) => !t.dismiss.mock.calls.length);

beforeEach(() => {
  opened.length = 0;
  success.mockClear();
  shownPath$.set("/manga");
});

describe("a Scan all's toast", () => {
  test("hides under its source list and comes back when it closes", () => {
    const scan = start(9101);
    expect(shown()).toHaveLength(1);
    shownPath$.set("/manga/anilist/9101/sources");
    expect(shown()).toHaveLength(0);
    shownPath$.set("/manga/anilist/9101");
    expect(shown()).toHaveLength(1);
    scan.end(0);
  });

  test("stays under another manga's source list", () => {
    const scan = start(9102);
    shownPath$.set("/manga/anilist/9109/sources");
    expect(shown()).toHaveLength(1);
    scan.end(0);
  });

  test("ends on its outcome only when it was showing", () => {
    start(9103).end(1);
    expect(success).toHaveBeenCalledTimes(1);
    expect(shown()).toHaveLength(0);

    const covered = start(9104);
    shownPath$.set("/activity");
    covered.end(1);
    shownPath$.set("/manga");
    expect(success).toHaveBeenCalledTimes(1);
    expect(shown()).toHaveLength(0);
  });

  test("a rescan of one source gets none", () => {
    const scan = start(9105, { id: "source-1", name: "Source A" });
    expect(opened).toHaveLength(0);
    scan.end(0);
  });
});
