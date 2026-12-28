import { afterAll, expect, mock, test } from "bun:test";

const toasts: string[] = [];
mock.module("@/components/ui/toast", () => ({
  toast: (message: string) => toasts.push(message),
}));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable() {
      return {};
    }
    set() {}
    deleteTable() {}
    getMetadata() {
      return {};
    }
    setMetadata() {}
    deleteMetadata() {}
  },
}));

const { downloaded$ } = await import("@/features/downloads");
const { confirmDeletes } = await import("./confirm-deletes");

afterAll(() => downloaded$.set({}));

test("a card's delete takes every source's downloads, once confirmed", () => {
  downloaded$.set({
    "1/source-1": { a: "local" },
    "1/source-2": { b: "local", c: "cloud" },
    "2/source-1": { d: "local" },
  });
  const removed: unknown[][] = [];
  let run = () => {};
  confirmDeletes(
    [1],
    (dialog, onConfirm) => {
      expect(dialog.title).toBe("Delete 3 chapters from 1 manga?");
      run = onConfirm;
    },
    async (...args) => {
      removed.push(args);
    },
  );
  expect(removed).toEqual([]);
  run();
  expect(removed).toEqual([
    ["1", "source-1", ["a"]],
    ["1", "source-2", ["b", "c"]],
  ]);
});

test("nothing downloaded says so instead of asking", () => {
  confirmDeletes([3], () => {
    throw new Error("asked");
  });
  expect(toasts).toEqual(["No downloads here"]);
});
