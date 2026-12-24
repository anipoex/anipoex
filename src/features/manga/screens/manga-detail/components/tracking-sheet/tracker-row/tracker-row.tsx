import { Image } from "expo-image";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import type { Tracker } from "@/features/trackers/tracker";
import { useTrackerRow } from "./hooks/use-tracker-row";

const TONE = {
  warning: "text-warning-foreground",
  destructive: "text-destructive",
};

export interface TrackerRowProps {
  tracker: Tracker;
  manga: MangaDetail;
  /** In one of the user's lists. */
  tracked: boolean;
  isPresented: boolean;
  /** Closes the sheet, as an action opens another screen. */
  onLeave: () => void;
}

/** Whether the manga's saves reach the user's list on the tracker. */
export function TrackerRow(props: TrackerRowProps) {
  const { name, logo } = props.tracker;
  const row = useTrackerRow(props);
  if (!row) return null;

  const button = (
    <Button
      variant="outline"
      size="lg"
      className="mt-3 h-auto min-h-11 w-full justify-start gap-3 py-2 whitespace-normal"
      onClick={row.onPress}
    >
      <Image source={logo} className="size-4" aria-hidden />
      <Typography type="body-sm" weight="medium">
        {name}
      </Typography>
      <Typography
        type="body-sm"
        muted={!row.tone}
        className={cn("min-w-0 flex-1 text-right", row.tone && TONE[row.tone])}
      >
        {row.text}
      </Typography>
      {row.busy ? (
        <Loader size="sm" />
      ) : (
        <Icon
          name={row.onPress ? Icons.chevronRight : Icons.chevronDown}
          size={16}
        />
      )}
    </Button>
  );

  return (
    <>
      {row.onPress ? (
        button
      ) : (
        <Menu items={row.menu} align="end">
          {button}
        </Menu>
      )}
      {row.dialog}
    </>
  );
}
