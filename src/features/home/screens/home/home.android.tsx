import TuneIcon from "@expo/material-symbols/tune.xml";
import {
  Box,
  FilledTonalButton,
  LazyColumn,
  Row,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { Fragment } from "react";
import { GUTTER } from "@/components/native/constants";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import { Text } from "@/components/native/jetpack-compose/text";
import { Host } from "@/components/ui/host";
import { Icon } from "@/components/ui/icon";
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
import { useErrorAnnouncement } from "./hooks/use-error-announcement";
import { useHomeSearch } from "./hooks/use-home-search";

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
  useErrorAnnouncement(error, !!data);
  const setHeaderScrolled = useSetHeaderScrolled();

  if (!visible.length) return <NothingOnHome />;
  const errorAt = error ? visible.find(fromAniList) : undefined;

  return (
    <Box modifiers={[fillMaxSize(), pinnedScrollBehavior(setHeaderScrolled)]}>
      <LazyColumn
        modifiers={[fillMaxSize()]}
        contentPadding={{ bottom: GUTTER }}
      >
        {visible.map((id) => (
          <Fragment key={id}>
            {id === errorAt && <SectionsError />}
            <HomeSection
              id={id}
              value={data?.[id as keyof HomeSectionsQuery]}
            />
          </Fragment>
        ))}
        <Box
          contentAlignment="center"
          modifiers={[fillMaxWidth(), padding(0, 28, 0, 8)]}
        >
          <FilledTonalButton onClick={() => router.push("/settings/layout")}>
            <Row
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 8 }}
            >
              <Icon name={TuneIcon} size={18} color="inherit" />
              <Text style={{ typography: "labelLarge" }}>Customize home</Text>
            </Row>
          </FilledTonalButton>
        </Box>
      </LazyColumn>
    </Box>
  );
}
