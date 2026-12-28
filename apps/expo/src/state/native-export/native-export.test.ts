import { afterAll, beforeEach, expect, mock, test } from "bun:test";
import { observable } from "@legendapp/state";
import { ObservablePersistLocalStorageBase } from "@legendapp/state/persist-plugins/local-storage";
import { syncObservable } from "@legendapp/state/sync";
import { Glob } from "bun";
import { mockReactNative } from "@/utils/react-native.mock";
import { EXPORTED, NOT_EXPORTED } from "./tables";

let leave = (_state: string) => {};
mock.module("react-native", () =>
  mockReactNative({
    AppState: {
      addEventListener: (_: string, listener: typeof leave) => {
        leave = listener;
        return { remove: () => {} };
      },
    },
  }),
);

const stored = new Map<string, string>();
let file: string | undefined;
let failing = false;

mock.module("./storage", () => ({
  readTable: (name: string) => stored.get(name),
  writeExport: async (text: string) => {
    if (failing) throw new Error("No space left");
    file = text;
  },
}));

const { saveNativeExport } = await import("./native-export");
const saved = () => JSON.parse(file ?? "null");

beforeEach(() => {
  stored.clear();
  file = undefined;
  failing = false;
});

afterAll(() => mock.restore());

test("exports every store that can't be fetched again", async () => {
  for (const name of EXPORTED) stored.set(name, JSON.stringify({ from: name }));
  await saveNativeExport();
  expect(saved().version).toBe(1);
  expect(saved().writtenAt).toBeGreaterThan(0);
  expect(saved().tables).toEqual(
    Object.fromEntries(EXPORTED.map((name) => [name, { from: name }])),
  );
});

test("leaves out a store that was never written", async () => {
  stored.set("prequels", '{"1":[2]}');
  await saveNativeExport();
  expect(saved().tables).toEqual({ prequels: { 1: [2] } });
});

test("never exports a token", async () => {
  // On desktop the tokens are tables beside the rest.
  for (const name of [...EXPORTED, ...NOT_EXPORTED])
    stored.set(name, JSON.stringify(`secret-of-${name}`));
  await saveNativeExport();
  for (const name of ["session-token", "github-token", "mangaupdates-token"]) {
    expect(NOT_EXPORTED).toContain(name);
    expect(file).not.toContain(`secret-of-${name}`);
  }
});

test("writes only when something changed", async () => {
  stored.set("source-matches", '{"1":{"id":"a"}}');
  await saveNativeExport();
  file = undefined;
  await saveNativeExport();
  expect(file).toBeUndefined();
  stored.set("source-matches", '{"1":{"id":"b"}}');
  await saveNativeExport();
  expect(saved().tables["source-matches"]).toEqual({ 1: { id: "b" } });
});

test("includes a change made as the app leaves", async () => {
  const plugin = new ObservablePersistLocalStorageBase({
    getItem: (name: string) => stored.get(name) ?? null,
    setItem: (name: string, text: string) => void stored.set(name, text),
    removeItem: (name: string) => void stored.delete(name),
  } as Storage);
  const positions$ = observable<Record<string, number>>({});
  syncObservable(positions$, {
    persist: { name: "reading-positions", plugin },
  });
  positions$["1"].set(7);
  leave("background");
  await Bun.sleep(5);
  expect(saved().tables).toEqual({ "reading-positions": { 1: 7 } });
});

test("a failed write is tried again the next time", async () => {
  stored.set("source-pins", '{"1":{"a":true}}');
  failing = true;
  await expect(saveNativeExport()).rejects.toThrow("No space left");
  failing = false;
  await saveNativeExport();
  expect(saved().tables["source-pins"]).toEqual({ 1: { a: true } });
});

test("every persisted store is either exported or left out on purpose", async () => {
  const known = new Set([...EXPORTED, ...NOT_EXPORTED]);
  const found = new Set<string>();
  // The tables `tableOf` makes, read from its calls instead.
  // biome-ignore lint/suspicious/noTemplateCurlyInString: a name in the source
  known.add("mangaupdates-${name}");
  for await (const path of new Glob("src/**/*.{ts,tsx}").scan(".")) {
    if (/\.(test|mock)\.tsx?$/.test(path)) continue;
    const code = await Bun.file(path).text();
    // `name: \`${id}-user\`` is one table per tracker; MangaUpdates is the one.
    const names = [
      ...code.matchAll(/persist:\s*\{\s*name:\s*["'`]([^"'`]+)["'`]/g),
      ...code.matchAll(/tableOf<[^>]+>\(["']([^"']+)["']\)/g),
    ].map(([text, name]) =>
      text.startsWith("tableOf")
        ? `mangaupdates-${name}`
        : name.replace(/^\$\{(id|tracker)\}/, "mangaupdates"),
    );
    for (const name of names) found.add(name);
    // Every use of the plugin has to be one the patterns above can read.
    const uses = code.match(/plugin: ObservablePersist\b/g)?.length ?? 0;
    const read = code.match(/persist:\s*\{\s*name\b/g)?.length ?? 0;
    expect([path, read]).toEqual([path, uses]);
  }
  expect(found.size).toBeGreaterThan(25);
  expect([...found].filter((name) => !known.has(name))).toEqual([]);
});
