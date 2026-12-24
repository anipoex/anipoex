import type { ViewEvent } from "@expo/ui/jetpack-compose";
import {
  createViewModifierEventListener,
  type ModifierConfig,
} from "@expo/ui/jetpack-compose/modifiers";
import { requireNativeView } from "expo";
import { unstable_useIsNavigating as useIsNavigating } from "expo-router";
import { type ReactNode, useState } from "react";
import type { ColorValue } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFontFamily } from "@/hooks/use-font";

export interface TopAppBarProps {
  title?: string;
  /** Turns the bar into a search app bar; the field filters in place. */
  search?: {
    placeholder?: string;
    /** The field's text: a new one rewrites it, and closing returns to it. */
    text?: string;
    onChangeText: (text: string) => void;
    /** Fires on the keyboard's search key, with the field's text. */
    onSubmit?: (text: string) => void;
    /** Empties the field after a submit, for a search that opens results. */
    clearOnSubmit?: boolean;
  };
  /** Before any scroll; the theme's surface when omitted. */
  containerColor?: ColorValue;
  /**
   * `enterAlways`: the bar and tabs leave as the content scrolls down and
   * return on the way up. M3's `TopAppBarDefaults` names.
   * @default "pinned"
   */
  scrollBehavior?: "pinned" | "enterAlways";
  /** Scrollable tabs under the bar; each content child becomes a page. */
  tabs?: { title: string; count?: number }[];
  /** The page to show; changing it scrolls the pager. */
  page?: number;
  /** Fires once a swipe or tab tap settles on a page, not after `page` moves it. */
  onPageChange?: (index: number) => void;
  /** Start offset of the scrollable tabs, in dp. M3 asks for 52. */
  tabsEdgePadding?: number;
  modifiers?: ModifierConfig[];
  /** `TopAppBar.NavigationIcon`, `.Title`, `.Actions`, then the content or pages. */
  children?: ReactNode;
}

type NativeProps = Omit<TopAppBarProps, "search" | "onPageChange"> & {
  search?: {
    placeholder?: string;
    text?: string;
    clearOnSubmit?: boolean;
  };
  mostRecentEventCount?: number | null;
  fontFamily?: string;
  tabFontFamily?: string;
  topInset?: number;
  startInset?: number;
  endInset?: number;
} & ViewEvent<"onSearchTextChange", { text: string }> &
  ViewEvent<"onSearchSubmit", { text: string }> &
  ViewEvent<"onPageChange", { index: number; eventCount: number }>;

const NativeAppBar = requireNativeView<NativeProps>(
  "TopAppBar",
  "TopAppBarView",
);
// @expo/ui's own slot marker, which it doesn't export.
const SlotView = requireNativeView<{ slotName: string; children: ReactNode }>(
  "ExpoUI",
  "SlotView",
);

/** Apart, as every navigation re-renders it. */
function PagerAppBar({ onPageChange, ...props }: NativeProps) {
  // As RN's TextInput does: tells native a new `page` from an old one. The
  // router sets `page` in a later render, so the count waits for it.
  const [eventCount, setEventCount] = useState(0);
  const navigating = useIsNavigating();

  return (
    <NativeAppBar
      {...props}
      mostRecentEventCount={navigating ? null : eventCount}
      onPageChange={(event) => {
        setEventCount(event.nativeEvent.eventCount);
        onPageChange?.(event);
      }}
    />
  );
}

/**
 * M3 top app bar (`modules/top-app-bar`). With content children it fills its
 * Host and the content scrolls under the bar's tree, so `enterAlways` works.
 */
export function TopAppBar({
  search,
  onPageChange,
  modifiers,
  ...props
}: TopAppBarProps) {
  const fontFamily = useFontFamily("normal");
  // M3 sets tab labels in medium.
  const tabFontFamily = useFontFamily("medium");
  // The bar runs under the status bar; Compose in a Host sees no insets.
  const { top, left, right } = useSafeAreaInsets();

  const AppBar = props.tabs ? PagerAppBar : NativeAppBar;

  return (
    <AppBar
      {...props}
      search={
        search && {
          placeholder: search.placeholder,
          text: search.text,
          clearOnSubmit: search.clearOnSubmit,
        }
      }
      fontFamily={fontFamily}
      tabFontFamily={tabFontFamily}
      topInset={top}
      startInset={left}
      endInset={right}
      modifiers={modifiers}
      {...(modifiers ? createViewModifierEventListener(modifiers) : undefined)}
      onSearchTextChange={({ nativeEvent }) =>
        search?.onChangeText(nativeEvent.text)
      }
      onSearchSubmit={({ nativeEvent }) => search?.onSubmit?.(nativeEvent.text)}
      onPageChange={({ nativeEvent }) => onPageChange?.(nativeEvent.index)}
    />
  );
}

TopAppBar.NavigationIcon = function NavigationIcon({
  children,
}: {
  children: ReactNode;
}) {
  return <SlotView slotName="navigationIcon">{children}</SlotView>;
};

/** A title of the screen's own, in Compose, in place of `title`. */
TopAppBar.Title = function Title({ children }: { children: ReactNode }) {
  return <SlotView slotName="title">{children}</SlotView>;
};

TopAppBar.Actions = function Actions({ children }: { children: ReactNode }) {
  return <SlotView slotName="actions">{children}</SlotView>;
};
