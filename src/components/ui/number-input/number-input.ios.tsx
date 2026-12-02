import {
  Button,
  GlassEffectContainer,
  HStack,
  Image,
  TextField,
  type TextFieldRef,
  useNativeState,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  glassEffect,
  keyboardType,
  multilineTextAlignment,
  onSubmit,
  padding,
  shapes,
  submitLabel,
  textFieldStyle,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useRef } from "react";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { dismissFocus, registerField } from "@/utils/focus";
import { EnsureHost } from "../host";
import { useStepRepeat } from "./hooks/use-step-repeat";
import type { NumberInputProps } from "./number-input";
import { finalValue, typedValue } from "./utils";

const HEIGHT = 44;

/**
 * Typing sends each number from `min` up, capped at `max`; the field clamps
 * what it holds once done. The keyboard is the punctuation one: the number pad
 * has no return key to dismiss it. `label` names it for VoiceOver.
 */
export function NumberInput({
  value = 0,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  step = 1,
  onValueChange,
  disabled: isDisabled = false,
  label = "",
  suffix,
  prefix,
  placeholder,
  placeholderAt,
}: NumberInputProps) {
  const shown = (n: number) =>
    placeholder != null && n === placeholderAt ? "" : String(n);
  const text = useNativeState(shown(value));
  const font = useFont();
  const field = useRef<TextFieldRef>(null);
  const clamp = (next: number) => Math.min(Math.max(next, min), max);

  useEffect(
    () => (field.current ? registerField(field.current) : undefined),
    [],
  );

  // A step or a new value from outside; what is being typed stays.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `shown` follows the props.
  useEffect(() => {
    if (Number.parseInt(text.value, 10) !== value) text.value = shown(value);
  }, [value, text]);

  const type = (next: string) => {
    const typed = typedValue(next, min, max);
    // Capped: more digits would only show a number it won't take.
    if (typed === max && next !== String(max)) text.value = String(max);
    if (typed != null && typed !== value) onValueChange?.(typed);
  };

  const done = () => {
    const next = finalValue(text.value, value, min, max);
    text.value = shown(next);
    if (next !== value) onValueChange?.(next);
  };

  const stepButton = useStepRepeat(
    value,
    clamp,
    (next) => {
      dismissFocus();
      onValueChange?.(next);
    },
    isDisabled,
  );

  return (
    <EnsureHost matchContents={{ vertical: true }} className="w-full">
      <GlassEffectContainer spacing={8}>
        <HStack
          spacing={8}
          modifiers={isDisabled ? [disabledModifier(true)] : undefined}
        >
          <StepButton
            label={label ? `Decrease ${label}` : "Decrease"}
            systemImage="minus"
            disabled={value <= min}
            {...stepButton(-step)}
          />
          <HStack
            spacing={4}
            modifiers={[
              padding({ horizontal: 16 }),
              frame({
                maxWidth: Infinity,
                minHeight: HEIGHT,
                maxHeight: HEIGHT,
              }),
              glassEffect({
                glass: { variant: "regular", interactive: true },
                shape: "capsule",
              }),
            ]}
          >
            {typeof prefix === "string" ? <Text>{prefix}</Text> : prefix}
            <TextField
              ref={field}
              text={text}
              placeholder={placeholder}
              onTextChange={type}
              onFocusChange={(focused) => {
                if (!focused) done();
              }}
              modifiers={[
                ...(label ? [accessibilityLabel(label)] : []),
                keyboardType("numbers-and-punctuation"),
                submitLabel("done"),
                onSubmit(() => {
                  field.current?.blur();
                }),
                multilineTextAlignment("trailing"),
                textFieldStyle("plain"),
                font,
              ]}
            />
            {typeof suffix === "string" ? <Text>{suffix}</Text> : suffix}
          </HStack>
          <StepButton
            label={label ? `Increase ${label}` : "Increase"}
            systemImage="plus"
            disabled={value >= max}
            {...stepButton(step)}
          />
        </HStack>
      </GlassEffectContainer>
    </EnsureHost>
  );
}

function StepButton({
  label,
  systemImage,
  disabled,
  onPress,
  modifier,
}: {
  label: string;
  systemImage: "minus" | "plus";
  disabled: boolean;
} & ReturnType<ReturnType<typeof useStepRepeat>>) {
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("plain"),
        foregroundStyle("primary"),
        glassEffect({
          glass: { variant: "regular", interactive: true },
          shape: "circle",
        }),
        accessibilityLabel(label),
        modifier,
        disabledModifier(disabled),
      ]}
    >
      {/* The label fills the circle: a plain button only takes touches on its
          label, and a bare minus glyph is ~2pt tall. */}
      <Image
        systemName={systemImage}
        size={18}
        modifiers={[
          frame({ width: HEIGHT, height: HEIGHT }),
          contentShape(shapes.circle()),
        ]}
      />
    </Button>
  );
}
