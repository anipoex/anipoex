import { useEffect } from "react";
import { refreshViewer } from "../state/viewer";

/** Loads the viewer at launch when it's missing or outdated. */
export function useRefreshViewer() {
  useEffect(refreshViewer, []);
}
