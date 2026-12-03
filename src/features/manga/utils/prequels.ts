import {
  type FuzzyDate,
  MediaFormat,
  MediaRelation,
  MediaType,
} from "@/graphql/types.generated";
import type { MangaPrequelsFragment } from "../graphql/manga-fragments.generated";
import type { Prequel } from "../state/season-offsets";

type Relations = Pick<MangaPrequelsFragment, "relations"> | null | undefined;
export type PrequelNode = NonNullable<
  NonNullable<
    NonNullable<
      NonNullable<MangaPrequelsFragment["relations"]>["edges"]
    >[number]
  >["node"]
>;

/** How many prequels back a source page may number on from. */
export const PREQUEL_DEPTH = 3;

/** A date's first possible day in ms; none without a year. */
export const dayOf = (
  date: Pick<FuzzyDate, "year" | "month" | "day"> | null | undefined,
) =>
  date?.year
    ? Date.UTC(date.year, (date.month ?? 1) - 1, date.day ?? 1)
    : undefined;

/**
 * The prequel in print a source could number on from: a spin-off set earlier
 * but started after the manga (`start`) is none.
 */
export const prequelOf = (media: Relations, start?: number) =>
  media?.relations?.edges?.find((edge) => {
    const node = edge?.node;
    const from = dayOf(node?.startDate);
    return (
      edge?.relationType === MediaRelation.Prequel &&
      node?.type === MediaType.Manga &&
      node.format !== MediaFormat.Novel &&
      node.format !== MediaFormat.OneShot &&
      (start === undefined || from === undefined || from <= start)
    );
  })?.node ?? undefined;

/**
 * Whether AniList lists a sequel in print: only then are a finished manga's
 * chapters past its total another season's, not extras or a wrong total.
 */
export const hasSequel = (media: Relations) =>
  !!media?.relations?.edges?.some(
    (edge) =>
      edge?.relationType === MediaRelation.Sequel &&
      edge.node?.type === MediaType.Manga &&
      edge.node.format !== MediaFormat.Novel &&
      edge.node.format !== MediaFormat.OneShot,
  );

/** A prequel as stored; none without a chapter total, which counts nothing. */
export function toPrequel(node: PrequelNode): Prequel | undefined {
  if (!node.chapters) return undefined;
  const titles = [
    node.title?.romaji,
    node.title?.english,
    node.title?.native,
    ...(node.synonyms ?? []),
  ].filter((title): title is string => !!title);
  const start = dayOf(node.startDate);
  const end = dayOf(node.endDate);
  return {
    id: node.id,
    titles,
    chapters: node.chapters,
    ...(start !== undefined && { start }),
    ...(end !== undefined && { end }),
  };
}
