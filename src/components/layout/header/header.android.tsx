import { IconButton } from "@expo/ui/jetpack-compose";
import type {
  NativeStackHeaderProps,
  NativeStackNavigationOptions,
} from "expo-router";
import { getHeaderTitle } from "expo-router/react-navigation";
import { TopAppBar } from "@/components/native/jetpack-compose/top-app-bar";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";

export const header: NativeStackNavigationOptions["header"] = (props) => (
  <Header {...props} />
);

/** The stack's header as an M3 app bar in Compose, from the screen's options. */
function Header({ options, back, navigation }: NativeStackHeaderProps) {
  const m3 = useThemeM3Colors();
  const search = options.headerSearchBarOptions;
  // A screen's own option: the field's text, as `ref.setText` sets on iOS.
  const searchText = (options as { searchText?: string }).searchText;
  // `Stack.Title asChild` on Android passes Compose, which the bar can hold.
  const title =
    typeof options.headerTitle === "function"
      ? options.headerTitle({ children: getHeaderTitle(options, "") })
      : undefined;
  const right = options.headerRight?.({
    tintColor: options.headerTintColor,
    canGoBack: !!back,
  });

  return (
    <Host matchContents={{ vertical: true }}>
      <TopAppBar
        title={getHeaderTitle(options, "")}
        search={
          search && {
            placeholder: search.placeholder,
            text: searchText,
            // A screen that handles submit shows results elsewhere: start over.
            clearOnSubmit: !!search.onSearchButtonPress && searchText == null,
            onChangeText: (text) =>
              search.onChangeText?.({ nativeEvent: { text } } as never),
            onSubmit: (text) =>
              search.onSearchButtonPress?.({ nativeEvent: { text } } as never),
          }
        }
        // On once scrolled, always in the reader: M3 fills the bar, no shadow.
        containerColor={
          options.headerShadowVisible ? m3.surfaceContainer : "transparent"
        }
      >
        {back && options.headerBackVisible !== false && (
          <TopAppBar.NavigationIcon>
            <IconButton onClick={navigation.goBack}>
              <Icon
                name={Icons.back}
                accessibilityLabel="Navigate up"
                color="inherit"
              />
            </IconButton>
          </TopAppBar.NavigationIcon>
        )}
        {title && <TopAppBar.Title>{title}</TopAppBar.Title>}
        {right && <TopAppBar.Actions>{right}</TopAppBar.Actions>}
      </TopAppBar>
    </Host>
  );
}
