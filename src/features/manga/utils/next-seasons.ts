import { MediaStatus } from "@/graphql/types.generated";
import { dayOf, type PrequelNode, sequelOf } from "./prequels";

type Relations = Parameters<typeof sequelOf>[0];

/** A sequel, with where it falls in the finished manga's count. */
export interface NextSeason {
  node: PrequelNode;
  /** Its first chapter in the finished manga's count: 82 after 81. */
  from: number;
  /** Its last there: `from` plus its total once finished, else the source's last. */
  to: number;
  /** Its chapters the sources carry. */
  count: number;
}

/** How many sequels on from a finished manga a page is followed through. */
export const SEQUEL_DEPTH = 3;

/**
 * The sequels a source's chapters past a finished manga's `end` run into, up to
 * its `last`, nearest first. The next one's relations are only read
 * (`relationsOf`), and only when the page passes this one's total too:
 * `missing` names the sequel whose relations aren't known.
 */
export function nextSeasons(
  relations: Relations,
  start: number | undefined,
  end: number,
  last: number,
  relationsOf: (id: number) => Relations,
): { seasons: NextSeason[]; missing?: number } {
  const seasons: NextSeason[] = [];
  let node = sequelOf(relations, start);
  let from = end + 1;
  // The depth also stops a loop in AniList's relations.
  while (node && seasons.length < SEQUEL_DEPTH) {
    const total =
      node.status === MediaStatus.Finished ? node.chapters : undefined;
    const to = total ? from + total - 1 : Math.max(from - 1, last);
    seasons.push({
      node,
      from,
      to,
      count: Math.max(0, Math.min(to, last) - from + 1),
    });
    if (!total || last <= to) break;
    const next = relationsOf(node.id);
    if (!next) return { seasons, missing: node.id };
    node = sequelOf(next, dayOf(node.startDate));
    from = to + 1;
  }
  return { seasons };
}
