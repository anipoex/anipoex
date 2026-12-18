import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import {
  addMangaHref,
  trackHref,
} from "@/features/local-catalog/utils/add-href";
import {
  emptyForm,
  entryFrom,
  formErrors,
  type MangaForm,
} from "@/features/local-catalog/utils/manga-form";
import { useConfirmLeave } from "@/features/manga/hooks/use-confirm-leave";
import { useSheetOver } from "@/features/manga/hooks/use-sheet-over";
import { localCatalog } from "@/features/manga/utils/catalog";
import {
  keyParts,
  type MangaKey,
  mangaHref,
} from "@/features/manga/utils/manga-key";
import { customName, parseList } from "@/features/manga/utils/parse-list";
import { MediaListStatus } from "@/graphql/types.generated";
import { announce } from "@/utils/announce";
import { failed } from "@/utils/haptics";
import { DISCARD } from "../constants";

type Params = { title?: string; list?: string };

const PLANNING = MediaListStatus.Planning;

/** The add sheet's form; Save holds the manga and opens its detail. */
export function useAddManga() {
  const navigation = useNavigation();
  const router = useRouter();
  const { title, list: rawList } = useLocalSearchParams<Params>();
  // parseList reads anything else as Reading; an unknown list here is none.
  const list = rawList === parseList(rawList) ? parseList(rawList) : undefined;
  useSheetOver(
    (state) => state.index > 0,
    "/manga",
    addMangaHref({ title, list }),
  );

  const [form, setForm] = useState(() => emptyForm(title ?? ""));
  // Errors show once Save was tried, then follow the typing.
  const [tried, setTried] = useState(false);
  const errors = formErrors(form);
  const valid = Object.keys(errors).length === 0;
  const edited = JSON.stringify(form) !== JSON.stringify(emptyForm(title));
  const leave = useConfirmLeave(edited ? DISCARD : undefined);

  // A replace is a removal too: it runs once `release` has let the screen go.
  const [added, setAdded] = useState<{ key: MangaKey; track: boolean }>();
  useEffect(() => {
    if (added && navigation.isFocused())
      router.replace(added.track ? trackHref(added.key) : mangaHref(added.key));
  }, [added, navigation, router]);

  const save = async () => {
    if (added) return;
    if (!valid) {
      setTried(true);
      failed();
      announce(Object.values(errors)[0] ?? "");
      return;
    }
    try {
      const key = localCatalog.add((id) => entryFrom(form, { id }));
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
      setAdded({ key, track: !list });
      leave.release();
    } catch (error) {
      failed();
      toast.error((error as Error).message);
    }
  };

  return {
    form,
    set: <K extends keyof MangaForm>(key: K, value: MangaForm[K]) =>
      setForm((current) => ({ ...current, [key]: value })),
    errors: tried ? errors : {},
    save: () => void save(),
    close: () => navigation.goBack(),
    /** Web's own dismiss, which asks before `close` like the others. */
    guard: leave.guard,
    dialog: leave.dialog,
  };
}
