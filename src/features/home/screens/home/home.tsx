import { useValue } from "@legendapp/state/react";
import {
  type NativeStackNavigationOptions,
  Stack,
  useRouter,
} from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { Fragment, useEffect, useRef } from "react";
import { ScrollView, View } from "react-native";
import type { SearchBarCommands } from "react-native-screens";
import { EndAction } from "@/components/blocks/end-action";
import { HeaderInsetView } from "@/components/layout/header-inset-view";
import { useHeaderScroll } from "@/hooks/use-header-scroll";
import { useStackSearchBarTheme } from "@/hooks/use-theme";
import { announce } from "@/utils/announce";
import { SECTIONS, type SectionId } from "../../constants";
import type { HomeSectionsQuery } from "../../graphql/home-sections.generated";
import { useHomeSections } from "../../hooks/use-home-sections";
import { useVisibleSections } from "../../hooks/use-visible-sections";
import { fromAniList } from "../../utils/stale-sections";
import { HomeSection } from "./components/home-section";
import { NothingOnHome } from "./components/nothing-on-home";
import { SearchSuggestions } from "./components/search-suggestions";
import { SectionsError } from "./components/sections-error";
import { LOADED, useErrorAnnouncement } from "./hooks/use-error-announcement";
import { useFocusHandoff } from "./hooks/use-focus-handoff";
import { useHomeSearch } from "./hooks/use-home-search";
import { firstLoaded } from "./utils/first-loaded";

/** Home's sections cap here and center; the header lines up with them. */
const MAX_WIDTH = 1800;
/** The header reads it as a screen option, as it does `searchText`. */
const SCREEN_OPTIONS = {
  contentMaxWidth: MAX_WIDTH,
} as NativeStackNavigationOptions;

/** What the desktop side column holds, in its own order. */
const SIDE: SectionId[] = ["genres", "following", "global"];

/** Sections as Frames; from `lg`, genres and activity move to a side column. */
export function Home() {
  const searchBarTheme = useStackSearchBarTheme();
  const headerScroll = useHeaderScroll();
  const searchBar = useRef<SearchBarCommands>(null);
  const { draft$, submit } = useHomeSearch();
  const drafting = useValue(() => draft$.get().trim() !== "");

  // The field keeps its text after a push: clear it so Back finds Home.
  const search = (q: string) => {
    searchBar.current?.cancelSearch();
    submit(q);
  };

  return (
    <>
      <Stack.Screen options={SCREEN_OPTIONS} />
      <Stack.Title large={!drafting}>Home</Stack.Title>
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Search AniList"
        hideWhenScrolling={false}
        onChangeText={(e) => draft$.set(e.nativeEvent.text)}
        onSearchButtonPress={(e) => search(e.nativeEvent.text)}
        onCancelButtonPress={() => draft$.set("")}
        shouldShowHintSearchIcon={false}
        {...searchBarTheme}
      />
      <ScrollView className="flex-1" aria-hidden={drafting} {...headerScroll}>
        <HeaderInsetView className="gutters px-gx pb-gb pt-2">
          <Sections />
        </HeaderInsetView>
      </ScrollView>
      {drafting && <SearchSuggestions draft$={draft$} onSubmit={search} />}
    </>
  );
}

function Sections() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const expanded = useBreakpoint().isAtLeast("lg");
  const visible = useVisibleSections();
  const { data, error } = useHomeSections(visible);
  const side = expanded ? SIDE.filter((id) => visible.includes(id)) : [];
  const main = visible.filter((id) => !side.includes(id));
  const handoff = useFocusHandoff(error, !!data, firstLoaded(main, data));
  useErrorAnnouncement(error, !!data, handoff.focus.watching);
  const root = useRef<HTMLElement>(null);

  // The block took focus with it to <body>; anywhere else, the user moved it
  // (a screen reader's virtual cursor can't be seen)
  useEffect(() => {
    if (!handoff.title) return;
    const heading = [
      ...(root.current?.querySelectorAll<HTMLElement>("h3") ?? []),
    ].find((h) => h.textContent === handoff.title);
    if (!heading || document.activeElement !== document.body) {
      announce(LOADED);
      return;
    }
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }, [handoff.title]);

  if (!visible.length) return <NothingOnHome />;
  // Where the AniList sections would be; past the local ones without any
  const errorAt = error ? (main.find(fromAniList) ?? "end") : undefined;
  const section = (id: SectionId, skeleton = true) => (
    <HomeSection
      key={id}
      id={id}
      value={data?.[id as keyof HomeSectionsQuery]}
      skeleton={skeleton}
    />
  );

  return (
    <View
      ref={root as never}
      className="w-full flex-row items-start gap-4 self-center pt-4"
      style={{ maxWidth: MAX_WIDTH }}
    >
      <View className="min-w-0 flex-1 gap-4">
        {main.map((id) => (
          <Fragment key={id}>
            {id === errorAt && <SectionsError onRetry={handoff.onRetry} />}
            {section(id)}
          </Fragment>
        ))}
        {errorAt === "end" && <SectionsError onRetry={handoff.onRetry} />}
        <EndAction
          label="Customize home"
          onPress={() => router.push("/settings/layout")}
        />
      </View>
      {side.length > 0 && (
        // Its sections render nothing when empty: then main takes the width.
        <View
          className="sticky w-75 gap-4 empty:hidden"
          style={{ top: headerHeight }}
        >
          {side.map((id) =>
            // Activity can come back empty: no skeleton to open the column for.
            section(id, SECTIONS[id].kind !== "activity"),
          )}
        </View>
      )}
    </View>
  );
}
