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
  /** Creates a subfolder of a folder or tree URI; returns its URI. */
  createFolder(folder: string, name: string): Promise<string>;
  /** Creates a file holding `text` (UTF-8); returns its URI. */
  createFile(
    folder: string,
    name: string,
    mime: string,
    text: string,
  ): Promise<string>;
}

/** SAF calls off the JS thread; only Android has SAF. */
export const saf: Saf | undefined = undefined;
