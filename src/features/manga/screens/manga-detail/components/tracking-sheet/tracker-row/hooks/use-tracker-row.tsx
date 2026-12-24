import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";
import { useLinkChoice } from "@/features/manga/hooks/use-link-choice";
import { keyParts } from "@/features/manga/utils/manga-key";
import { mangaupdates } from "@/features/trackers/definitions";
import { mangaupdatesAccount$ } from "@/features/trackers/mangaupdates/state/account";
import { unlinkSeries } from "@/features/trackers/mangaupdates/state/link";
import { sendNow } from "@/features/trackers/mangaupdates/state/send";
import { sends$, sent$ } from "@/features/trackers/mangaupdates/state/sends";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";
import {
  type RowKind,
  rowState,
} from "@/features/trackers/mangaupdates/utils/row-state";
import { linkOf } from "@/features/trackers/state/links";
import { openAccount } from "@/features/trackers/utils/open-account";
import { announce } from "@/utils/announce";
import { openExternal } from "@/utils/open-external";
import type { TrackerRowProps } from "../tracker-row";

/** Said when a save's fate is known; waiting would talk over "Saved". */
const ANNOUNCED = new Set<RowKind>(["sent", "failed", "differs", "expired"]);
interface Note {
  text: string;
  kind?: RowKind;
  failed?: boolean;
}

const FAILED = new Set<RowKind>(["expired", "differs", "failed"]);

/** The manga's MangaUpdates state and what can be done; null shows no row. */
export function useTrackerRow({
  manga: { key, title: titles },
  tracked,
  isPresented,
  onLeave,
}: TrackerRowProps) {
  const title = titles?.userPreferred ?? "";
  const user = useValue(() => !!mangaupdatesAccount$.user.get());
  const token = useValue(() => !!mangaupdatesAccount$.token.get());
  const series = useValue(() =>
    key ? linkOf(key, "mangaupdates") : undefined,
  );
  const waiting = useValue(() => !!key && !!sends$[key].get());
  const error = useValue(() => (key ? sends$[key].error.get() : undefined));
  const sentAt = useValue(() => (key ? sent$[key].get() : undefined));

  // "Sent 2m ago" moves on while the sheet is open.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!isPresented) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [isPresented]);

  const state = rowState(
    {
      tracked,
      linked: !!series,
      user,
      token,
      canReach: canReachMangaUpdates,
      waiting,
      error,
      sentAt,
    },
    now,
  );
  const kind = state?.kind;
  // In the row: a toast would sit under the sheet. Gone once the state changes.
  const [note, setNote] = useState<Note>();
  if (note && note.kind !== kind) setNote(undefined);
  const { choose, dialog } = useLinkChoice(key, {
    onStart: (text) => setNote({ text, kind }),
    onError: (text) => setNote({ text, kind, failed: true }),
    onRead: () => setNote(undefined),
    onLinked: onLeave,
  });
  const [wasPresented, setWasPresented] = useState(isPresented);
  if (isPresented !== wasPresented) {
    setWasPresented(isPresented);
    setNote(undefined);
  }

  const spoken = note?.text ?? state?.spoken ?? state?.text ?? "";

  const said = useRef({ kind, note });
  useEffect(() => {
    const before = said.current;
    said.current = { kind, note };
    if (!isPresented) return;
    const news = kind !== before.kind && kind && ANNOUNCED.has(kind);
    if ((note && note !== before.note) || news)
      announce(`${mangaupdates.name}, ${spoken}`);
  }, [kind, note, isPresented, spoken]);

  if (!key || !state) return null;

  // The sheet closes first: iOS would push the page under it.
  const leaveTo = (open: () => void) => () => {
    onLeave();
    open();
  };
  const search = leaveTo(() =>
    router.push({ pathname: "/search", params: { link: key, q: title } }),
  );
  const signIn = leaveTo(openAccount);
  const signedOut = kind === "signed-out" || kind === "expired";
  // Tracked from MangaUpdates itself: its series is the manga.
  const own = keyParts(key).source === "mangaupdates";

  const menu: MenuAction[] = [
    ...(signedOut
      ? [{ label: "Sign in", icon: Icons.person, onPress: signIn }]
      : []),
    ...(kind === "differs" && series
      ? [
          {
            label: "Choose which to keep",
            icon: Icons.listEdit,
            onPress: () => void choose(series, title),
          },
        ]
      : []),
    ...(canReachMangaUpdates &&
    !signedOut &&
    kind !== "differs" &&
    (tracked || waiting)
      ? [
          {
            label: "Send now",
            icon: Icons.send,
            onPress: () => {
              setNote(undefined);
              void sendNow(key);
            },
          },
        ]
      : []),
    ...(series
      ? [
          {
            label: "Open on MangaUpdates",
            icon: Icons.openExternal,
            onPress: () => void openExternal(mangaupdates.mangaUrl(series)),
          },
        ]
      : []),
    ...(series && !own && canReachMangaUpdates && !signedOut
      ? [{ label: "Change series", icon: Icons.swap, onPress: search }]
      : []),
    ...(series && !own
      ? [
          {
            label: "Unlink",
            icon: Icons.close,
            onPress: () => {
              setNote(undefined);
              unlinkSeries(key);
            },
          },
        ]
      : []),
  ];

  return {
    text: note?.text ?? state.text,
    spoken,
    failed: note ? !!note.failed : FAILED.has(state.kind),
    /** With no link there is one thing to do, so the row does it. */
    onPress: series ? undefined : signedOut ? signIn : search,
    menu,
    dialog,
  };
}
