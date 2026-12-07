export type DetailTab = "chapters" | "community";

export const DETAIL_TABS: { key: DetailTab; label: string }[] = [
  { key: "chapters", label: "Chapters" },
  { key: "community", label: "Community" },
];

/** `?tab=community` opens Community; anything else is Chapters. */
export const toTab = (param: string | string[] | undefined): DetailTab =>
  param === "community" ? "community" : "chapters";

/** For `router.setParams`: Chapters leaves `tab` out of the URL. */
export const tabParams = (tab: DetailTab) => ({
  tab: tab === "community" ? tab : undefined,
});

/** The native switch's labels: Chapters carries the count its heading had. */
export const tabLabels = (total: number) =>
  DETAIL_TABS.map(({ key, label }) =>
    key === "chapters" && total > 0 ? `${label} (${total})` : label,
  );
