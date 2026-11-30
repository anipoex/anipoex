import { useValue } from "@legendapp/state/react";
import { View } from "react-native";
import { Badge } from "@/components/ui/badge";
import { updateCount } from "../state/extensions";

export function UpdatesBadge({ className }: { className?: string }) {
  const count = useValue(updateCount);
  if (!count) return null;

  return (
    // An image role so the label reads in the tab's name.
    <View role="img" aria-label={`${count} updates`} className={className}>
      <Badge color="destructive" solid>
        {count}
      </Badge>
    </View>
  );
}
