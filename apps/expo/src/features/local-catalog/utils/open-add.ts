import { router } from "expo-router";
import { toast } from "@/components/ui/toast";
import type { ListKey } from "@/features/manga/utils/parse-list";
import { settings$ } from "@/state/settings";
import { localCatalog$ } from "../state/local-catalog";
import { addMangaHref } from "./add-href";

/** The add sheet; Sync when no catalog gist is chosen, a note until it loads. */
export function openAdd(params: { title?: string; list?: ListKey } = {}) {
  if (!localCatalog$.docs.peek()) {
    if (settings$.localCatalog.gistId.peek()) {
      toast.info("Your catalog hasn't loaded yet. Try again once it syncs");
      return;
    }
    toast.info("Choose a local catalog to add manga to");
    router.push("/settings/sync");
    return;
  }
  router.push(addMangaHref(params));
}
