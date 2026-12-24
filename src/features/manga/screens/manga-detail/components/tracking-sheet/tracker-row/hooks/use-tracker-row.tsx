import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";
import { useLinkChoice } from "@/features/manga/hooks/use-link-choice";
import { keyParts } from "@/features/manga/utils/manga-key";
import { canReach } from "@/features/trackers/registry";
import { accountOf } from "@/features/trackers/state/account";
import { unlinkSeries } from "@/features/trackers/state/link-series";
import { linkOf } from "@/features/trackers/state/links";
import { sendNow } from "@/features/trackers/state/send";
import { sendingOf, sendsOf, sentOf } from "@/features/trackers/state/sends";
import { openAccount } from "@/features/trackers/utils/open-account";
import {
  ROW_TONE,
  type RowKind,
  rowState,
} from "@/features/trackers/utils/row-state";
import { announce } from "@/utils/announce";
import { openExternal } from "@/utils/open-external";
import type { TrackerRowProps } from "../tracker-row";

/** Said as a save goes and lands; waiting would talk over "Saved". */
const ANNOUNCED = new Set<RowKind>([
  "sending",
  "sent",
  "failed",
  "differs",
  "expired",
]);
interface Note {
  text: string;
  kind?: RowKind;
  tone?: "destructive";
}

/** The manga's state on the tracker and what can be done; null shows no row. */
export function useTrackerRow({
  tracker,
  manga: { key, title: titles },
  tracked,
  isPresented,
  onLeave,
}: TrackerRowProps) {
  const { id } = tracker;
  const reachable = canReach(tracker);
  const title = titles?.userPreferred ?? "";
  const user = useValue(() => !!accountOf(id).user.get());
  const token = useValue(() => !!accountOf(id).token.get());
  const series = useValue(() => (key ? linkOf(key, id) : undefined));
  const waiting = useValue(() => !!key && !!sendsOf(id)[key].get());
  const sending = useValue(() => !!key && !!sendingOf(id)[key].get());
  const error = useValue(() =>
    key ? sendsOf(id)[key].error.get() : undefined,
  );
  const sentAt = useValue(() => (key ? sentOf(id)[key].get() : undefined));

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
      site: tracker.name,
      tracked,
      linked: !!series,
      user,
      token,
      canReach: reachable,
      waiting,
      sending,
      error,
      sentAt,
    },
    now,
  );
  const kind = state?.kind;
  // In the row: a toast would sit under the sheet. Gone once the state changes.
  const [note, setNote] = useState<Note>();
  if (note && note.kind !== kind) setNote(undefined);
  const { choose, dialog } = useLinkChoice(tracker, key, {
    onStart: (text) => setNote({ text, kind }),
    onError: (text) => setNote({ text, kind, tone: "destructive" }),
    onRead: () => setNote(undefined),
    onLinked: onLeave,
  });
  const [unlinking, setUnlinking] = useState({ open: false, remove: false });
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
    const isBack = kind === "waiting" && before.kind === "sending";
    const news =
      kind && kind !== before.kind && (ANNOUNCED.has(kind) || isBack);
    if ((note && note !== before.note) || news)
      announce(`${tracker.name}, ${spoken}`);
  }, [tracker.name, kind, note, isPresented, spoken]);

  if (!key || !state) return null;

  // The sheet closes first: iOS would push the page under it.
  const leaveTo = (open: () => void) => () => {
    onLeave();
    open();
  };
  const search = leaveTo(() =>
    router.push({
      pathname: "/search",
      params: { source: id, link: key, q: title },
    }),
  );
  const signIn = leaveTo(openAccount);
  const signedOut = kind === "signed-out" || kind === "expired";
  // Tracked from the site itself: its series is the manga.
  const own = keyParts(key).source === id;
  // With no account here, no list is known to remove it from.
  const removable = reachable && user;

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
    ...(reachable && !signedOut && kind !== "differs" && (tracked || waiting)
      ? [
          {
            label: "Send now",
            icon: Icons.send,
            disabled: sending,
            onPress: () => {
              setNote(undefined);
              void sendNow(id, key);
            },
          },
        ]
      : []),
    ...(series
      ? [
          {
            label: `Open on ${tracker.name}`,
            icon: Icons.openExternal,
            onPress: () => void openExternal(tracker.mangaUrl(series)),
          },
        ]
      : []),
    ...(series && !own && reachable && !signedOut
      ? [{ label: "Change series", icon: Icons.swap, onPress: search }]
      : []),
    ...(series && !own
      ? [
          {
            label: "Unlink",
            icon: Icons.close,
            destructive: true,
            onPress: () => setUnlinking({ open: true, remove: false }),
          },
        ]
      : []),
  ];

  return {
    text: note?.text ?? state.text,
    spoken,
    tone: note ? note.tone : ROW_TONE[state.kind],
    /** Something is running: only a note of it has no tone. */
    busy: note ? !note.tone : kind === "sending",
    /** With no link there is one thing to do, so the row does it. */
    onPress: series ? undefined : signedOut ? signIn : search,
    menu,
    dialog: (
      <>
        {dialog}
        <Dialog
          title={`Unlink from ${tracker.name}?`}
          description={
            removable
              ? "Your saves of this manga stop going there. Your rating there stays."
              : "Your list there stays as it is."
          }
          open={unlinking.open}
          onOpenChange={(open) => setUnlinking((now) => ({ ...now, open }))}
          confirmLabel="Unlink"
          role="destructive"
          onConfirm={(remove) => {
            setNote(undefined);
            unlinkSeries(id, key, { remove });
          }}
          option={
            removable
              ? {
                  label: `Also remove from ${tracker.name}`,
                  checked: unlinking.remove,
                  onCheckedChange: (remove) =>
                    setUnlinking((now) => ({ ...now, remove })),
                  confirmLabel: `Unlink and remove from ${tracker.name}`,
                }
              : undefined
          }
          alert
        />
      </>
    ),
  };
}
