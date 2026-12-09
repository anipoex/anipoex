import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { useRef } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useHiddenSequels } from "./hooks/use-hidden-sequels";

export interface HiddenSequelsProps {
  manga: MangaDetail;
}

/** Under Next season: the sequels hidden from the card, with Show. */
export function HiddenSequels({ manga }: HiddenSequelsProps) {
  const hidden = useHiddenSequels(manga);
  const root = useRef<HTMLElement>(null);
  if (!hidden) return null;

  const show = () => {
    const selector = `[data-sequel="${hidden.sequels[0].id}"]`;
    // Taken now: the row unmounts with Show, and its ref with it.
    const detail = root.current?.closest("[data-detail]");
    hidden.show();
    // Focus follows to the sequel's row in this detail's card.
    requestAnimationFrame(() => {
      detail?.querySelector<HTMLElement>(selector)?.focus();
    });
  };

  return (
    <View ref={root as never} className="flex-row items-center gap-2 px-4 py-2">
      <View aria-hidden>
        <Icon name={Icons.exclude} size={16} muted />
      </View>
      <View className="min-w-0 flex-1">
        <Typography type="body-xs" muted>
          Hidden: {hidden.text}
        </Typography>
        {hidden.titles && (
          <Typography type="body-xs" muted>
            {hidden.titles}
          </Typography>
        )}
      </View>
      <Button
        variant="outline"
        size="sm"
        aria-label={hidden.label}
        onClick={show}
      >
        Show
      </Button>
    </View>
  );
}
