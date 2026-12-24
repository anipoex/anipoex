export interface FolderEntry {
  uri: string;
  name: string;
  dir: boolean;
  /** In ms; SAF listings only, 0 when the provider doesn't say. */
  modified?: number;
  /** In bytes; SAF listings only, 0 when the provider doesn't say. */
  size?: number;
}

/** A created document; `name` differs from the asked one when it was taken. */
export type CreatedEntry = Pick<FolderEntry, "uri" | "name">;

export interface Saf {
  /** A folder's entries: names, types, modified time and size. */
  list(uri: string): Promise<FolderEntry[]>;
  delete(uri: string): Promise<void>;
  /** Creates a subfolder of a folder or tree URI. */
  createFolder(folder: string, name: string): Promise<CreatedEntry>;
  /** Creates a file holding `text` (UTF-8). */
  createFile(
    folder: string,
    name: string,
    mime: string,
    text: string,
  ): Promise<CreatedEntry>;
}

/** SAF calls off the JS thread; only Android has SAF. */
export const saf: Saf | undefined = undefined;
