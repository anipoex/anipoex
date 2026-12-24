import {
  Button,
  Form,
  HStack,
  Picker,
  Section,
  Spacer,
  TextField,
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
import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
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

/** One text field: typing flows native → JS; nothing writes back. */
function Row({
  label,
  labeled,
  placeholder,
  initial,
  input,
  error,
  onChange,
}: {
  label: string;
  /** Draws `label` by the field, when the example alone is ambiguous. */
  labeled?: boolean;
  /** Shown in the empty field; `label` is what VoiceOver reads. */
  placeholder: string;
  initial: string;
  input?: Field["input"];
  error?: string;
  onChange: (text: string) => void;
}) {
  const text = useNativeState(initial);
  const font = useFont();
  // At accessibility sizes the label goes above the field, which gets the width
  const stacked = useWindowDimensions().fontScale >= 1.5;
  const name = labeled && (
    <Text modifiers={[accessibilityHidden()]}>{label}</Text>
  );
  return (
    <VStack alignment="leading" spacing={4}>
      {stacked && name}
      <HStack spacing={8}>
        {!stacked && name}
        <TextField
          text={text}
          placeholder={placeholder}
          axis={input === "lines" ? "vertical" : undefined}
          onTextChange={onChange}
          modifiers={[
            font,
            accessibilityLabel(label),
            ...(labeled && !stacked
              ? [multilineTextAlignment("trailing")]
              : []),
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

const textRow = (field: Field, add: AddManga) => (
  <Row
    key={field.key}
    label={field.label}
    labeled={field.input === "url" || field.input === "number"}
    placeholder={field.placeholder}
    initial={add.form[field.key]}
    input={field.input}
    error={add.errors[field.key]}
    onChange={(text) => add.set(field.key, text)}
  />
);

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
  const [more, setMore] = useState(false);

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
          <Form>
            <Section footer={<Text>{REQUIRED_HINT}</Text>}>
              {TITLE_FIELDS.map((field) => textRow(field, add))}
              <Choice
                label="Preferred title"
                value={add.form.preferred}
                items={PREFERRED}
                onChange={(preferred) =>
                  add.set(
                    "preferred",
                    preferred as AddManga["form"]["preferred"],
                  )
                }
              />
            </Section>
            <Section>
              <Button
                onPress={() => setMore(!more)}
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
            {more && (
              <Section>
                {textRow(COVER_FIELD, add)}
                {textRow(SYNONYMS_FIELD, add)}
                <Choice
                  label="Format"
                  value={add.form.kind}
                  items={KINDS}
                  onChange={(kind) =>
                    add.set("kind", kind as AddManga["form"]["kind"])
                  }
                />
                <Choice
                  label="Release"
                  value={add.form.status}
                  items={RELEASES}
                  onChange={(status) => add.set("status", status)}
                />
                {COUNT_FIELDS.map((field) => textRow(field, add))}
                {DATE_FIELDS.map(({ key, label }) => (
                  <VStack key={key} alignment="leading" spacing={4}>
                    <Text>{label}</Text>
                    <HStack spacing={8}>
                      {DATE_PARTS.map(({ part, label: name, placeholder }) => (
                        <Row
                          key={part}
                          label={`${label} ${name.toLowerCase()}`}
                          placeholder={placeholder}
                          initial={add.form[key][part]}
                          input="number"
                          onChange={(text) =>
                            add.set(key, { ...add.form[key], [part]: text })
                          }
                        />
                      ))}
                    </HStack>
                    <Problem error={add.errors[key]} />
                  </VStack>
                ))}
                {MORE_FIELDS.map((field) => textRow(field, add))}
                <Toggle
                  label="Adult content"
                  isOn={add.form.adult}
                  onIsOnChange={(adult) => add.set("adult", adult)}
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
