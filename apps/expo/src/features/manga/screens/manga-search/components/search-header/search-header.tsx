import { type NativeStackNavigationOptions, Stack } from "expo-router";
import { useStackSearchBarTheme } from "@/hooks/use-theme";

export interface SearchHeaderProps {
  /** @default "Search" */
  title?: string;
  /** @default "Search AniList" */
  placeholder?: string;
  query?: string;
  onSubmit: (text: string) => void;
  /** Fires when the field is emptied. */
  onClear?: () => void;
}

/** The field holds the search: our Android and web headers read `searchText`. */
export function SearchHeader({
  title = "Search",
  placeholder = "Search AniList",
  query = "",
  onSubmit,
  onClear,
}: SearchHeaderProps) {
  const searchBarTheme = useStackSearchBarTheme();

  return (
    <>
      <Stack.Title>{title}</Stack.Title>
      <Stack.Screen
        options={{ searchText: query } as NativeStackNavigationOptions}
      />
      <Stack.SearchBar
        placeholder={placeholder}
        hideWhenScrolling={false}
        onChangeText={(e) => !e.nativeEvent.text && onClear?.()}
        onSearchButtonPress={(e) => onSubmit(e.nativeEvent.text)}
        shouldShowHintSearchIcon={false}
        {...searchBarTheme}
      />
    </>
  );
}
