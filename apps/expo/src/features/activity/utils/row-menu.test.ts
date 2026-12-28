import { describe, expect, mock, test } from "bun:test";
import type { MenuAction, MenuItem } from "@/components/ui/menu";

// The registry requires native assets; the menu only needs a name per icon.
mock.module("@/components/ui/icon", () => ({
  Icons: new Proxy({}, { get: (_, name) => String(name) }),
}));
const RETRY = { label: "Retry", icon: "refresh", onPress() {} } as never;
const discard = () => {};
const { unsentMenu } = await import("./row-menu");

const labels = (items: MenuItem[]) =>
  items.map((i) => ("label" in i ? i.label : ""));
const destructive = (items: MenuItem[]) =>
  labels(items.filter((i) => (i as MenuAction).destructive));

describe("unsent progress's menu", () => {
  test("Retry, and Discard confirmed in a dialog", () => {
    const items = unsentMenu(RETRY, discard) as MenuAction[];
    expect(labels(items)).toEqual(["Retry", "Discard"]);
    expect(destructive(items)).toEqual(["Discard"]);
    expect(items[1].dialogConfig).toEqual({
      title: "Discard this progress?",
      confirmLabel: "Discard",
    });
    const own = unsentMenu(RETRY, discard, true) as MenuAction[];
    expect(own[1].onPress).toBe(discard);
    expect(own[1].dialogConfig).toBeUndefined();
  });
});
