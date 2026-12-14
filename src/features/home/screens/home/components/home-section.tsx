import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { SECTIONS, type SectionId } from "@/features/home/constants";
import type { HomeSectionsQuery } from "@/features/home/graphql/home-sections.generated";
import { useContinueReading } from "@/features/home/hooks/use-continue-reading";
import {
  sectionFailedAt$,
  sectionKey,
} from "@/features/home/state/section-refresh";
import {
  sectionActivities,
  sectionGenres,
  sectionMedia,
} from "@/features/home/utils/section-data";
import { useReadingStats } from "@/features/stats/hooks/use-reading-stats";
import { session$ } from "@/state/session";
import { ActivitySection } from "./activity-section";
import { ContinueSection } from "./continue-section";
import { GenreSection } from "./genre-section";
import { HeroSection } from "./hero-section";
import { NewSeasonsSection } from "./new-seasons-section";
import { RailSection } from "./rail-section";
import { ReadNextSection } from "./read-next-section";
import { ReadingSection } from "./reading-section";
import { SectionPlaceholder } from "./section-placeholder";

export interface HomeSectionProps {
  id: SectionId;
  /** Its own part of Home's data, so another section loading leaves it be. */
  value: HomeSectionsQuery[keyof HomeSectionsQuery] | undefined;
  /** Whether it shows a skeleton until it loads. */
  skeleton?: boolean;
}

/**
 * The list a section shows, or its genres; undefined until it loads. A rail's
 * `Page` comes back partial, without its list, once a sibling rail lands.
 */
const list = (value: HomeSectionProps["value"]): unknown => {
  if (value == null || Array.isArray(value)) return value;
  for (const key of ["media", "mediaList", "activities"])
    if (key in value) return value[key as keyof typeof value];
  return undefined;
};

/** Whether a section's data has anything to show. */
export const hasContent = (value: HomeSectionProps["value"]) => {
  const items = list(value);
  return Array.isArray(items) && items.length > 0;
};

const sameItems = (a: unknown, b: unknown) =>
  a === b ||
  (Array.isArray(a) &&
    Array.isArray(b) &&
    a.length === b.length &&
    a.every((item, i) => item === b[i]));

/**
 * The rails' `Page`s share one cache field, so another rail landing rebuilds
 * this one's with the same items: compare what it shows instead.
 */
const sameSection = (a: HomeSectionProps, b: HomeSectionProps) =>
  a.id === b.id &&
  a.skeleton === b.skeleton &&
  sameItems(list(a.value), list(b.value));

/** One section of Home, on every platform: its data, else a placeholder. */
export const HomeSection = memo(function HomeSection({
  id,
  value,
  skeleton = true,
}: HomeSectionProps) {
  const { kind, params, title, community } = SECTIONS[id];
  const viewerId = useValue(() => session$.user.get()?.id);
  const failed = useValue(
    () =>
      viewerId != null && !!sectionFailedAt$[sectionKey(viewerId, id)].get(),
  );
  if (kind === "continue") return <ContinueReading />;
  if (kind === "read-next") return <ReadNextSection title={title} />;
  if (kind === "seasons") return <NewSeasonsSection title={title} />;
  if (kind === "reading")
    return <YourReading skeleton={skeleton && viewerId != null && !failed} />;
  // Not in the cache yet (`@include` omits a section just turned on)
  if (list(value) === undefined)
    return skeleton && viewerId != null && !failed ? (
      <SectionPlaceholder id={id} />
    ) : null;
  const data = { [id]: value } as HomeSectionsQuery;

  switch (kind) {
    case "hero":
    case "rail": {
      const media = sectionMedia(data, id);
      if (!media.length) return null;
      return kind === "hero" ? (
        <HeroSection title={title} media={media} params={params} />
      ) : (
        <RailSection
          title={title}
          media={media}
          params={params}
          community={community}
        />
      );
    }
    case "genres": {
      const genres = sectionGenres(data);
      return genres.length ? (
        <GenreSection title={title} genres={genres} />
      ) : null;
    }
    case "activity": {
      const activities = sectionActivities(
        data,
        id as "following" | "global",
        viewerId,
      );
      return activities.length ? (
        <ActivitySection title={title} activities={activities} />
      ) : null;
    }
  }
}, sameSection);

/** Its own component, so its queries run only while the section is on. */
function ContinueReading() {
  const items = useContinueReading();
  return items.length ? (
    <ContinueSection title={SECTIONS.continue.title} items={items} />
  ) : null;
}

/** Its own component: it reads the stats only while the section is on. */
function YourReading({ skeleton }: { skeleton: boolean }) {
  const stats = useReadingStats();
  if (!stats) return skeleton ? <SectionPlaceholder id="reading" /> : null;
  return <ReadingSection title={SECTIONS.reading.title} stats={stats} />;
}
