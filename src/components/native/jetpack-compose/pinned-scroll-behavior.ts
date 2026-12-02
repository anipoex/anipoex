import { createModifierWithEventListener } from "@expo/ui/jetpack-compose/modifiers";

/**
 * M3's `pinnedScrollBehavior()` (`modules/modifiers`), on a list's parent:
 * @expo/ui drops the events of modifiers on a `LazyColumn` itself.
 */
export const pinnedScrollBehavior = (onChange: (scrolled: boolean) => void) =>
  createModifierWithEventListener(
    "pinnedScrollBehavior",
    ({ scrolled }: { scrolled: boolean }) => onChange(scrolled),
  );
