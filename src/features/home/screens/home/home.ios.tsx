import { LazyVStack, ScrollView } from "@expo/ui/swift-ui";
import { padding } from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useRouter } from "expo-router";
import { Fragment, useRef } from "react";
import type { SearchBarCommands } from "react-native-screens";
import { EndAction } from "@/components/blocks/end-action";
import { GUTTER } from "@/components/native/constants";
import { accessibilityFocus } from "@/components/native/swift-ui/accessibility-focus";
import { Host } from "@/components/ui/host";
import { useStackSearchBarTheme } from "@/hooks/use-theme";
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

export function Home() {
  const searchBarTheme = useStackSearchBarTheme();
  const searchBar = useRef<SearchBarCommands>(null);
  const { draft$, submit } = useHomeSearch();
  const drafting = useValue(() => draft$.get().trim() !== "");

  // The bar keeps its text after a push: clear it so Back finds Home.
  const search = (q: string) => {
    searchBar.current?.cancelSearch();
    submit(q);
  };

  return (
    <>
      <Stack.Title large>Home</Stack.Title>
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
      <Host className="flex-1" aria-hidden={drafting}>
        <Sections />
      </Host>
      {drafting && <SearchSuggestions draft$={draft$} onSubmit={search} />}
    </>
  );
}

function Sections() {
  const router = useRouter();
  const visible = useVisibleSections();
  const { data, error } = useHomeSections(visible);
  const handoff = useFocusHandoff(error, !!data, firstLoaded(visible, data));
  useErrorAnnouncement(error, !!data, handoff.focus.watching);

  if (!visible.length) return <NothingOnHome />;
  const errorAt = error ? visible.find(fromAniList) : undefined;

  return (
    <ScrollView
      modifiers={[
        accessibilityFocus(handoff.title, {
          ...handoff.focus,
          fallback: LOADED,
        }),
      ]}
    >
      <LazyVStack
        alignment="leading"
        spacing={24}
        modifiers={[padding({ top: 8, bottom: GUTTER })]}
      >
        {visible.map((id) => (
          <Fragment key={id}>
            {id === errorAt && <SectionsError onRetry={handoff.onRetry} />}
            <HomeSection
              id={id}
              value={data?.[id as keyof HomeSectionsQuery]}
            />
          </Fragment>
        ))}
        <EndAction
          label="Customize home"
          onPress={() => router.push("/settings/layout")}
        />
      </LazyVStack>
    </ScrollView>
  );
}
