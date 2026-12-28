import { describe, expect, it } from "bun:test";
import { observable } from "@legendapp/state";
import type { Stamp } from "./records";
import { SYNC_FORMAT, syncFileName } from "./sync-file";
import { retireDevice, type SyncTarget, syncTables } from "./sync-tables";
import { type SyncTable, watchTable } from "./watch-table";

type Exclusions = Record<string, Record<string, { reason: string }>>;

/** A target that keeps files in memory and can go offline. */
const memoryTarget = () => {
  const files = new Map<string, string>();
  const state = { offline: false, writes: 0 };
  const target: SyncTarget = {
    async list() {
      if (state.offline) throw new Error("offline");
      return [...files.keys()];
    },
    async read(name) {
      return files.get(name);
    },
    async write(next) {
      if (state.offline) throw new Error("offline");
      state.writes++;
      for (const [name, text] of Object.entries(next)) files.set(name, text);
    },
    async remove(names) {
      for (const name of names) files.delete(name);
    },
  };
  return { target, files, state };
};

/** One device: its own store, stamps and pushed hashes, sharing `target`. */
const device = (
  id: string,
  target: SyncTarget,
  initial: Exclusions = {},
  options: Pick<
    SyncTable,
    "local" | "localYields" | "purgeAfterMs" | "prune"
  > = {},
) => {
  const store$ = observable<Exclusions>(initial);
  const meta$ = observable<Record<string, Record<string, Stamp>>>({});
  const pushed$ = observable<Record<string, string>>({});
  let clock = 1000;
  const table = { name: "exclusions", obs$: store$, depth: 2, ...options };
  watchTable(table, meta$.exclusions, () => clock);
  return {
    store$,
    meta$,
    tick: (to: number) => (clock = to),
    sync: () =>
      syncTables({
        tables: [table],
        meta$,
        pushed$,
        device: id,
        deviceName: `${id} name`,
        deviceKind: id === "mac" ? "computer" : "phone",
        target,
        now: () => clock,
      }),
    retire: () => retireDevice({ tables: [table], device: id, target }),
  };
};

