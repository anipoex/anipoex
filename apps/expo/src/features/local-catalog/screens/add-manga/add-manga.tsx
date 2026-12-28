import { Button } from "panelui-web/button";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Select } from "panelui-web/select";
import { Sheet } from "panelui-web/sheet";
import { Switch } from "panelui-web/switch";
import { Textarea } from "panelui-web/textarea";
import { memo, useEffect, useEffectEvent, useRef, useState } from "react";
import { View } from "react-native";
import { SheetHeader } from "@/components/blocks/sheet-header";
import {
  AnimatedVisibility,
  DURATION_MS,
} from "@/components/ui/animated-visibility";
import { BottomSheet, SHEET_CLOSE_MS } from "@/components/ui/bottom-sheet";
import { Dialog } from "@/components/ui/dialog";
import { Icon, Icons } from "@/components/ui/icon";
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

const LABELS = { adult: "Adult content" };

type AddManga = ReturnType<typeof useAddManga>;

/** Focuses the field when Save refuses it (`takes`), and scrolls to it. */
function useRefused<T extends HTMLElement>(
  takes: boolean,
  onFocused: () => void,
) {
  const ref = useRef<T>(null);
  const focused = useEffectEvent(onFocused);
  useEffect(() => {
    const field = ref.current;
    if (!takes || !field) return;
    // A scroll while "More details" unfolds would stick inside its clip.
    field.focus({ preventScroll: true });
    setTimeout(() => field.scrollIntoView({ block: "center" }), DURATION_MS);
    focused();
  }, [takes]);
  return ref;
}

function DatePart({
  value,
  takesFocus,
  onFocused,
  onChange,
  date: { key, label },
  part: { part, label: name, placeholder, length },
}: {
  value: AddManga["form"]["start"];
  takesFocus: boolean;
  onFocused: () => void;
  onChange: AddManga["set"];
  date: (typeof DATE_FIELDS)[number];
  part: (typeof DATE_PARTS)[number];
}) {
  const ref = useRefused<HTMLInputElement>(takesFocus, onFocused);
  return (
    <Input
      ref={ref}
      aria-label={`${label} ${name.toLowerCase()}`}
      // The Field's label, "Started" on all three, would win over it.
      aria-labelledby={undefined}
      placeholder={placeholder}
      inputMode="numeric"
      maxLength={length}
      value={value[part]}
      onChange={(event) =>
        onChange(key, { ...value, [part]: event.target.value })
      }
      className="flex-1"
    />
  );
}

const FormRow = memo(function FormRow({
  field,
  value,
  error,
  takesFocus,
  onFocused,
  onChange,
  hint,
  autoFocus,
}: {
  field: TextField;
  value: string;
  error?: string;
  takesFocus: boolean;
  onFocused: () => void;
  onChange: AddManga["set"];
  hint?: string;
  autoFocus?: boolean;
}) {
  const ref = useRefused<HTMLInputElement & HTMLTextAreaElement>(
    takesFocus,
    onFocused,
  );
  const props = {
    ref,
    value,
    placeholder: field.placeholder,
    onChange: (event: { target: { value: string } }) =>
      onChange(field.key, event.target.value),
  };
  return (
    <Field invalid={!!error}>
      <Field.Label>{field.label}</Field.Label>
      {field.input === "lines" ? (
        <Textarea {...props} minRows={2} maxRows={8} />
      ) : (
        <Input
          {...props}
          autoFocus={autoFocus}
          type={field.input === "url" ? "url" : "text"}
          inputMode={field.input === "number" ? "numeric" : undefined}
        />
      )}
      {hint && <Field.Description>{hint}</Field.Description>}
      <Field.Error match={!!error}>{error}</Field.Error>
    </Field>
  );
});

const textRow = (
  field: TextField,
  add: AddManga,
  props?: { hint: string; autoFocus: boolean },
) => (
  <FormRow
    key={field.key}
    field={field}
    value={add.form[field.key]}
    error={add.errors[field.key]}
    takesFocus={add.takesFocus(field.key)}
    onFocused={add.focused}
    onChange={add.set}
    {...props}
  />
);

const DateRow = memo(function DateRow({
  date,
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
    <Field invalid={!!error}>
      <Field.Label>{date.label}</Field.Label>
      <View className="flex-row gap-2">
        {DATE_PARTS.map((part) => (
          <DatePart
            key={part.part}
            value={value}
            takesFocus={part.part === refused}
            onFocused={onFocused}
            onChange={onChange}
            date={date}
            part={part}
          />
        ))}
      </View>
      <Field.Error match={!!error}>{error}</Field.Error>
    </Field>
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
  return (
    <Field>
      <Field.Label>{label}</Field.Label>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => onChange(next ?? "")}
      >
        <Select.Trigger>
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {items.map((item) => (
            <Select.Item key={item.value} value={item.value}>
              {item.label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
    </Field>
  );
}

/** A manga added by hand: its titles, and the catalog's other fields. */
export function AddManga() {
  const add = useAddManga();
  const [open, setOpen] = useState(false);
  const { more, form, set } = add;

  useEffect(() => {
    setOpen(true);
  }, []);

  const leave = () => {
    // A second dismiss while it closes would go back twice.
    if (!open) return;
    setOpen(false);
    // shortcut: the sheet has no close-end event; leave once it's down.
    setTimeout(add.close, SHEET_CLOSE_MS);
  };
  const close = add.guard(leave);

  return (
    <BottomSheet
      isPresented={open}
      onDismiss={close}
      snapPoints={["full"]}
      snapPointsDirection="bottom"
    >
      <SheetHeader title={add.editing ? "Edit details" : "Add manga"} />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          add.save();
        }}
      >
        <Sheet.Body className="flex min-w-0! flex-col gap-4 px-4 pb-0">
          {TITLE_FIELDS.map((field, i) =>
            textRow(
              field,
              add,
              i === 0 ? { hint: REQUIRED_HINT, autoFocus: true } : undefined,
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
          <Button
            type="button"
            variant="secondary"
            aria-expanded={more}
            onClick={add.toggleMore}
            className="self-end"
          >
            More details
            <Icon name={more ? Icons.collapse : Icons.expand} inline />
          </Button>
          {/* `inert` sits outside: the fold keeps its children as last shown. */}
          <div inert={!more}>
            <AnimatedVisibility visible={add.moreShown}>
              <View className="gap-4 pb-2">
                {textRow(COVER_FIELD, add)}
                {textRow(SYNONYMS_FIELD, add)}
                <View className="flex-row gap-3 *:flex-1">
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
                </View>
                <View className="flex-row gap-3 *:flex-1">
                  {COUNT_FIELDS.map((field) => textRow(field, add))}
                </View>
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
                <Field className="flex-row items-center justify-between">
                  <Field.Label>{LABELS.adult}</Field.Label>
                  <Switch
                    checked={form.adult}
                    onCheckedChange={(adult) => set("adult", adult)}
                  />
                </Field>
              </View>
            </AnimatedVisibility>
          </div>
        </Sheet.Body>
        <Sheet.Footer className="flex-row justify-end gap-2 p-4">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={add.busy}>
            Save
          </Button>
        </Sheet.Footer>
      </form>
      <Dialog {...add.dialog} />
      <Dialog {...add.twinDialog} />
    </BottomSheet>
  );
}
