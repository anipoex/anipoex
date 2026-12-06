export interface FolderEntry {
  uri: string;
  name: string;
  dir: boolean;
  /** In ms; SAF listings only, 0 when the provider doesn't say. */
  modified?: number;
  /** In bytes; SAF listings only, 0 when the provider doesn't say. */
  size?: number;
}

export interface Saf {
  /** A folder's entries: names, types, modified time and size. */
  list(uri: string): Promise<FolderEntry[]>;
  delete(uri: string): Promise<void>;
}

/** SAF calls off the JS thread; only Android has SAF. */
export const saf: Saf | undefined = undefined;
