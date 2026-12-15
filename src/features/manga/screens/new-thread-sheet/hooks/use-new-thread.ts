import { useMutation } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { SaveThreadDocument } from "@/features/manga/graphql/thread-mutations.generated";
import { useConfirmLeave } from "@/features/manga/hooks/use-confirm-leave";
import { useSheetOver } from "@/features/manga/hooks/use-sheet-over";
import { isOverDetail } from "@/features/manga/utils/source-list-href";
import { addThread } from "@/features/manga/utils/thread-edits";
import {
  MANGA_FORUM,
  newThreadHref,
  threadHref,
  threadProblem,
} from "@/features/manga/utils/threads";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { announce } from "@/utils/announce";
import { failed, succeeded } from "@/utils/haptics";
import { DISCARD, STILL_POSTING } from "../constants";

/** A new thread's draft and its send; a sent one opens in its own sheet. */
export function useNewThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mangaId = Number(id);
  const navigation = useNavigation();
  const router = useRouter();

  useSheetOver(
    (state) => isOverDetail(state, id),
    `/manga/${id}`,
    newThreadHref(id),
  );

  const online = useValue(network$.online);
  // A link can open the sheet signed out; the entry points hide it then.
  const signedIn = useValue(() => !!session$.user.get());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  // Render state lags a second tap.
  const busy = useRef(false);
  const [save] = useMutation(SaveThreadDocument, {
    // A retry could post it twice.
    context: { errorMessage: "Couldn't post the thread", noRetry: true },
  });

  const problem = threadProblem(title, body);
  const leave = useConfirmLeave(
    sending ? STILL_POSTING : title || body ? DISCARD : undefined,
  );
  // A replace is a removal too: it runs once `release` has let the screen go.
  const [posted, setPosted] = useState<ReturnType<typeof threadHref>>();
  useEffect(() => {
    // Dismissed meanwhile: a replace would swap out the screen below.
    if (posted && navigation.isFocused()) router.replace(posted);
  }, [posted, navigation, router]);

  const send = async () => {
    if (busy.current || problem) return;
    if (!network$.online.peek()) {
      toast.error("You're offline. Try again once you're back.");
      return;
    }
    busy.current = true;
    setSending(true);
    try {
      const { data } = await save({
        variables: {
          title: title.trim(),
          body: body.trim(),
          categories: [MANGA_FORUM],
          mediaCategories: [mangaId],
        },
        update: (cache, { data }) => {
          if (data?.SaveThread) addThread(cache, mangaId, data.SaveThread);
        },
      });
      const thread = data?.SaveThread;
      if (!thread) {
        toast.error("Couldn't post the thread");
        throw new Error("No thread");
      }
      succeeded();
      announce("Posted");
      leave.release();
      setPosted(threadHref(mangaId, thread.id));
    } catch {
      // The draft stays; a toast has said why.
      failed();
      busy.current = false;
      setSending(false);
    }
  };

  return {
    title,
    setTitle,
    body,
    setBody,
    online,
    sending,
    /** What keeps Post off: offline or signed out, or a field once typed in. */
    hint: !signedIn
      ? "Sign in with AniList to post."
      : !online
        ? "You're offline. You can post once you're back."
        : title || body
          ? problem
          : undefined,
    canSend: signedIn && online && !sending && !problem,
    send: () => void send(),
    close: () => navigation.goBack(),
    /** Web's own dismiss, which asks before `close` like the others. */
    guard: leave.guard,
    dialog: leave.dialog,
  };
}
