import { desktop } from "@/utils/desktop";

export const readTable = (name: string) =>
  // A plain browser has no app to replace it.
  desktop ? (localStorage.getItem(name) ?? undefined) : undefined;

export async function writeExport(text: string) {
  await desktop?.nativeExport(text);
}
