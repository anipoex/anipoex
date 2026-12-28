import { requireNativeModule } from "expo";
import type { CreatedEntry, FolderEntry, Saf } from "./saf";

const DIR_MIME = "vnd.android.document/directory";

const native = requireNativeModule<{
  listFolder(uri: string): Promise<FolderEntry[]>;
  deleteDocument(uri: string): Promise<void>;
  createDocument(
    folder: string,
    name: string,
    mime: string,
    text: string | null,
  ): Promise<CreatedEntry>;
}>("ExtensionRuntime");

export const saf: Saf = {
  list: (uri) => native.listFolder(uri),
  delete: (uri) => native.deleteDocument(uri),
  createFolder: (folder, name) =>
    native.createDocument(folder, name, DIR_MIME, null),
  createFile: (folder, name, mime, text) =>
    native.createDocument(folder, name, mime, text),
};
