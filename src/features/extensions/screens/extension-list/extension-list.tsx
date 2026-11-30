import { useValue } from "@legendapp/state/react";
import {
  Stack,
  useLocalSearchParams,
  usePathname,
  useRouter,
} from "expo-router";
import { useEffect, useMemo } from "react";
import { useWindowDimensions } from "react-native";
import type { ActiveFilter } from "@/components/blocks/active-filters";
import {
  countExtensions,
  type ExtensionFilter,
  extensions$,
  FILTER_TITLES,
  type Language,
  languagesOf,
  loadExtensions,
  parseFilter,
  parseLanguage,
} from "@/features/extensions";
import { useSearchQuery } from "@/hooks/use-search-query";
import { useStackSearchBarTheme } from "@/hooks/use-theme";
import { settings$ } from "@/state/settings";
import { ListContent } from "./components/list-content";
import { ListToolbar } from "./components/list-toolbar";

const NO_MATCH = { title: "No extensions match this filter" };
// No language param means your languages; this one shows them all.
const ALL_LANGUAGES: Language = { code: "all", name: "All languages" };
const NO_REPOS = {
  title: "No repositories",
  description: "Add an extension repository to browse extensions.",
};

export function ExtensionList() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string; language?: string }>();
  const extensions = useValue(extensions$);
  const repos = useValue(settings$.extensions.repos);
  const { query$, setQuery } = useSearchQuery();
  const { height } = useWindowDimensions();
  const searchBarTheme = useStackSearchBarTheme();
  const large = height > 640;
  const covered = usePathname() === "/extensions/repos";

  useEffect(() => {
    void loadExtensions();
  }, []);

  const languages = useMemo(
    () => [ALL_LANGUAGES, ...languagesOf(extensions)],
    [extensions],
  );
  const filter = parseFilter(params.filter);
  const language = parseLanguage(params.language, languages);
  const counts = useMemo(() => countExtensions(extensions), [extensions]);

  // `all` is the default: keep it out of the URL.
  const setFilter = (f: ExtensionFilter) =>
    router.setParams({ filter: f === "all" ? undefined : f });
  const setLanguage = (l: string | undefined) =>
    router.setParams({ language: l });
  const languageName = languages.find((l) => l.code === language)?.name;
  const activeFilters: ActiveFilter[] = [
    ...(languageName
      ? [{ label: languageName, clear: () => setLanguage(undefined) }]
      : []),
    ...(filter !== "all"
      ? [{ label: FILTER_TITLES[filter], clear: () => setFilter("all") }]
      : []),
  ];

  return (
    <>
      <Stack.Title large={large}>Extensions</Stack.Title>
      <Stack.SearchBar
        placeholder="Search extensions"
        placement={large ? "stacked" : "integrated"}
        hideWhenScrolling={false}
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
        onCancelButtonPress={() => setQuery("")}
        shouldShowHintSearchIcon={false}
        {...searchBarTheme}
      />
      <ListToolbar
        counts={counts}
        filter={filter}
        onFilterChange={setFilter}
        language={language}
        languages={languages}
        onLanguageChange={setLanguage}
      />
      <ListContent
        extensions={extensions}
        query$={query$}
        counts={counts}
        filter={filter}
        language={language}
        languages={languages}
        onLanguageChange={setLanguage}
        activeFilters={activeFilters}
        covered={covered}
        emptyState={
          repos.length === 0 && extensions.length === 0 ? NO_REPOS : NO_MATCH
        }
      />
    </>
  );
}
