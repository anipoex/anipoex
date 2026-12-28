import { File, Paths } from "expo-file-system";
import { createMMKV } from "react-native-mmkv";

// The instance Legend's MMKV plugin keeps every table in.
const storage = createMMKV({ id: "obsPersist" });

export const readTable = (name: string) => storage.getString(name);

export async function writeExport(text: string) {
  const next = new File(Paths.document, "native-export.next.json");
  next.write(text);
  // Deletes the old file, then moves: cut short, the whole copy is in `next`.
  next.moveSync(new File(Paths.document, "native-export.json"), {
    overwrite: true,
  });
}
