import {
  Row,
  TextButton,
  TooltipBox,
  type TooltipBoxRef,
} from "@expo/ui/jetpack-compose";
import { useRef } from "react";
import { AccessibilityInfo } from "react-native";
import { IconButton } from "@/components/native/jetpack-compose/icon-button";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { InfoPopoverProps } from "./info-popover";

/** M3's rich tooltip from an info button: a tap opens it, it stays until dismissed. */
export function InfoPopover({
  label,
  title,
  text,
  items,
  note,
  warning,
}: InfoPopoverProps) {
  const tooltip = useRef<TooltipBoxRef>(null);
  const tint = useThemeColor("warning-foreground");
  const m3 = useThemeM3Colors();
  const body = [text, items?.map((item) => `• ${item}`).join("\n"), note]
    .filter(Boolean)
    .join("\n\n");
  // TalkBack never reads M3's tooltip as it opens, nor reaches it by swiping.
  const show = () => {
    // Not after `show()`: a persistent tooltip's resolves only on dismiss.
    void tooltip.current?.show();
    AccessibilityInfo.announceForAccessibility(
      [title, body].filter(Boolean).join(". "),
    );
  };

  return (
    <TooltipBox ref={tooltip} isPersistent>
      <TooltipBox.RichTooltip>
        {title && (
          <TooltipBox.RichTooltip.Title>
            <Text style={{ typography: "titleSmall" }}>{title}</Text>
          </TooltipBox.RichTooltip.Title>
        )}
        <TooltipBox.RichTooltip.Text>
          <Text style={{ typography: "bodyMedium" }}>{body}</Text>
        </TooltipBox.RichTooltip.Text>
      </TooltipBox.RichTooltip>
      {warning ? (
        <TextButton
          onClick={show}
          colors={{ contentColor: tint }}
          contentPadding={{ start: 0, end: 8 }}
        >
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 6 }}
          >
            <Icon name={Icons.info} size={18} color="inherit" />
            <Text style={{ typography: "bodyMedium" }} color={tint}>
              {warning}
            </Text>
          </Row>
        </TextButton>
      ) : (
        <IconButton onClick={show} colors={{ contentColor: m3.onSurface }}>
          <Icon name={Icons.info} accessibilityLabel={label} color="inherit" />
        </IconButton>
      )}
    </TooltipBox>
  );
}
