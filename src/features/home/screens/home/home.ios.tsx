import { Button, LazyVStack, ScrollView } from "@expo/ui/swift-ui";
import { buttonStyle, frame, padding } from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useRouter } from "expo-router";
import { Fragment, useRef } from "react";
import type { SearchBarCommands } from "react-native-screens";
import { GUTTER } from "@/components/native/constants";
import { useFont } from "@/components/native/swift-ui/text";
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
import { useErrorAnnouncement } from "./hooks/use-error-announcement";
import { useHomeSearch } from "./hooks/use-home-search";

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
  useErrorAnnouncement(error, !!data);
  const buttonFont = useFont("body");

  if (!visible.length) return <NothingOnHome />;
  const errorAt = error ? visible.find(fromAniList) : undefined;

  return (
    <ScrollView>
      <LazyVStack
        alignment="leading"
        spacing={24}
        modifiers={[padding({ top: 8, bottom: GUTTER })]}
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
        <Button
          label="Customize Home"
          onPress={() => router.push("/settings/layout")}
          modifiers={[
            buttonStyle("borderless"),
            buttonFont,
            frame({ maxWidth: Infinity }),
          ]}
        />
      </LazyVStack>
    </ScrollView>
  );
}
