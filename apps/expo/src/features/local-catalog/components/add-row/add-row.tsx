import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { View } from "react-native";
import { openAdd } from "../../utils/open-add";

export interface AddRowProps {
  /** Fills the form's title. */
  title?: string;
}

const LABELS = { missing: "Not what you're looking for?", add: "Add manually" };

/** After a search's results: adds the manga by hand. */
export function AddRow({ title }: AddRowProps) {
  return (
    <View className="items-center gap-1.5 py-6">
      <Typography type="body-xs" align="center" muted>
        {LABELS.missing}
      </Typography>
      <Button variant="ghost" size="sm" onClick={() => openAdd({ title })}>
        {LABELS.add}
      </Button>
    </View>
  );
}
