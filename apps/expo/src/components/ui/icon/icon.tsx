import type {
  Icon as IconBase,
  IconName as IconBaseName,
  IconProps as IconBaseProps,
  IconSelectSpec as IconBaseSelectSpec,
} from "@expo/ui";
import { Lucide } from "@react-native-vector-icons/lucide";
import type { SFSymbol } from "expo-symbols";
import type { ImageSourcePropType } from "react-native";
import TextAncestorContext from "react-native-web/dist/exports/Text/TextAncestorContext";
import { withUniwind } from "uniwind";
import { useThemeColor } from "@/hooks/use-theme-color";

type LucideName = React.ComponentProps<typeof Lucide>["name"];

export type IconName =
  | IconBaseName
  | LucideName
  | {
      ios: SFSymbol;
      android: ImageSourcePropType;
      web: LucideName;
    };

export interface IconExtendProps {
  muted?: boolean;
  /**
   * Renders a `span`, for an icon inside a `<p>` (a badge in a description).
   * @platform web
   */
  inline?: boolean;
}

export interface IconProps
  extends Omit<IconBaseProps, "name">,
    IconExtendProps {
  name: IconName;
}

/** 18 by default, as on iOS; Android keeps Material's 24dp. */
function IconRootBase({
  name,
  muted,
  inline,
  color,
  size = 18,
  ...props
}: IconProps) {
  const mutedForeground = useThemeColor("muted-foreground");
  const glyph = (
    <Lucide
      name={
        typeof name === "object" && "web" in name
          ? name.web
          : (name as LucideName)
      }
      color={muted ? mutedForeground : (color ?? "inherit")}
      size={size}
      {...props}
    />
  );

  // react-native-web's Text is a div unless it sits in another Text.
  return inline ? (
    <TextAncestorContext value>{glyph}</TextAncestorContext>
  ) : (
    glyph
  );
}

const IconRoot = withUniwind(IconRootBase, {
  style: {
    fromClassName: "className",
  },
  color: {
    fromClassName: "className",
    styleProperty: "color",
  },
});

export interface IconSelectSpec extends IconBaseSelectSpec {
  web?: LucideName;
}

/**
 * Returns `spec.web` typed like the native `Icon.select`, so it fits props like
 * `Stack.Toolbar.Button`'s `icon`; the web toolbar casts it back.
 */
const select = (spec: IconSelectSpec) =>
  spec.web as unknown as ReturnType<typeof IconBase.select>;

export const Icon = Object.assign(IconRoot, {
  select,
});
