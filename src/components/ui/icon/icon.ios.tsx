import { Icon as IconBase, type IconProps } from "@expo/ui";
import {
  accessibilityRemoveTraits,
  foregroundStyle,
} from "@expo/ui/swift-ui/modifiers";
import { EnsureHost } from "../host";
import type { IconExtendProps } from "./icon";

function IconRoot({
  muted,
  color,
  modifiers,
  size = 18,
  ...props
}: IconProps & IconExtendProps) {
  const tint =
    color === "inherit" ? null : muted ? "secondary" : color ? null : "primary";

  return (
    <EnsureHost matchContents>
      <IconBase
        modifiers={[
          // iOS marks `checkmark` symbols selected, and the row or button around
          // takes it in: only its owner says what is selected.
          accessibilityRemoveTraits(["isSelected"]),
          ...(tint ? [foregroundStyle(tint)] : []),
          ...(modifiers ?? []),
        ]}
        color={muted || color === "inherit" ? undefined : color}
        size={size}
        {...props}
      />
    </EnsureHost>
  );
}

export const Icon = Object.assign(IconRoot, {
  select: IconBase.select,
});
