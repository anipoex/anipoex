import TuneIcon from "@expo/material-symbols/tune.xml";
import { Box, LazyColumn } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { Fragment } from "react";
import { EndAction } from "@/components/blocks/end-action";
import { GUTTER } from "@/components/native/constants";
import { accessibilityFocus } from "@/components/native/jetpack-compose/accessibility-focus";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import { Host } from "@/components/ui/host";
import { useSetHeaderScrolled } from "@/hooks/use-header-scroll";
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

/** Search app bar over the sections; suggestions cover them while typing. */
export function Home() {
  const { draft$, submit } = useHomeSearch();
  const typing = useValue(() => draft$.get().trim() !== "");
  const searchBarTheme = useStackSearchBarTheme();
  const headerHeight = useHeaderHeight();
  return (
    <>
      <Stack.Title>Home</Stack.Title>
      <Stack.SearchBar
        placeholder="Search AniList"
        hideWhenScrolling={false}
        shouldShowHintSearchIcon={false}
        onChangeText={(e) => draft$.set(e.nativeEvent.text)}
        onSearchButtonPress={(e) => submit(e.nativeEvent.text)}
        {...searchBarTheme}
      />
      <Host
        className="flex-1"
        style={{ marginTop: headerHeight }}
        aria-hidden={typing}
      >
        <Sections />
      </Host>
      {typing && <SearchSuggestions draft$={draft$} onSubmit={submit} />}
    </>
  );
}

function Sections() {
  const router = useRouter();
  const visible = useVisibleSections();
  const { data, error } = useHomeSections(visible);
  const handoff = useFocusHandoff(error, !!data, firstLoaded(visible, data));
  useErrorAnnouncement(error, !!data, handoff.focus.watching);
  const setHeaderScrolled = useSetHeaderScrolled();

  if (!visible.length) return <NothingOnHome />;
  const errorAt = error ? visible.find(fromAniList) : undefined;

  return (
    <Box
      modifiers={[
        fillMaxSize(),
        pinnedScrollBehavior(setHeaderScrolled),
        accessibilityFocus(handoff.title, {
          ...handoff.focus,
          fallback: LOADED,
        }),
      ]}
    >
      <LazyColumn
        modifiers={[fillMaxSize()]}
        contentPadding={{ bottom: GUTTER }}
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
          icon={TuneIcon}
          onPress={() => router.push("/settings/layout")}
        />
      </LazyColumn>
    </Box>
  );
}
