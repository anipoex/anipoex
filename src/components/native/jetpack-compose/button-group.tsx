import type { ViewEvent } from "@expo/ui/jetpack-compose";
import {
  createViewModifierEventListener,
  type ModifierConfig,
} from "@expo/ui/jetpack-compose/modifiers";
import { requireNativeView } from "expo";
import { useFontFamily } from "@/hooks/use-font";

export interface ButtonGroupProps {
  options: string[];
  /** What TalkBack reads for each button, when its label is short ("JP"). */
  descriptions?: string[];
  /** Indexes of the checked buttons. */
  selected: number[];
  multiple?: boolean;
  /** A press: the button and the state it asks for. */
  onChange: (index: number, checked: boolean) => void;
  modifiers?: ModifierConfig[];
}

type NativeProps = Omit<ButtonGroupProps, "onChange"> & {
  fontFamily?: string;
} & ViewEvent<"onToggle", { index: number; checked: boolean }>;

const NativeButtonGroup = requireNativeView<NativeProps>(
  "ButtonGroup",
  "ButtonGroupView",
);

/**
 * M3 Expressive connected button group (`modules/button-group`). Inside a
 * Host; give it `fillMaxWidth()`, as the group spans its container.
 */
export function ButtonGroup({
  modifiers,
  onChange,
  ...props
}: ButtonGroupProps) {
  const fontFamily = useFontFamily("medium");

  return (
    <NativeButtonGroup
      {...props}
      fontFamily={fontFamily}
      modifiers={modifiers}
      {...(modifiers ? createViewModifierEventListener(modifiers) : undefined)}
      onToggle={({ nativeEvent }) =>
        onChange(nativeEvent.index, nativeEvent.checked)
      }
    />
  );
}
