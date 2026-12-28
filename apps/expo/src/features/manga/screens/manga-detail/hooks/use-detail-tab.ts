import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue } from "react";
import { usePicked } from "@/hooks/use-picked";
import { type DetailTab, tabParams, toTab } from "../utils/detail-tab";

/**
 * The detail's tab, kept in the URL; a switch replaces the history entry. The
 * switch shows `picked` at once, and the list follows with `shown`.
 */
export function useDetailTab() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const router = useRouter();
  const [picked, setTab] = usePicked(toTab(tab), (next: DetailTab) =>
    router.setParams(tabParams(next)),
  );

  return { picked, shown: useDeferredValue(picked), setTab };
}
