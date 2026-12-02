import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";

/**
 * Chapter offset…, for a source's matched page (`url`) whose offset the user
 * can change (`offsetEditable` in `season-offsets.ts`): only a matched page
 * has numbers to shift.
 */
export const offsetItems = (
  url: string | undefined,
  editable: boolean,
  onPress: () => void,
): MenuAction[] =>
  url && editable
    ? [{ label: "Chapter offset…", icon: Icons.chapterOffset, onPress }]
    : [];