describe("syncTables", () => {
  it("deletes and tombstones a record the table prunes", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    const phone = device(
      "phone",
      target,
      {},
      {
        prune: (key) => key === "21/source-1",
      },
    );

    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    phone.tick(5000);
    await phone.sync();

    expect(phone.store$.peek()[21]?.["source-1"]).toBeUndefined();
    expect(phone.meta$.exclusions["21/source-1"].peek()).toEqual({
      updatedAt: 5000,
      deletedAt: 5000,
    });
    expect(files.get(syncFileName("exclusions", "phone"))).toContain(
      '"deletedAt": 5000',
    );

    mac.tick(6000);
    await mac.sync();
    expect(mac.store$.peek()[21]?.["source-1"]).toBeUndefined();
  });

  it("drops a table's tombstones after its purgeAfterMs", async () => {
    const { target, files } = memoryTarget();
    const phone = device("phone", target, {}, { purgeAfterMs: 1000 });

    phone.store$[21]["source-1"].set({ reason: "outdated" });
    phone.store$[21]["source-1"].delete();
    await phone.sync();
    expect(files.get(syncFileName("exclusions", "phone"))).toContain(
      "21/source-1",
    );

    phone.tick(3000);
    await phone.sync();
    expect(files.get(syncFileName("exclusions", "phone"))).not.toContain(
      "21/source-1",
    );
  });

  it("brings one device's change to another", async () => {
    const { target } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);

    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    const { pulled } = await phone.sync();

    expect(pulled).toBe(1);
    expect(phone.store$.peek()).toEqual({
      21: { "source-1": { reason: "outdated" } },
    });
  });

  it("brings a local manga's record across under its own key", async () => {
    const { target } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);

    mac.store$["local:21"]["source-1"].set({ reason: "outdated" });
    mac.store$[21]["source-2"].set({ reason: "broken" });
    await mac.sync();
    await phone.sync();

    expect(phone.store$.peek()).toEqual({
      "local:21": { "source-1": { reason: "outdated" } },
      21: { "source-2": { reason: "broken" } },
    });
  });

  it("merges links two devices made, and an unlink stays", async () => {
    const { target } = memoryTarget();
    const linker = (id: string) => {
      const links$ = observable<Record<string, Record<string, string>>>({});
      const meta$ = observable<Record<string, Record<string, Stamp>>>({});
      const pushed$ = observable<Record<string, string>>({});
      let clock = 1000;
      const now = () => clock++;
      const table = { name: "tracker-links", obs$: links$, depth: 2 };
      watchTable(table, meta$["tracker-links"], now);
      const sync = () =>
        syncTables({
          tables: [table],
          meta$,
          pushed$,
          device: id,
          target,
          now,
        });
      return { links$, sync };
    };
    const mac = linker("mac");
    const phone = linker("phone");
    mac.links$[21].mangaupdates.set("9");
    phone.links$[22].mangaupdates.set("8");
    await mac.sync();
    await phone.sync();
    await mac.sync();
    const both = { 21: { mangaupdates: "9" }, 22: { mangaupdates: "8" } };
    expect(mac.links$.peek()).toEqual(both);
    expect(phone.links$.peek()).toEqual(both);

    phone.links$[21].mangaupdates.delete();
    await phone.sync();
    await mac.sync();
    await phone.sync();
    expect(mac.links$[21].mangaupdates.peek()).toBeUndefined();
    expect(phone.links$[21].mangaupdates.peek()).toBeUndefined();
  });

  it("lists the devices on the target with their names and kinds", async () => {
    const { target } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    await phone.sync();

    const { devices } = await mac.sync();

    expect(devices).toEqual([
      {
        id: "mac",
        name: "mac name",
        kind: "computer",
        lastChange: 1000,
        format: SYNC_FORMAT,
      },
      {
        id: "phone",
        name: "phone name",
        kind: "phone",
        lastChange: 1000,
        format: SYNC_FORMAT,
      },
    ]);
  });

  it("reads an older build's files and lists it with their format", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    files.set(
      syncFileName("exclusions", "old"),
      JSON.stringify({
        format: 1,
        device: "old",
        table: "exclusions",
        records: { "21/source-1": { value: { reason: "x" }, updatedAt: 5 } },
      }),
    );

    const { devices } = await mac.sync();

    expect(mac.store$[21]["source-1"].peek()).toEqual({ reason: "x" });
    expect(devices.find((d) => d.id === "old")?.format).toBe(1);
  });

  it("brings a removal across as a tombstone", async () => {
    const { target } = memoryTarget();
    const start = { 21: { "source-1": { reason: "outdated" } } };
    const mac = device("mac", target, structuredClone(start));
    const phone = device("phone", target, structuredClone(start));
    await mac.sync();
    await phone.sync();

    mac.tick(2000);
    mac.store$[21]["source-1"].delete();
    await mac.sync();
    await phone.sync();

    expect(phone.store$[21]["source-1"].peek()).toBeUndefined();
  });

  it("writes nothing when nothing changed, and doesn't echo what it pulled", async () => {
    const { target, state } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    await phone.sync();
    const writes = state.writes;

    await mac.sync();
    await phone.sync();

    expect(state.writes).toBe(writes);
    // Pulling is a write the stamper must not see as this device's own.
    expect(phone.meta$.exclusions["21/source-1"].peek()).toEqual({
      updatedAt: 1000,
    });
  });

  it("writes its files again to a target that lost them", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();

    files.clear();
    await mac.sync();

    expect([...files.keys()]).toEqual(["anipoex-exclusions.mac.json"]);
  });

  it("keeps an offline change and pushes it once back online", async () => {
    const { target, state } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);

    state.offline = true;
    mac.store$[88]["source-2"].set({ reason: "other" });
    await expect(mac.sync()).rejects.toThrow("offline");
    state.offline = false;
    await mac.sync();
    await phone.sync();

    expect(phone.store$[88]["source-2"].peek()).toEqual({ reason: "other" });
  });

  it("joins by settling ties like everyone and adding what only it has", async () => {
    const { target } = memoryTarget();
    const mac = device("mac", target, {
      21: { "source-1": { reason: "outdated" } },
    });
    await mac.sync();
    // Data from before stamps: both copies are at 0, and "outdated" sorts last.
    const phone = device("phone", target, {
      21: { "source-1": { reason: "other" } },
      88: { "source-2": { reason: "not-matched" } },
    });

    await phone.sync();
    await mac.sync();

    const both = {
      21: { "source-1": { reason: "outdated" } },
      88: { "source-2": { reason: "not-matched" } },
    };
    expect(phone.store$.peek()).toEqual(both);
    expect(mac.store$.peek()).toEqual(both);
  });

  it("leaving takes the device's files once the others carry its records", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    await phone.sync();

    expect(await mac.retire()).toBe(true);
    expect([...files.keys()]).toEqual(["anipoex-exclusions.phone.json"]);
  });

  it("another device forgets one whose records it carries", async () => {
    const { target, files } = memoryTarget();
    const old = device("old", target);
    const phone = device("phone", target);
    old.store$[21]["source-1"].set({ reason: "outdated" });
    await old.sync();
    await phone.sync();

    expect(
      await retireDevice({
        tables: [{ name: "exclusions", obs$: phone.store$, depth: 2 }],
        device: "old",
        target,
      }),
    ).toBe(true);
    expect([...files.keys()]).toEqual(["anipoex-exclusions.phone.json"]);
    expect(phone.store$.peek()).toEqual({
      21: { "source-1": { reason: "outdated" } },
    });
  });

  it("leaving keeps a value that only a tied removal elsewhere matches", async () => {
    const { target, files } = memoryTarget();
    const file = (id: string, record: object) =>
      JSON.stringify({
        format: SYNC_FORMAT,
        device: id,
        table: "exclusions",
        records: { "21/source-1": record },
      });
    files.set(
      syncFileName("exclusions", "mac"),
      file("mac", { value: { reason: "outdated" }, updatedAt: 7 }),
    );
    files.set(
      syncFileName("exclusions", "phone"),
      file("phone", { updatedAt: 7, deletedAt: 7 }),
    );

    expect(await device("mac", target).retire()).toBe(false);
  });

  it("leaving takes the files when another holds the same recent removal", async () => {
    const { target, files } = memoryTarget();
    const removal = { updatedAt: Date.now(), deletedAt: Date.now() };
    for (const id of ["mac", "phone"])
      files.set(
        syncFileName("exclusions", id),
        JSON.stringify({
          format: SYNC_FORMAT,
          device: id,
          table: "exclusions",
          records: { "21/source-1": removal },
        }),
      );

    expect(await device("mac", target).retire()).toBe(true);
  });

  it("leaving keeps the files while another device lacks a change", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    const phone = device("phone", target);
    await phone.sync();
    // Pushed, but the phone hasn't synced since: only the mac's file has it.
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();

    expect(await mac.retire()).toBe(false);
    expect(files.has("anipoex-exclusions.mac.json")).toBe(true);
  });

  it("keeps what fails here to this device, both ways", async () => {
    const { target, files } = memoryTarget();
    const failing = {
      local: (v: unknown) => (v as { reason: string }).reason === "failed",
    };
    const mac = device("mac", target, {}, failing);
    const phone = device("phone", target, {}, failing);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();
    await phone.sync();

    phone.tick(2000);
    phone.store$[21]["source-1"].set({ reason: "failed" });
    await phone.sync();
    await mac.sync();

    expect(mac.store$[21]["source-1"].peek()).toEqual({ reason: "outdated" });
    expect(phone.store$[21]["source-1"].peek()).toEqual({ reason: "failed" });
    expect(files.get("anipoex-exclusions.phone.json")).not.toContain("failed");
  });

  it("doesn't publish the removal of a record kept here", async () => {
    const { target, files } = memoryTarget();
    const failing = {
      local: (v: unknown) => (v as { reason: string }).reason === "failed",
    };
    const mac = device("mac", target, {}, failing);
    mac.store$[21]["source-1"].set({ reason: "failed" });
    mac.tick(2000);
    mac.store$[21]["source-1"].delete();
    await mac.sync();

    expect(files.get("anipoex-exclusions.mac.json")).not.toContain(
      "21/source-1",
    );
  });

  it("replaces a local record with another device's when it yields", async () => {
    const { target } = memoryTarget();
    const auto = {
      local: (v: unknown) => (v as { reason: string }).reason === "auto",
      localYields: true,
    };
    const mac = device("mac", target, {}, auto);
    const phone = device("phone", target, {}, auto);
    mac.store$[21]["source-1"].set({ reason: "by hand" });
    await mac.sync();
    // Newer, but a scan's: the hand's pick still wins.
    phone.tick(2000);
    phone.store$[21]["source-1"].set({ reason: "auto" });

    await phone.sync();

    expect(phone.store$[21]["source-1"].peek()).toEqual({ reason: "by hand" });
  });

  it("keeps a local record over its own device's older tombstone", async () => {
    const { target } = memoryTarget();
    const mac = device(
      "mac",
      target,
      {},
      {
        local: (v: unknown) => (v as { reason: string }).reason === "auto",
        localYields: true,
      },
    );
    mac.store$[21]["source-1"].set({ reason: "by hand" });
    await mac.sync();
    mac.tick(2000);
    mac.store$[21]["source-1"].delete();
    await mac.sync();
    mac.tick(3000);
    mac.store$[21]["source-1"].set({ reason: "auto" });

    await mac.sync();

    expect(mac.store$[21]["source-1"].peek()).toEqual({ reason: "auto" });
  });

  it("keeps a local record over another device's copy of a removal, and the removal published", async () => {
    const { target, files } = memoryTarget();
    const auto = {
      local: (v: unknown) => (v as { reason: string }).reason === "auto",
      localYields: true,
    };
    const mac = device("mac", target, {}, auto);
    const phone = device("phone", target, {}, auto);
    mac.store$[21]["source-1"].set({ reason: "by hand" });
    await mac.sync();
    await phone.sync();
    mac.tick(2000);
    mac.store$[21]["source-1"].delete();
    await mac.sync();
    await phone.sync();
    mac.tick(3000);
    mac.store$[21]["source-1"].set({ reason: "auto" });

    await mac.sync();

    expect(mac.store$[21]["source-1"].peek()).toEqual({ reason: "auto" });
    const file = JSON.parse(files.get("anipoex-exclusions.mac.json") ?? "{}");
    expect(file.records["21/source-1"]).toEqual({
      updatedAt: 2000,
      deletedAt: 2000,
    });
  });

  it("the only device on the target takes its files when it leaves", async () => {
    const { target, files } = memoryTarget();
    const mac = device("mac", target);
    mac.store$[21]["source-1"].set({ reason: "outdated" });
    await mac.sync();

    expect(await mac.retire()).toBe(true);
    expect(files.size).toBe(0);
  });
});
