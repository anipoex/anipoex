import {
  Box,
  Button,
  Column,
  FilledTonalButton,
  IconButton,
  OutlinedTextField,
  Row,
  type TextFieldRef,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  align,
  fillMaxSize,
  fillMaxWidth,
  padding,
  semantics,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { type ComponentProps, memo, useEffect, useRef } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { heading } from "@/components/native/jetpack-compose/heading";
import { nestedScrollInteropConnection } from "@/components/native/jetpack-compose/nested-scroll-interop-connection";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { stateDescription } from "@/components/native/jetpack-compose/state-description";
import { Text } from "@/components/native/jetpack-compose/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { useSheetFoot } from "@/features/manga/hooks/use-sheet-foot";
import { useFontFamily } from "@/hooks/use-font";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import {
  COUNT_FIELDS,
  COVER_FIELD,
  DATE_FIELDS,
  DATE_PARTS,
  KINDS,
  MORE_FIELDS,
  PREFERRED,
  RELEASES,
  REQUIRED_HINT,
  SYNONYMS_FIELD,
  type TextField,
  TITLE_FIELDS,
} from "./constants";
import { useAddManga } from "./hooks/use-add-manga";

type AddManga = ReturnType<typeof useAddManga>;

const KEYBOARD = { url: "uri", number: "number", lines: "text" } as const;

/** One text field: typing flows native → JS; nothing writes back. */
function Field({
  label,
  placeholder,
  spoken,
  initial,
  input,
  hint,
  error,
  invalid,
  takesFocus,
  onFocused,
  onChange,
  modifiers = [fillMaxWidth()],
}: {
  label: string;
  placeholder: string;
  /** What TalkBack reads when `label` says too little on its own. */
  spoken?: string;
  initial: string;
  input?: TextField["input"];
  hint?: string;
  error?: string;
  /** Set on one of several fields that share a message drawn under them. */
  invalid?: boolean;
  /** Save refused it: it takes the keyboard and scrolls into view. */
  takesFocus: boolean;
  onFocused: () => void;
  onChange: (text: string) => void;
  modifiers?: Parameters<typeof OutlinedTextField>[0]["modifiers"];
}) {
  const text = useNativeState(initial);
  const fontFamily = useFontFamily("normal");
  const support = error ?? hint;
  const field = useRef<TextFieldRef>(null);
  const hasFocus = useRef(false);
  useEffect(() => {
    // Compose scrolls to a field only as it takes focus, not if it has it.
    if (takesFocus && hasFocus.current)
      void field.current?.blur().then(() => field.current?.focus());
  }, [takesFocus]);
  return (
    <OutlinedTextField
      ref={field}
      value={text}
      singleLine={input !== "lines"}
      minLines={input === "lines" ? 2 : undefined}
      maxLines={input === "lines" ? 8 : undefined}
      isError={invalid ?? !!error}
      autoFocus={takesFocus}
      onFocusChanged={(has) => {
        hasFocus.current = has;
        if (takesFocus) onFocused();
      }}
      textStyle={{ fontFamily }}
      keyboardOptions={{
        keyboardType: input ? KEYBOARD[input] : "text",
        capitalization: input === "url" ? "none" : "sentences",
        autoCorrectEnabled: input !== "url",
      }}
      onValueChange={onChange}
      modifiers={modifiers}
    >
      <OutlinedTextField.Label>
        <Text
          modifiers={
            spoken ? [semantics({ contentDescription: spoken })] : undefined
          }
        >
          {label}
        </Text>
      </OutlinedTextField.Label>
      <OutlinedTextField.Placeholder>
        <Text>{placeholder}</Text>
      </OutlinedTextField.Placeholder>
      {/* Kept mounted: a slot added later doesn't show. */}
      {invalid === undefined && (
        <OutlinedTextField.SupportingText>
          <Text style={{ typography: "bodySmall" }}>{support ?? ""}</Text>
        </OutlinedTextField.SupportingText>
      )}
    </OutlinedTextField>
  );
}

type FieldProps = ComponentProps<typeof Field>;

const HALF: FieldProps["modifiers"] = [weight(1)];

const FormField = memo(function FormField({
  field,
  onChange,
  ...props
}: Pick<
  FieldProps,
  "initial" | "hint" | "error" | "takesFocus" | "onFocused" | "modifiers"
> & { field: TextField; onChange: AddManga["set"] }) {
  return (
    <Field
      label={field.label}
      placeholder={field.placeholder}
      input={field.input}
      onChange={(text) => onChange(field.key, text)}
      {...props}
    />
  );
});

const textField = (
  field: TextField,
  add: AddManga,
  props?: Pick<FieldProps, "hint" | "modifiers">,
) => (
  <FormField
    key={field.key}
    field={field}
    initial={add.form[field.key]}
    error={add.errors[field.key]}
    takesFocus={add.takesFocus(field.key)}
    onFocused={add.focused}
    onChange={add.set}
    {...props}
  />
);

const DateFields = memo(function DateFields({
  date: { key, label },
  value,
  error,
  refused,
  onFocused,
  onChange,
}: {
  date: (typeof DATE_FIELDS)[number];
  value: AddManga["form"]["start"];
  error?: string;
  /** The part Save refused, which takes focus. */
  refused?: string;
  onFocused: () => void;
  onChange: AddManga["set"];
}) {
  const m3 = useThemeM3Colors();
  return (
    <Column verticalArrangement={{ spacedBy: 4 }}>
      <Text style={{ typography: "labelLarge" }}>{label}</Text>
      <Row horizontalArrangement={{ spacedBy: 8 }}>
        {DATE_PARTS.map(({ part, label: name, placeholder }) => (
          <Field
            key={part}
            label={name}
            placeholder={placeholder}
            spoken={[`${label} ${name.toLowerCase()}`, error]
              .filter(Boolean)
              .join(", ")}
            initial={value[part]}
            input="number"
            invalid={!!error}
            takesFocus={part === refused}
            onFocused={onFocused}
            onChange={(text) => onChange(key, { ...value, [part]: text })}
            modifiers={HALF}
          />
        ))}
      </Row>
      {error && (
        <Text style={{ typography: "bodySmall" }} color={m3.error}>
          {error}
        </Text>
      )}
    </Column>
  );
});

function Choice({
  label,
  value,
  items,
  index = 0,
  count = 1,
  onChange,
}: {
  label: string;
  value: string;
  items: { value: string; label: string }[];
  index?: number;
  count?: number;
  onChange: (value: string) => void;
}) {
  const m3 = useThemeM3Colors();
  const name = items.find((item) => item.value === value)?.label;
  return (
    <Menu
      items={items.map((item) => ({
        label: item.label,
        checked: item.value === value,
        onPress: () => onChange(item.value),
      }))}
    >
      <SegmentedListItem
        index={index}
        count={count}
        colors={{ containerColor: m3.surfaceContainer }}
        verticalAlignment="center"
      >
        <Text>{label}</Text>
        <SegmentedListItem.Trailing>
          <Row verticalAlignment="center">
            {name && <Text>{name}</Text>}
            <Icon name={Icons.chevronDown} color="inherit" />
          </Row>
        </SegmentedListItem.Trailing>
      </SegmentedListItem>
    </Menu>
  );
}

/** A manga added by hand: its titles, and the catalog's other fields. */
export function AddManga() {
  const add = useAddManga();
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const { more, form, set } = add;
  const { hidden, sheet, measure } = useSheetFoot();

  return (
    <View
      ref={sheet}
      onLayout={measure}
      className="flex-1"
      style={{ paddingBottom: hidden }}
    >
      {/* The sheet drags from the header; the form's Host only scrolls. */}
      <Host matchContents={{ vertical: true }}>
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          modifiers={[
            fillMaxWidth(),
            padding(GUTTER + insets.left, 8, GUTTER + insets.right, 8),
          ]}
        >
          <IconButton
            onClick={add.close}
            modifiers={[semantics({ contentDescription: "Cancel" })]}
          >
            <Icon name={Icons.close} color="inherit" />
          </IconButton>
          <Text
            style={{ typography: "titleLarge" }}
            modifiers={[weight(1), heading()]}
          >
            {add.editing ? "Edit details" : "Add manga"}
          </Text>
          <Button onClick={add.save} enabled={!add.busy}>
            <Text style={{ typography: "labelLarge" }}>Save</Text>
          </Button>
        </Row>
      </Host>
      <Host className="flex-1">
        <Box modifiers={[fillMaxSize(), nestedScrollInteropConnection()]}>
          <Column
            verticalArrangement={{ spacedBy: 12 }}
            modifiers={[
              fillMaxWidth(),
              verticalScroll(),
              padding(GUTTER + insets.left, 0, GUTTER + insets.right, GUTTER),
            ]}
          >
            {TITLE_FIELDS.map((field, i) =>
              textField(
                field,
                add,
                i === 0 ? { hint: REQUIRED_HINT } : undefined,
              ),
            )}
            <Choice
              label="Preferred title"
              value={form.preferred}
              items={PREFERRED}
              onChange={(preferred) =>
                set("preferred", preferred as AddManga["form"]["preferred"])
              }
            />
            <FilledTonalButton
              onClick={add.toggleMore}
              modifiers={[
                align("end"),
                stateDescription(more ? "Expanded" : "Collapsed"),
              ]}
            >
              <Text style={{ typography: "labelLarge" }}>More details</Text>
              <Icon
                name={more ? Icons.collapse : Icons.expand}
                color="inherit"
              />
            </FilledTonalButton>
            {add.moreShown && (
              <Column verticalArrangement={{ spacedBy: 12 }}>
                {textField(COVER_FIELD, add)}
                {textField(SYNONYMS_FIELD, add)}
                <Column verticalArrangement={{ spacedBy: 2 }}>
                  <Choice
                    label="Format"
                    value={form.kind}
                    items={KINDS}
                    index={0}
                    count={3}
                    onChange={(kind) =>
                      set("kind", kind as AddManga["form"]["kind"])
                    }
                  />
                  <Choice
                    label="Release"
                    value={form.status}
                    items={RELEASES}
                    index={1}
                    count={3}
                    onChange={(status) => set("status", status)}
                  />
                  <SegmentedListItem
                    index={2}
                    count={3}
                    checked={form.adult}
                    onPress={() => set("adult", !form.adult)}
                    colors={{ containerColor: m3.surfaceContainer }}
                    verticalAlignment="center"
                  >
                    <Text>Adult content</Text>
                  </SegmentedListItem>
                </Column>
                <Row horizontalArrangement={{ spacedBy: 12 }}>
                  {COUNT_FIELDS.map((field) =>
                    textField(field, add, { modifiers: HALF }),
                  )}
                </Row>
                {DATE_FIELDS.map((date) => (
                  <DateFields
                    key={date.key}
                    date={date}
                    value={form[date.key]}
                    error={add.errors[date.key]}
                    refused={add.refusedPart(date.key)}
                    onFocused={add.focused}
                    onChange={set}
                  />
                ))}
                {MORE_FIELDS.map((field) => textField(field, add))}
              </Column>
            )}
          </Column>
        </Box>
        <Dialog {...add.dialog} />
        <Dialog {...add.twinDialog} />
      </Host>
    </View>
  );
}
