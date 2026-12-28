import { useApolloClient } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import {
  type Href,
  useLocalSearchParams,
  useNavigation,
  useRoute,
  useRouter,
} from "expo-router";
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "@/components/ui/toast";
import {
  addMangaHref,
  editMangaHref,
  trackHref,
} from "@/features/local-catalog/utils/add-href";
import { findTwin, type Twin } from "@/features/local-catalog/utils/find-twin";
import {
  dateProblem,
  emptyForm,
  entryFrom,
  formErrors,
  formFrom,
  type MangaForm,
} from "@/features/local-catalog/utils/manga-form";
import { MangaSearchDocument } from "@/features/manga/graphql/manga-search.generated";
import { useConfirmLeave } from "@/features/manga/hooks/use-confirm-leave";
import { useSheetOver } from "@/features/manga/hooks/use-sheet-over";
import { titlesOf } from "@/features/manga/utils/anilist-twin";
import { localCatalog } from "@/features/manga/utils/catalog";
import {
  keyParts,
  mangaHref,
  mangaKey,
} from "@/features/manga/utils/manga-key";
import { customName, parseList } from "@/features/manga/utils/parse-list";
import { isOverDetail } from "@/features/manga/utils/source-list-href";
import { canReach, trackers } from "@/features/trackers/registry";
import { MediaListStatus, MediaSort } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { announce } from "@/utils/announce";
import { failed } from "@/utils/haptics";
import {
  CHECKED_FIELDS,
  DISCARD,
  DISCARD_CHANGES,
  TITLE_FIELDS,
} from "../constants";
import { twinDialog } from "../utils/twin-dialog";

type Params = { title?: string; list?: string; edit?: string };

const PLANNING = MediaListStatus.Planning;

/**
 * The add sheet's form; Save holds the manga and opens its detail. With
 * `edit`, it rewrites that local manga's details and goes back.
 */
