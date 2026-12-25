import { Stack } from "expo-router";
import { Platform } from "react-native";
import type { useThemeM3Colors } from "@/hooks/use-theme";
import { DETAIL_ROUTE, DETAIL_SHEETS, READER_ROUTE } from "./source-list-href";

/** A sheet over the detail: half height, full on a drag. */
function sheetOptions(
  m3: ReturnType<typeof useThemeM3Colors>,
  initial: 0 | "last",
) {
  return Platform.select({
    web: { presentation: "transparentModal" as const, headerShown: false },
    ios: {
      presentation: "formSheet" as const,
      headerShown: false,
      sheetGrabberVisible: true,
      sheetAllowedDetents: [0.5, 1],
      sheetInitialDetentIndex: initial,
    },
    default: {
      presentation: "formSheet" as const,
      headerShown: false,
      sheetAllowedDetents: [0.5, 1],
      sheetInitialDetentIndex: initial,
      sheetCornerRadius: 28,
      contentStyle: { backgroundColor: m3?.surfaceContainerLow },
    },
  });
}

/** The manga detail, history, reader, sources and threads, with their options. */
export function mangaStackScreens(m3: ReturnType<typeof useThemeM3Colors>) {
  return [
    <Stack.Screen key="detail" name={DETAIL_ROUTE} />,
    <Stack.Screen key="history" name="manga/history" />,
    <Stack.Screen
      key="reader"
      name={READER_ROUTE}
      options={{
        // Pages run under the bar from the start: web blurs it, Android fills it.
        headerShadowVisible: Platform.OS !== "ios",
        // Opens like a full-screen page; the tab bar hides for it (`Tabs`).
        animation: "slide_from_bottom",
        // Pages run to the edges; the header's own blur covers the top.
        scrollEdgeEffects: {
          top: "hidden",
          bottom: "hidden",
          left: "hidden",
          right: "hidden",
        },
      }}
    />,
    <Stack.Screen
      key="sources"
      name={DETAIL_SHEETS.sources}
      options={({ route }) =>
        // "Search on …" opens it raised.
        sheetOptions(
          m3,
          (route.params as { expanded?: string } | undefined)?.expanded
            ? "last"
            : 0,
        )
      }
    />,
    <Stack.Screen
      key="thread"
      name={DETAIL_SHEETS.thread}
      options={sheetOptions(m3, "last")}
    />,
    <Stack.Screen
      key="new-thread"
      name={DETAIL_SHEETS.newThread}
      options={sheetOptions(m3, "last")}
    />,
    <Stack.Screen
      key="add"
      name="manga/add"
      options={sheetOptions(m3, "last")}
    />,
  ];
}
