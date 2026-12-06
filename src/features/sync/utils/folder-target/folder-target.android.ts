import { Directory, File } from "expo-file-system";
import { type FolderEntry, saf } from "@/utils/saf";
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
      const dir = new Directory(
        (await syncDir()) ??
          new Directory(location).createDirectory(SYNC_SUBFOLDER).uri,
      );
      const current = await native.list(dir.uri);
      for (const [name, text] of Object.entries(next)) {
        // Some providers' "w" mode doesn't truncate: a shorter file would
        // keep the old one's tail. A new document each time can't.
        const old = current.find((file) => file.name === name);
        if (old) await native.delete(old.uri);
        await dir.createFile(name, MIME).write(text);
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
