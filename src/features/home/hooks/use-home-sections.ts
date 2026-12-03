import { skipToken, useQuery } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { sendPending } from "@/features/manga/state/send-pending";
import { session$ } from "@/state/session";
import type { SectionId } from "../constants";
import type { HomeSectionsQuery } from "../graphql/home-sections.generated";
import { HomeSectionsDocument } from "../graphql/home-sections.generated";
import {
  clearSections,
  retry,
  sectionFailedAt$,
  sectionKey,
  sendFirstWith,
  showSections,
} from "../state/section-refresh";
import { sectionVariables } from "../utils/section-variables";

sendFirstWith(sendPending);

/**
 * Reads every visible section from the cache; `section-refresh` asks AniList
 * for each stale one. Each `HomeSection` takes its own part and loading.
 */
export function useHomeSections(visible: SectionId[]): {
  data: HomeSectionsQuery | undefined;
  error: boolean;
  refetch: () => void;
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

  const error = useValue(
    () =>
      userId != null &&
      ids.some((id) => sectionFailedAt$[sectionKey(userId, id)].get()),
  );

  return {
    data: (data && Object.keys(data).length > 0 ? data : undefined) as
      | HomeSectionsQuery
      | undefined,
    error,
    refetch: retry,
  };
}
