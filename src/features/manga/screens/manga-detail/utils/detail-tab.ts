export type DetailTab = "chapters" | "discussions" | "reviews";

export const DETAIL_TABS: { key: DetailTab; label: string }[] = [
  { key: "chapters", label: "Chapters" },
  { key: "discussions", label: "Discussions" },
  { key: "reviews", label: "Reviews" },
];

/** `?tab=discussions` or `?tab=reviews` opens that tab; anything else Chapters. */
export const toTab = (param: string | string[] | undefined): DetailTab =>
  DETAIL_TABS.find(({ key }) => key !== "chapters" && key === param)?.key ??
  "chapters";

/** For `router.setParams`: Chapters leaves `tab` out of the URL. */
export const tabParams = (tab: DetailTab) => ({
  tab: tab === "chapters" ? undefined : tab,
});

/** The native switch's labels: Chapters carries the count its heading had. */
export const tabLabels = (total: number) =>
  DETAIL_TABS.map(({ key, label }) =>
    key === "chapters" && total > 0 ? `${label} (${total})` : label,
  );
