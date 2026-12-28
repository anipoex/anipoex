import { AppState } from "react-native";
import { finishOffScreen } from "@/utils/background-time";
import { desktop } from "@/utils/desktop";
import { readTable, writeExport } from "./storage";
import { EXPORTED } from "./tables";

/** The native app refuses a file with a higher one. */
const VERSION = 1;

// Legend takes about ten to store a change, and timers stop off screen.
const TURNS_TO_STORE = 50;

/** Looking is cheap: unchanged tables are neither parsed nor written. */
const DESKTOP_CHECK_MS = 10_000;

let written: string | undefined;

/** Copies the user's data to the file the native app reads when it replaces this one. */
export async function saveNativeExport() {
  const stored = EXPORTED.map((name) => [name, readTable(name)] as const);
  const now = stored.map(([, text]) => text).join("\n");
  if (now === written) return;
  const tables = Object.fromEntries(
    stored.flatMap(([name, text]) => (text ? [[name, JSON.parse(text)]] : [])),
  );
  await writeExport(
    JSON.stringify({ version: VERSION, writtenAt: Date.now(), tables }),
  );
  written = now;
}

const save = () =>
  saveNativeExport().catch((error) =>
    console.warn("[native-export] not saved", error),
  );

AppState.addEventListener("change", (state) => {
  if (state !== "background") return;
  void finishOffScreen("Native copy", async () => {
    // The other listeners' last changes, made as the app leaves, go in too.
    for (let turn = 0; turn < TURNS_TO_STORE; turn++) await null;
    await save();
  });
});

// Electron drops what a closing window sends, so leaving is too late there.
if (desktop) setInterval(save, DESKTOP_CHECK_MS);
