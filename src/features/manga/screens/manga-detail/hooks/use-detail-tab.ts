import { useLocalSearchParams, useRouter } from "expo-router";
import { type DetailTab, tabParams, toTab } from "../utils/detail-tab";

/** The detail's tab, kept in the URL; a switch replaces the history entry. */
export function useDetailTab() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();

  return [
    toTab(tab),
    (next: DetailTab) => router.setParams(tabParams(next)),
  ] as const;
}
