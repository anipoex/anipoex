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
 * The manga's prequel in print that a source could number on from: not a
 * novel's or a one-shot's chapters, nor a spin-off that started after the
 * manga (`start`) did.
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
