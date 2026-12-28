import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { viewer$ } from "@/features/auth/state/viewer";
import { sendPending } from "@/features/manga/state/send-pending";
import { session$ } from "@/state/session";
import type { SectionId } from "../constants";
import type { HomeSectionsQuery } from "../graphql/home-sections.generated";
import { HomeSectionsDocument } from "../graphql/home-sections.generated";
import {
  clearSections,
  sectionFailedAt$,
  sectionKey,
  sendFirstWith,
  showSections,
} from "../state/section-refresh";
import { sectionVariables } from "../utils/section-variables";
import { fromAniList } from "../utils/stale-sections";

sendFirstWith(sendPending);

/**
 * Reads every visible section from the cache; `section-refresh` asks AniList
 * for each stale one. Each `HomeSection` takes its own part and loading.
 */
export function useHomeSections(visible: SectionId[]): {
  data: HomeSectionsQuery | undefined;
  /** Every AniList section shown failed and none is cached, or no viewer. */
  error: boolean;
} {
  const userId = useValue(session$.user)?.id;
  // Keyed on the ids: a new array with the same ids is the same query.
  const key = visible.join();
  const ids = useMemo(
    () => (key ? (key.split(",") as SectionId[]) : []),
    [key],
  );
  const variables = useMemo(
    () => (userId == null ? null : sectionVariables(ids, userId, new Date())),
    [ids, userId],
  );

  const { data } = useQuery(
    HomeSectionsDocument,
    variables == null
      ? skipToken
      : { variables, fetchPolicy: "cache-only", returnPartialData: true },
  );

  useFocusEffect(
    useCallback(() => {
      if (userId == null) return;
      const mine = { ids, userId };
      showSections(mine);
      return () => clearSections(mine);
    }, [ids, userId]),
  );

  const failed = useValue(() => {
    const remote = ids.filter(fromAniList);
    return (
      userId != null &&
      remote.length > 0 &&
      remote.every((id) => sectionFailedAt$[sectionKey(userId, id)].get())
    );
  });

  // The first sign-in couldn't load the viewer: no section can be asked for
  const noViewer = useValue(
    () =>
      !!session$.token.get() && !session$.user.get() && !!viewer$.failed.get(),
  );

  const loaded = data && Object.keys(data).length > 0;
  return {
    data: (loaded ? data : undefined) as HomeSectionsQuery | undefined,
    error: (failed && !loaded) || noViewer,
  };
}
