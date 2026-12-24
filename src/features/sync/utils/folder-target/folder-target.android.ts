import { File } from "expo-file-system";
import { type CreatedEntry, type FolderEntry, saf } from "@/utils/saf";
import type { SyncTarget } from "../sync-tables";
import { SYNC_SUBFOLDER } from "./constants";
import { readCache } from "./utils";

const MIME = "application/json";

/**
 * The folder as a sync target. Android has no sync client for Drive or
 * OneDrive folders: a separate sync app keeps it in sync.
 */
export function createFolderTarget(location: string): SyncTarget {
  // expo-file-system's list() and info() wait on the provider on the JS thread:
  // a sync held it ~1.8 s, and every tap waited behind it.
  const native = saf;
  if (!native) throw new Error("No folder to sync through here");
  const syncDir = async () =>
    (await native.list(location)).find(
      (entry) => entry.dir && entry.name === SYNC_SUBFOLDER,
    )?.uri;
  const files = async () => {
    const dir = await syncDir();
    return dir ? (await native.list(dir)).filter((entry) => !entry.dir) : [];
  };

  // A provider still listing a deleted file names the new one "… (1)", which
  // nothing here would match again: drop it, and the next sync retries.
  const named = async (name: string, made: CreatedEntry) => {
    if (made.name === name) return made.uri;
    await native.delete(made.uri);
    throw new Error(`The folder renamed ${name} to ${made.name}`);
  };

  const cache = readCache();
  // Each SAF listing is a round trip to the provider: reads use the last one.
  let listed = new Map<string, FolderEntry>();

  return {
    async list() {
      listed = new Map((await files()).map((file) => [file.name, file]));
      return cache.list(
        [...listed.values()].map(({ name, modified, size }) => ({
          name,
          // Size alone would miss a same-length rewrite: read it every time.
          version: modified ? `${modified}:${size}` : undefined,
        })),
      );
    },
    read: (name) =>
      cache.read(name, async () => {
        const file = listed.get(name);
        return file && new File(file.uri).text();
      }),
    async write(next) {
      const dir =
        (await syncDir()) ??
        (await named(
          SYNC_SUBFOLDER,
          await native.createFolder(location, SYNC_SUBFOLDER),
        ));
      const current = await native.list(dir);
      for (const [name, text] of Object.entries(next)) {
        // Some providers' "w" mode doesn't truncate: a shorter file would
        // keep the old one's tail. A new document each time can't.
        const old = current.find((file) => file.name === name);
        if (old) await native.delete(old.uri);
        await named(name, await native.createFile(dir, name, MIME, text));
      }
    },
    async remove(names) {
      for (const file of await files()) {
        if (names.includes(file.name)) await native.delete(file.uri);
      }
    },
  };
}

/** SAF folders can't be watched: the foreground and interval syncs cover it. */
export const watchFolder =
  (_location: string, _onChange: () => void) => () => {};
