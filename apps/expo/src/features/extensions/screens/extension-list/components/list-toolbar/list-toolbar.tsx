import { Stack, useRouter } from "expo-router";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { useState } from "react";
import { Toolbar } from "@/components/layout/toolbar";
import { Icons } from "@/components/ui/icon";
import {
  checkForUpdates,
  EXTENSION_FILTERS,
  type ExtensionFilter,
  FILTER_TITLES,
} from "@/features/extensions";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { ListContentProps } from "../list-content";
import { FILTER_ICONS } from "./constants";

export type ListToolbarProps = Pick<
  ListContentProps,
  "counts" | "filter" | "language" | "languages" | "onLanguageChange"
> & { onFilterChange: (filter: ExtensionFilter) => void };

/**
 * Web: below `md` the language and the filter fold in here as menus; from `md`
 * the dropdown and the rail take them. Always a check for updates.
 */
export function ListToolbar({
  filter,
  onFilterChange,
  language,
  languages,
  onLanguageChange,
}: ListToolbarProps) {
  const router = useRouter();
  const wide = useBreakpoint().isAtLeast("md");
  const primary = useThemeColor("primary");
  const [checking, setChecking] = useState(false);

  return (
    <Toolbar loading={checking}>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          hidden={wide}
          icon={Icons.language}
          tintColor={language ? primary : undefined}
          accessibilityLabel="Language"
        >
          {[undefined, ...languages].map((l) => (
            <Stack.Toolbar.MenuAction
              key={l?.code ?? "all"}
              isOn={l?.code === language}
              onPress={() => onLanguageChange(l?.code)}
            >
              {l?.name ?? "Your languages"}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu
          hidden={wide}
          icon={Icons.filter}
          tintColor={filter !== "all" ? primary : undefined}
          accessibilityLabel="Filter"
        >
          {EXTENSION_FILTERS.map((f) => (
            <Stack.Toolbar.MenuAction
              key={f}
              icon={FILTER_ICONS[f]}
              isOn={f === filter}
              onPress={() => onFilterChange(f)}
            >
              {FILTER_TITLES[f]}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button
          icon={Icons.refresh}
          onPress={() => {
            setChecking(true);
            void checkForUpdates().finally(() => setChecking(false));
          }}
          disabled={checking}
          accessibilityLabel="Check for updates"
        />
        <Stack.Toolbar.Button
          icon={Icons.repos}
          onPress={() => router.push("/extensions/repos")}
          accessibilityLabel="Repositories"
        />
      </Stack.Toolbar>
    </Toolbar>
  );
}
