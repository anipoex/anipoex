import { cn } from "panelui-native/utils/cn";
import { NavigationMenu } from "panelui-web/navigation-menu";
import { View } from "react-native";
import { Icon } from "@/components/ui/icon";
import { PendingBadge } from "@/features/activity/components/pending-badge";
import { UpdatesBadge } from "@/features/extensions/components/updates-badge";
import { ROUTES } from "./constants";
import { useTabPress } from "./hooks/use-tab-press";

/** The app's destinations floating at the foot of a phone-width window. */
export function Dock({ className }: { className?: string }) {
  const { focused, press } = useTabPress();

  return (
    <NavigationMenu
      variant="dock"
      aria-label="Main"
      className={cn("absolute bottom-4 left-1/2 -translate-x-1/2", className)}
    >
      <NavigationMenu.List>
        {ROUTES.map((item) => (
          <NavigationMenu.Item key={item.name}>
            <NavigationMenu.Link
              href={item.href}
              active={focused === item.name}
              onClick={press(item.name)}
              icon={
                // The dock has no badge part: the count sits on the corner.
                <View>
                  <Icon
                    name={
                      focused === item.name
                        ? item.icon.selected
                        : item.icon.default
                    }
                    size={20}
                  />
                  {item.name === "settings" && (
                    <PendingBadge className="absolute -inset-e-3 -top-2" />
                  )}
                  {item.name === "extensions" && (
                    <UpdatesBadge className="absolute -inset-e-3 -top-2" />
                  )}
                </View>
              }
            >
              {item.label}
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
    </NavigationMenu>
  );
}
