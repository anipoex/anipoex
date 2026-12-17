import { useFragment } from "@apollo/client/react";
import { useMemo } from "react";
import { MangaCommunityFragmentDoc } from "@/features/manga/graphql/manga-fragments.generated";
import { toCommunity } from "../utils";

/** The detail query's community fields, watched apart from the screen. */
export function useCommunity(id: number | null) {
  const media = useFragment({
    fragment: MangaCommunityFragmentDoc,
    fragmentName: "MangaCommunity",
    from: id == null ? null : { __typename: "Media", id },
  });

  const community = useMemo(() => toCommunity(media.data), [media.data]);
  // Fields a list cached are there before the detail's own arrive.
  return { ...community, complete: media.complete };
}
