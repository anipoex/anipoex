import { Tabs } from "panelui-web/tabs";
import type { ReactNode } from "react";
import {
  type SearchParams,
  withSource,
} from "@/features/manga/utils/search-params";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";
import { SOURCES } from "./constants";

export interface SearchSourceProps {
  params: SearchParams;
  onChange: (next: SearchParams) => void;
  /** What sits under the switch, in the same header. */
  children?: ReactNode;
}

/** Which site the text searches; none where MangaUpdates is out of reach. */
export function SearchSource({
  params,
  onChange,
  children,
}: SearchSourceProps) {
  if (!canReachMangaUpdates || params.recommended || params.link)
    return children;
  return (
    <>
      <Tabs
        value={params.source ?? "anilist"}
        onValueChange={(value) =>
          onChange(
            withSource(params, SOURCES.find((s) => s.value === value)?.source),
          )
        }
        className="pt-4"
        variant="pills"
      >
        <Tabs.List aria-label="Search on">
          {SOURCES.map(({ value, label }) => (
            <Tabs.Trigger key={value} value={value}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>
      {children}
    </>
  );
}
