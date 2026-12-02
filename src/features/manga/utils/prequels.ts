import {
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

/** The manga's prequel in print; a novel's chapters aren't the comic's. */
export const prequelOf = (media: Relations) =>
  media?.relations?.edges?.find(
    (edge) =>
      edge?.relationType === MediaRelation.Prequel &&
      edge.node?.type === MediaType.Manga &&
      edge.node.format !== MediaFormat.Novel,
  )?.node ?? undefined;

/** A prequel as stored; none without a chapter total, which counts nothing. */
export function toPrequel(node: PrequelNode): Prequel | undefined {
  if (!node.chapters) return undefined;
  const titles = [
    node.title?.romaji,
    node.title?.english,
    node.title?.native,
    ...(node.synonyms ?? []),
  ].filter((title): title is string => !!title);
  return { id: node.id, titles, chapters: node.chapters };
}
