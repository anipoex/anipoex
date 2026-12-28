import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { isModifiedClick } from "@/components/layout/tabs/hooks/use-tab-press";
import { Icon, Icons } from "@/components/ui/icon";
import { PRESS } from "@/components/ui/press";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { hideWithUndo, useSeasonCard } from "./hooks/use-season-card";

export interface SeasonCardProps {
  manga: MangaDetail;
}

/**
 * A finished manga's sequel, under its tracking: each row one link, Add to
 * Planning and hiding for the one not on the list.
 */
export function SeasonCard({ manga }: SeasonCardProps) {
  const card = useSeasonCard(manga);
  const router = useRouter();
  const wide = useBreakpoint().isAtLeast("md");
  const root = useRef<HTMLElement>(null);
  // The sequel just added: its row takes the focus once it shows as listed.
  const [added, setAdded] = useState<number>();
  const target = card?.target?.id;
  useEffect(() => {
    if (added === undefined || target === added) return;
    setAdded(undefined);
    root.current
      ?.querySelector<HTMLElement>(`[data-sequel="${added}"]`)
      ?.focus();
  }, [added, target]);
  if (!card) return null;
  const { heading, rows } = card;
  // A single sequel to add gets the large cover, as Home's cards.
  const large = rows.length === 1 && !!card.target;

  const hide = (id: number, title: string) => {
    const el = root.current;
    // The focus goes to the next row, or to Tracking above when the card goes.
    const next =
      el?.querySelector<HTMLElement>(
        `[data-sequel]:not([data-sequel="${id}"])`,
      ) ?? (el?.previousElementSibling as HTMLElement | null);
    hideWithUndo(id, wide ? title : undefined);
    requestAnimationFrame(() => next?.focus());
  };

  return (
    <View
      ref={root as never}
      className="border-border gap-3 rounded-2xl border p-4"
    >
      <View className="flex-row items-center gap-2">
        <Typography
          type="small"
          weight="semibold"
          muted
          role="heading"
          aria-level={3}
          className="flex-1"
        >
          {heading}
        </Typography>
        {card.target && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Hide ${card.target.title}`}
            onClick={() =>
              card.target && hide(card.target.id, card.target.title)
            }
            className="-my-1.5"
          >
            <Icon name={Icons.close} size={16} />
          </Button>
        )}
      </View>
      {rows.map((row) => (
        <Pressable
          key={row.id}
          role="link"
          // An href, so a modified or middle click opens a new tab.
          {...{
            href: mangaHref(mangaKey("anilist", row.id)),
            dataSet: { sequel: row.id },
          }}
          aria-label={row.label}
          onPress={(event) => {
            if (isModifiedClick(event as unknown as MouseEvent)) return;
            event.preventDefault();
            router.push(mangaHref(mangaKey("anilist", row.id)));
          }}
          className={cn("flex-row items-center gap-3 rounded-lg", PRESS)}
        >
          {/* expo-image drops an empty alt; the row's label names the link. */}
          <View aria-hidden>
            <Image
              source={row.cover}
              contentFit="cover"
              className={cn(
                "bg-muted aspect-2/3 rounded-sm",
                large ? "w-14" : "w-8",
              )}
            />
          </View>
          <View className="min-w-0 flex-1 gap-0.5">
            <Typography type="small" weight="semibold" numberOfLines={2}>
              {row.title}
            </Typography>
            <Typography type="body-xs" muted numberOfLines={2}>
              {row.line}
            </Typography>
          </View>
          <Icon name={Icons.chevronRight} muted />
        </Pressable>
      ))}
      {card.target && (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Add to Planning, ${card.target.title}`}
          onClick={() => {
            if (!card.target) return;
            setAdded(card.target.id);
            void addToPlanning(card.target.id);
          }}
          className="self-start"
        >
          <Icon name={Icons.add} size={14} />
          Add to Planning
        </Button>
      )}
    </View>
  );
}
