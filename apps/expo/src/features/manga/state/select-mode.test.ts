import { beforeEach, describe, expect, test } from "bun:test";
import type { MangaEntry } from "../utils/to-entries";
import {
  deselectAll,
  enterSelect,
  exitSelect,
  invertSelection,
  select$,
  selectAll,
  selectedEntries,
  showForSelect,
  toggleSelect,
} from "./select-mode";

const entry = (id: number) => ({ id }) as MangaEntry;
const list = [entry(1), entry(2), entry(3)];
const picked = () => selectedEntries().map(({ id }) => id);
const local = { ...entry(1), key: "local:1" } as MangaEntry;

beforeEach(() => {
  exitSelect();
  showForSelect(list, list);
});

describe("select mode", () => {
  test("enters with the pressed card, or none", () => {
    enterSelect("2");
    expect(select$.active.peek()).toBe(true);
    expect(picked()).toEqual([2]);
    exitSelect();
    enterSelect();
    expect(select$.count.peek()).toBe(0);
  });

  test("toggles a card", () => {
    enterSelect();
    toggleSelect("1");
    toggleSelect("3");
    toggleSelect("1");
    expect(picked()).toEqual([3]);
  });

  test("ignores a mark tapped after the mode ended", () => {
    enterSelect("1");
    exitSelect();
    toggleSelect("2");
    expect(select$.count.peek()).toBe(0);
  });

  test("Select all and Invert take what a filter shows, keeping hidden picks", () => {
    enterSelect("1");
    showForSelect(list, [entry(2), entry(3)]);
    selectAll();
    expect(picked()).toEqual([1, 2, 3]);
    toggleSelect("3");
    invertSelection();
    expect(picked()).toEqual([1, 3]);
    deselectAll();
    expect(select$.count.peek()).toBe(0);
    expect(select$.active.peek()).toBe(true);
  });

  test("a filter that hides every pick keeps select mode on", () => {
    enterSelect("1");
    showForSelect(list, [entry(2)]);
    expect(select$.active.peek()).toBe(true);
    expect(picked()).toEqual([1]);
  });

  test("drops picks that leave the list, and stays on while some remain", () => {
    enterSelect("1");
    toggleSelect("2");
    showForSelect([entry(2), entry(3)], [entry(2), entry(3)]);
    expect(select$.active.peek()).toBe(true);
    expect(picked()).toEqual([2]);
  });

  test("ends when every pick leaves the list", () => {
    enterSelect("1");
    showForSelect([entry(2), entry(3)], [entry(2), entry(3)]);
    expect(select$.active.peek()).toBe(false);
  });

  test("picks a local manga by its key, apart from an AniList id's number", () => {
    showForSelect([...list, local], [...list, local]);
    enterSelect();
    selectAll();
    expect(selectedEntries()).toEqual([...list, local]);
    toggleSelect("1");
    expect(selectedEntries()).toEqual([entry(2), entry(3), local]);
    invertSelection();
    expect(selectedEntries()).toEqual([entry(1)]);
  });
});
