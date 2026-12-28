import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";

/** Only a matched page (`url`) has numbers to shift. */
export const offsetItems = (
  url: string | undefined,
  editable: boolean,
  onPress: () => void,
): MenuAction[] =>
  url && editable
    ? [{ label: "Chapter offset…", icon: Icons.chapterOffset, onPress }]
    : [];
