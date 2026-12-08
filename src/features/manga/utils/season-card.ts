import type { MediaListStatus } from "@/graphql/types.generated";
import { MANGA_STATUSES, PUBLICATION_STATUSES } from "../constants";
import type { NextSeason } from "./next-seasons";

/** A sequel on the user's list. */
export interface Listed {
  status: MediaListStatus;
  progress: number;
}

export interface SeasonCardRow {
  id: number;
  title: string;
  cover?: string;
  line: string;
  /** The row spoken: no abbreviations, and says when it isn't listed. */
  label: string;
}

/** The finished manga's sequels as its detail shows them. */
export interface SeasonCard {
  heading: string;
  rows: SeasonCardRow[];
  /** Add to Planning and hiding act on it: the first not listed with chapters. */
  target?: SeasonCardRow;
}

const chapters = (count: number) =>
  `${count} ${count === 1 ? "chapter" : "chapters"}`;

/**
 * A hidden sequel goes unless listed; nothing left, no card. One sequel no
 * source reaches yet is a quiet "not on your sources" link.
 */
export function seasonCard(
  seasons: NextSeason[],
  listed: (id: number) => Listed | undefined,
  hidden: (id: number) => boolean,
): SeasonCard | undefined {
  const shown = seasons.filter((s) => listed(s.node.id) || !hidden(s.node.id));
  if (!shown.length) return undefined;
  const many = shown.length > 1;
  let target: SeasonCardRow | undefined;
  const rows = shown.map(({ node, from, to, count }): SeasonCardRow => {
    const entry = listed(node.id);
    const status = node.status ? PUBLICATION_STATUSES[node.status] : undefined;
    const title = node.title?.userPreferred ?? "";
    let line: string;
    let spoken: (string | undefined)[];
    if (entry) {
      const listStatus = MANGA_STATUSES[entry.status];
      const [shown, said] = many
        ? [`ch. ${from}–${to}`, `chapters ${from} to ${to}`]
        : entry.progress
          ? [`c.${entry.progress}`, `chapter ${entry.progress}`]
          : [];
      line = [listStatus, shown].filter(Boolean).join(" · ");
      spoken = [listStatus, said];
    } else if (count > 0) {
      line = `${chapters(count)} past ch. ${from - 1}`;
      spoken = [
        "not on your list",
        status,
        `${chapters(count)} after chapter ${from - 1}`,
      ];
    } else {
      line = "Not on your sources yet";
      spoken = ["not on your list", line.toLowerCase()];
    }
    const row = {
      id: node.id,
      title,
      cover: node.coverImage?.medium ?? undefined,
      line,
      label: [title, ...spoken].filter(Boolean).join(", "),
    };
    if (!entry && count > 0 && !target) target = row;
    return row;
  });
  const quiet = !many && !target && !listed(shown[0].node.id);
  return {
    heading: many
      ? `Continues in ${shown.length} entries`
      : quiet
        ? "Sequel on AniList"
        : "Next season",
    rows,
    target,
  };
}
