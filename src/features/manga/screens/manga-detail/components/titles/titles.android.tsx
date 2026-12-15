import {
  Column,
  Row,
  TooltipBox,
  type TooltipBoxRef,
} from "@expo/ui/jetpack-compose";
import {
  clickable,
  fillMaxWidth,
  height,
  padding,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useRef } from "react";
import { role } from "@/components/native/jetpack-compose/role";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { copyText } from "@/utils/copy-url";
import type { TitlesProps } from "./titles";

// shortcut: past 6 rows the list takes a fixed height and scrolls, since
// @expo/ui has no heightIn; register one in modules/modifiers to cap it.
const ROWS_BEFORE_SCROLL = 6;
const SCROLL_HEIGHT = 360;

/** M3's rich tooltip from the titles line, one row to copy per title. */
export function Titles({ titles }: TitlesProps) {
  const tooltip = useRef<TooltipBoxRef>(null);
  const m3 = useThemeM3Colors();
  if (titles.length < 2) return null;

  const copy = (title: string) => {
    void tooltip.current?.dismiss();
    copyText(title, "title");
  };

  return (
    <TooltipBox ref={tooltip} isPersistent focusable>
      <TooltipBox.RichTooltip>
        <TooltipBox.RichTooltip.Title>
          <Text style={{ typography: "titleSmall" }}>Titles</Text>
        </TooltipBox.RichTooltip.Title>
        <TooltipBox.RichTooltip.Action>
          <Column
            modifiers={
              titles.length > ROWS_BEFORE_SCROLL
                ? [height(SCROLL_HEIGHT), verticalScroll()]
                : []
            }
          >
            {titles.map((row) => (
              <Row
                key={row.title}
                verticalAlignment="center"
                horizontalArrangement={{ spacedBy: 12 }}
                modifiers={[
                  fillMaxWidth(),
                  clickable(() => copy(row.title)),
                  role("button"),
                  padding(0, 8, 0, 8),
                ]}
              >
                <Column modifiers={[weight(1)]}>
                  <Text
                    style={{ typography: "labelSmall" }}
                    color={m3.onSurfaceVariant}
                  >
                    {row.label}
                  </Text>
                  {/* The action slot tints its text primary, as for links. */}
                  <Text
                    style={{ typography: "bodyMedium" }}
                    color={m3.onSurface}
                  >
                    {row.title}
                  </Text>
                </Column>
                <Icon name={Icons.copy} size={18} color={m3.onSurfaceVariant} />
              </Row>
            ))}
          </Column>
        </TooltipBox.RichTooltip.Action>
      </TooltipBox.RichTooltip>
      <Text
        style={{ typography: "bodyMedium" }}
        color={m3.onSurfaceVariant}
        maxLines={1}
        overflow="ellipsis"
        modifiers={[
          clickable(() => void tooltip.current?.show()),
          role("button"),
        ]}
      >
        {titles
          .slice(1)
          .map((row) => row.title)
          .join(" · ")}
      </Text>
    </TooltipBox>
  );
}
