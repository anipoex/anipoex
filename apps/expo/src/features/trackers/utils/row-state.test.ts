import { expect, test } from "bun:test";
import { differs, type RowFacts, rowState } from "./row-state";

const NOW = 1_000_000_000;
const facts: RowFacts = {
  site: "Example",
  tracked: true,
  linked: true,
  user: true,
  token: true,
  canReach: true,
  waiting: false,
};
const text = (over: Partial<RowFacts>) =>
  rowState({ ...facts, ...over }, NOW)?.text;

test("each state shows its text", () => {
  expect(text({ linked: false })).toBe("Not linked");
  expect(text({})).toBe("Linked");
  expect(text({ waiting: true, sentAt: NOW })).toBe("Waiting to send");
  expect(text({ waiting: true, sending: true })).toBe("Sending…");
  expect(text({ token: false, sending: true })).toBe("Sign in again");
  expect(text({ sentAt: NOW - 120_000 })).toBe("Sent 2m ago");
  expect(text({ waiting: true, error: "MangaUpdates answered 400" })).toBe(
    "Not sent: MangaUpdates answered 400",
  );
  expect(text({ waiting: true, error: differs("Example") })).toBe(
    differs("Example"),
  );
  expect(text({ token: false, waiting: true })).toBe("Sign in again");
  expect(text({ user: false, token: false })).toBe(
    "Not signed in on this device",
  );
});

test("a screen reader hears the time in words", () => {
  expect(rowState({ ...facts, sending: true }, NOW)?.spoken).toBe("sending");
  expect(rowState({ ...facts, sentAt: NOW - 120_000 }, NOW)?.spoken).toBe(
    "Sent 2 minutes ago",
  );
});

test("without a link the row needs a listed manga and an account", () => {
  const unlinked = { ...facts, linked: false };
  expect(rowState({ ...unlinked, tracked: false }, NOW)).toBeNull();
  expect(rowState({ ...unlinked, user: false, token: false }, NOW)).toBeNull();
});

test("a browser only shows the link", () => {
  const browser = { user: false, token: false, canReach: false };
  expect(text(browser)).toBe("Linked");
  expect(text({ ...browser, linked: false })).toBeUndefined();
});
