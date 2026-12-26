import {
  Button,
  Form,
  HStack,
  Picker,
  Section,
  Spacer,
  TextField,
  type TextFieldRef,
  Toggle,
  useNativeState,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityLabel,
  accessibilityValue,
  autocorrectionDisabled,
  buttonStyle,
  foregroundStyle,
  keyboardType,
  lineLimit,
  multilineTextAlignment,
  pickerStyle,
  tag,
  textInputAutocapitalization,
} from "@expo/ui/swift-ui/modifiers";
import {
  type ComponentProps,
  memo,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import { useWindowDimensions } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { scrollToFocus } from "@/components/native/swift-ui/scroll-to-focus";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { SheetToastHost } from "@/components/ui/toast";
import { Header } from "@/features/manga/components/field-header.ios";
import { useThemeColor } from "@/hooks/use-theme-color";
import {
  COUNT_FIELDS,
  COVER_FIELD,
  DATE_FIELDS,
  DATE_PARTS,
  type TextField as Field,
  KINDS,
  MORE_FIELDS,
  PREFERRED,
  RELEASES,
  REQUIRED_HINT,
  SYNONYMS_FIELD,
  TITLE_FIELDS,
} from "./constants";
import { useAddManga } from "./hooks/use-add-manga";

type AddManga = ReturnType<typeof useAddManga>;

function Problem({ error }: { error?: string }) {
  const destructive = useThemeColor("destructive");
  if (!error) return null;
  return (
    <Text textStyle="footnote" modifiers={[foregroundStyle(destructive)]}>
      {error}
    </Text>
  );
}

/** The name over a field too wide to sit beside it; the field reads it. */
const nameAbove = (name: string) => (
  <Text
    textStyle="footnote"
    modifiers={[foregroundStyle("secondary"), accessibilityHidden()]}
  >
    {name}
  </Text>
);

/** One text field: typing flows native → JS; nothing writes back. */
function Row({
  label,
  name,
  placeholder,
  initial,
  input,
  error,
  takesFocus,
  onFocused,
  onChange,
}: {
  /** What VoiceOver reads. */
  label: string;
  /** Drawn by the field: beside a link or a number, above any other text. */
  name?: string;
  placeholder: string;
  initial: string;
  input?: Field["input"];
  error?: string;
  /** Save refused it: it takes the keyboard and scrolls into view. */
  takesFocus: boolean;
  onFocused: () => void;
  onChange: (text: string) => void;
}) {
  const text = useNativeState(initial);
  const field = useRef<TextFieldRef>(null);
  const hasFocus = useRef(false);
  const focused = useEffectEvent(onFocused);
  useEffect(() => {
    if (!takesFocus) return;
    // No event comes from a field that has focus already: `scrollToFocus`
    // needs a moment to see the search start, then scrolls back to it.
    if (hasFocus.current) setTimeout(focused, 100);
    // Rejects on a row just mounted, which `autoFocus` covers.
    else field.current?.focus().catch(() => {});
  }, [takesFocus]);
  const font = useFont();
  // At accessibility sizes every name goes above, so the field gets the width
  const large = useWindowDimensions().fontScale >= 1.5;
  const beside = !!name && !large && (input === "url" || input === "number");
  return (
    <VStack alignment="leading" spacing={4}>
      {name && !beside && nameAbove(name)}
      <HStack spacing={8}>
        {beside && <Text modifiers={[accessibilityHidden()]}>{name}</Text>}
        <TextField
          ref={field}
          text={text}
          autoFocus={takesFocus}
          onFocusChange={(has) => {
            hasFocus.current = has;
            if (has && takesFocus) onFocused();
          }}
          placeholder={placeholder}
          axis={input === "lines" ? "vertical" : undefined}
          onTextChange={onChange}
          modifiers={[
            font,
            accessibilityLabel(label),
            ...(beside ? [multilineTextAlignment("trailing")] : []),
            ...(input === "lines"
              ? [lineLimit(2, { reservesSpace: true })]
              : []),
            ...(input === "url"
              ? [
                  keyboardType("url"),
                  textInputAutocapitalization("never"),
                  autocorrectionDisabled(),
                ]
              : []),
            ...(input === "number" ? [keyboardType("numeric")] : []),
          ]}
        />
      </HStack>
      <Problem error={error} />
    </VStack>
  );
}

const FormRow = memo(function FormRow({
  field,
  onChange,
  ...props
}: Pick<
  ComponentProps<typeof Row>,
  "name" | "initial" | "error" | "takesFocus" | "onFocused"
> & { field: Field; onChange: AddManga["set"] }) {
  return (
    <Row
      label={field.label}
      placeholder={field.placeholder}
      input={field.input}
      onChange={(text) => onChange(field.key, text)}
      {...props}
    />
  );
});

const textRow = (field: Field, add: AddManga, name = field.label) => (
  <FormRow
    key={field.key}
    field={field}
    name={name}
    initial={add.form[field.key]}
    error={add.errors[field.key]}
    takesFocus={add.takesFocus(field.key)}
    onFocused={add.focused}
    onChange={add.set}
  />
);

const DateRow = memo(function DateRow({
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
  return (
    <VStack alignment="leading" spacing={4}>
      {nameAbove(label)}
      <HStack spacing={8}>
        {DATE_PARTS.map(({ part, label: name, placeholder }) => (
          <Row
            key={part}
            label={`${label} ${name.toLowerCase()}`}
            placeholder={placeholder}
            initial={value[part]}
            input="number"
            takesFocus={part === refused}
            onFocused={onFocused}
            onChange={(text) => onChange(key, { ...value, [part]: text })}
          />
        ))}
      </HStack>
      <Problem error={error} />
    </VStack>
  );
});

function Choice({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: string;
  items: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const primary = useThemeColor("primary");
  return (
    <Picker
      // A menu Picker keeps the tint it was built with.
      key={primary}
      label={<Text>{label}</Text>}
      selection={value}
      onSelectionChange={(next: string | null) => onChange(next ?? "")}
      modifiers={[pickerStyle("menu")]}
    >
      {items.map((item) => (
        <Text key={item.value} modifiers={[tag(item.value)]}>
          {item.label}
        </Text>
      ))}
    </Picker>
  );
}

/** A manga added by hand: its titles, and the catalog's other fields. */
export function AddManga() {
  const add = useAddManga();
  const { more, form, set } = add;

  return (
    <>
      <Host className="flex-1">
        <VStack spacing={0}>
          <Header
            title={add.editing ? "Edit details" : "Add manga"}
            onCancel={add.close}
            onConfirm={add.save}
            canConfirm={!add.busy}
            confirmLabel="Save"
          />
          <Form modifiers={[scrollToFocus(add.seeking)]}>
            <Section
              header={<Text>Titles</Text>}
              footer={<Text>{REQUIRED_HINT}</Text>}
            >
              {TITLE_FIELDS.map((field) =>
                textRow(
                  field,
                  add,
                  PREFERRED.find(({ value }) => value === field.key)?.label,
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
            </Section>
            <Section>
              <Button
                onPress={add.toggleMore}
                modifiers={[
                  buttonStyle("plain"),
                  accessibilityValue(more ? "Expanded" : "Collapsed"),
                ]}
              >
                <HStack modifiers={ROW_FILL}>
                  <Text>More details</Text>
                  <Spacer />
                  <Icon
                    name={more ? Icons.collapse : Icons.expand}
                    color="inherit"
                    modifiers={[foregroundStyle("secondary")]}
                  />
                </HStack>
              </Button>
            </Section>
            {add.moreShown && (
              <Section>
                {textRow(COVER_FIELD, add)}
                {textRow(SYNONYMS_FIELD, add)}
                <Choice
                  label="Format"
                  value={form.kind}
                  items={KINDS}
                  onChange={(kind) =>
                    set("kind", kind as AddManga["form"]["kind"])
                  }
                />
                <Choice
                  label="Release"
                  value={form.status}
                  items={RELEASES}
                  onChange={(status) => set("status", status)}
                />
                {COUNT_FIELDS.map((field) => textRow(field, add))}
                {DATE_FIELDS.map((date) => (
                  <DateRow
                    key={date.key}
                    date={date}
                    value={form[date.key]}
                    error={add.errors[date.key]}
                    refused={add.refusedPart(date.key)}
                    onFocused={add.focused}
                    onChange={set}
                  />
                ))}
                {MORE_FIELDS.map((field) => textRow(field, add))}
                <Toggle
                  label="Adult content"
                  isOn={form.adult}
                  onIsOnChange={(adult) => set("adult", adult)}
                />
              </Section>
            )}
          </Form>
        </VStack>
      </Host>
      <SheetToastHost />
      <Dialog {...add.dialog} />
      <Dialog {...add.twinDialog} />
    </>
  );
}
