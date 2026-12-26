import { useCallback, useEffect, useState } from "react";
import type { SourcePage } from "@/features/extensions";
import { loadPage } from "../../../utils/load-page";

/**
 * The page's image file: its own when downloaded, else what the source's
 * client fetched (`runtime.pageImage`); none while it downloads.
 */
export function usePageUri(sourceId: string, page: SourcePage) {
  // The failed page: a reload brings new page objects, mounting fresh images.
  const [failed, setFailed] = useState<SourcePage>();
  const [image, setImage] = useState<{ page: SourcePage; uri: string }>();

  useEffect(() => {
    if (page.local) return;
    let current = true;
    loadPage(sourceId, page).then(
      (uri) => {
        if (current) setImage({ page, uri });
      },
      (error) => {
        if (!current) return;
        console.warn(`Page ${page.index + 1} didn't load: ${error}`);
        setFailed(page);
      },
    );
    return () => {
      current = false;
    };
  }, [sourceId, page]);

  const drawn = useCallback(
    () => setFailed((f) => (f === page ? f : undefined)),
    [page],
  );

  const uri = page.local
    ? page.imageUrl
    : image?.page === page
      ? image.uri
      : undefined;
  return {
    uri,
    failed: failed === page,
    /** It failed before a reload replaced it, and its new image hasn't drawn. */
    wasFailed: !!failed && failed !== page,
    fail: () => setFailed(page),
    /** The image drew: a failure before it is over. */
    drawn,
  };
}
