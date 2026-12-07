import { useValue } from "@legendapp/state/react";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { Button } from "panelui-web/button";
import { Fragment, useRef } from "react";
import { ScrollView, View } from "react-native";
import type { SearchBarCommands } from "react-native-screens";
import { HeaderInsetView } from "@/components/layout/header-inset-view";
import { useHeaderScroll } from "@/hooks/use-header-scroll";
import { useStackSearchBarTheme } from "@/hooks/use-theme";
import { SECTIONS, type SectionId } from "../../constants";
import type { HomeSectionsQuery } from "../../graphql/home-sections.generated";
import { useHomeSections } from "../../hooks/use-home-sections";
import { useVisibleSections } from "../../hooks/use-visible-sections";
import { fromAniList } from "../../utils/stale-sections";
import { HomeSection } from "./components/home-section";
import { NothingOnHome } from "./components/nothing-on-home";
import { SearchSuggestions } from "./components/search-suggestions";
import { SectionsError } from "./components/sections-error";
import { useErrorAnnouncement } from "./hooks/use-error-announcement";
import { useHomeSearch } from "./hooks/use-home-search";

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
  useErrorAnnouncement(error, !!data);
  if (!visible.length) return <NothingOnHome />;
  const side = expanded ? SIDE.filter((id) => visible.includes(id)) : [];
  const main = visible.filter((id) => !side.includes(id));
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
    <View className="w-full max-w-450 flex-row items-start gap-4 self-center pt-4">
      <View className="min-w-0 flex-1 gap-4">
        {main.map((id) => (
          <Fragment key={id}>
            {id === errorAt && <SectionsError />}
            {section(id)}
          </Fragment>
        ))}
        {errorAt === "end" && <SectionsError />}
        <View className="items-center">
          <Button
            variant="ghost"
            onClick={() => router.push("/settings/layout")}
          >
            Customize home
          </Button>
        </View>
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