export function useAddManga() {
  const navigation = useNavigation();
  const route = useRoute();
  const router = useRouter();
  const { title, list: rawList, edit } = useLocalSearchParams<Params>();
  // parseList reads anything else as Reading; an unknown list here is none.
  const list = rawList === parseList(rawList) ? parseList(rawList) : undefined;
  const editKey = edit ? mangaKey("local", edit) : undefined;
  const existing = useValue(() =>
    editKey ? localCatalog.entry(editKey)?.entry : undefined,
  );
  useSheetOver(
    (state) => (editKey ? isOverDetail(state, editKey) : state.index > 0),
    editKey ? mangaHref(editKey) : "/manga",
    editKey ? editMangaHref(editKey) : addMangaHref({ title, list }),
  );

  // The entry as opened: a sync meanwhile mustn't read as the user's edits.
  const [base] = useState(existing);
  const [initial] = useState(() => (base ? formFrom(base) : emptyForm(title)));
  const [form, setForm] = useState(initial);
  // Errors show once Save was tried, then follow the typing.
  const [tried, setTried] = useState(false);
  const errors = formErrors(form, base);
  const valid = Object.keys(errors).length === 0;
  const [more, setMore] = useState(false);
  // Its fields, which follow the chevron.
  const [moreShown, setMoreShown] = useState(false);
  // The field Save refused, a date's as `start.day`, until it takes focus.
  const [refused, setRefused] = useState<string>();
  // Stable, so a keystroke redraws only its own field.
  const set = useCallback(
    <K extends keyof MangaForm>(key: K, value: MangaForm[K]) =>
      setForm((current) => ({ ...current, [key]: value })),
    [],
  );
  const focused = useCallback(() => setRefused(undefined), []);
  const edited = JSON.stringify(form) !== JSON.stringify(initial);
  const leave = useConfirmLeave(
    edited ? (editKey ? DISCARD_CHANGES : DISCARD) : undefined,
  );

  // A replace is a removal too: it runs once `release` has let the screen go.
  const [leaving, setLeaving] = useState<Href | "back">();
  useEffect(() => {
    if (!leaving || !navigation.isFocused()) return;
    if (leaving === "back") navigation.goBack();
    else router.replace(leaving);
  }, [leaving, navigation, router]);
  const leaveFor = (href: Href | "back") => {
    setLeaving(href);
    leave.release();
  };

  const client = useApolloClient();
  const [twin, setTwin] = useState<Twin>();
  // A ref, so a double tap's second press sees the first one running; held
  // through the add, as `leaving` lands only on the next render.
  const checking = useRef(false);
  const [busy, setBusy] = useState(false);
  // A check still running when the sheet is discarded must add nothing.
  const open = useRef(true);
  useEffect(
    () => () => {
      open.current = false;
    },
    [],
  );
  // Asked to leave mid-check: act on its answer only once the user stayed.
  const prompting = useRef(false);
  useEffect(() => {
    prompting.current = leave.dialog.open;
  }, [leave.dialog.open]);
  const stayed = () =>
    !prompting.current &&
    !!navigation.getState()?.routes.some(({ key }) => key === route.key);

  const save = async () => {
    if (leaving || checking.current) return;
    if (!valid) {
      setTried(true);
      failed();
      const first = CHECKED_FIELDS.find((key) => errors[key]);
      if (!first) return;
      if (!TITLE_FIELDS.some(({ key }) => key === first)) {
        setMore(true);
        setMoreShown(true);
      }
      setRefused(
        first === "start" || first === "end"
          ? `${first}.${dateProblem(form[first])?.[0] ?? "year"}`
          : first,
      );
      // The field takes focus after this, and its name would cut it off.
      announce(errors[first] ?? "", { queue: true, priority: "high" });
      return;
    }
    if (editKey) {
      if (!existing || !base) {
        failed();
        toast.error("This manga isn't in your catalog anymore");
        return;
      }
      try {
        localCatalog.edit(entryFrom(form, { id: existing.id, existing, base }));
        leaveFor("back");
      } catch (error) {
        failed();
        toast.error((error as Error).message);
      }
      return;
    }
    checking.current = true;
    setBusy(true);
    const found = await findTwin(titlesOf(entryFrom(form, { id: 0 })), {
      // Only manga on a list: one held unsaved or removed isn't yours.
      owned: localCatalog
        .list()
        .filter(({ media }) => media.mediaListEntry)
        .map(({ key, media }) => ({
          key,
          title: media.title?.userPreferred ?? "",
          titles: titlesOf(media),
        })),
      online: network$.online.peek(),
      anilist: (search) =>
        client
          .query({
            query: MangaSearchDocument,
            variables: { page: 1, search, sort: [MediaSort.SearchMatch] },
            // Only compared: cached, it would reset the search's pages.
            fetchPolicy: "no-cache",
            context: { silent: true },
          })
          .then(({ data }) => data?.Page?.media),
      sites: trackers.filter(canReach).map((tracker) => ({
        id: tracker.id,
        search: (text) => tracker.search(text).then(({ series }) => series),
      })),
    });
    if (!open.current) return;
    setBusy(false);
    if (!stayed()) {
      checking.current = false;
      return;
    }
    if (!found) return keep();
    checking.current = false;
    setTwin(found);
  };

  /** Adds the manga, `links` naming it on a tracker with its first save. */
  const keep = async (links?: Record<string, string>) => {
    try {
      const key = localCatalog.add((id) => entryFrom(form, { id }));
      if (links) localCatalog.linkOnSave(key, links);
      // Added from a list, it's filed there; otherwise the tracking sheet asks.
      if (list) {
        const name = customName(list);
        // A custom list needs a status to show in; Planning asks the least.
        await localCatalog.saveProgress(key, {
          mediaId: Number(keyParts(key).id),
          status: name == null ? (list as MediaListStatus) : PLANNING,
          ...(name != null && { customLists: [name] }),
          progress: 0,
          score: 0,
        });
      }
      leaveFor(list ? mangaHref(key) : trackHref(key));
    } catch (error) {
      checking.current = false;
      failed();
      toast.error((error as Error).message);
    }
  };

  return {
    form,
    set,
    errors: tried ? errors : {},
    /** Whether "More details" is open; Save opens it on an error inside. */
    more,
    moreShown,
    toggleMore: () => {
      setMore(!more);
      startTransition(() => setMoreShown(!more));
      setRefused(undefined);
    },
    /** Whether the field `name` should take focus, as Save refused it. */
    takesFocus: (name: string) => name === refused,
    /** The part of the date `key` that should, likewise. */
    refusedPart: (key: "start" | "end") =>
      refused?.startsWith(`${key}.`)
        ? refused.slice(key.length + 1)
        : undefined,
    focused,
    /** A refused field hasn't taken focus yet. */
    seeking: refused !== undefined,
    /** Editing an existing manga rather than adding one. */
    editing: !!editKey,
    save: () => void save(),
    /** Save is looking for the same manga elsewhere. */
    busy,
    close: () => navigation.goBack(),
    /** Web's own dismiss, which asks before `close` like the others. */
    guard: leave.guard,
    dialog: leave.dialog,
    twinDialog: twinDialog(twin, {
      close: () => setTwin(undefined),
      open: (key) => leaveFor(mangaHref(key)),
      keep: (links) => void keep(links),
    }),
  };
}
