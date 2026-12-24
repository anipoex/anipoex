import { Button } from "panelui-web/button";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Select } from "panelui-web/select";
import { Sheet } from "panelui-web/sheet";
import { Switch } from "panelui-web/switch";
import { Textarea } from "panelui-web/textarea";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { AnimatedVisibility } from "@/components/ui/animated-visibility";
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

function TextRow({
  field,
  add,
  hint,
  autoFocus,
}: {
  field: TextField;
  add: AddManga;
  hint?: string;
  autoFocus?: boolean;
}) {
  const error = add.errors[field.key];
  const props = {
    value: add.form[field.key],
    placeholder: field.placeholder,
    onChange: (event: { target: { value: string } }) =>
      add.set(field.key, event.target.value),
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
}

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
  const [more, setMore] = useState(false);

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
          {TITLE_FIELDS.map((field, i) => (
            <TextRow
              key={field.key}
              field={field}
              add={add}
              hint={i === 0 ? REQUIRED_HINT : undefined}
              autoFocus={i === 0}
            />
          ))}
          <Choice
            label="Preferred title"
            value={add.form.preferred}
            items={PREFERRED}
            onChange={(preferred) =>
              add.set("preferred", preferred as AddManga["form"]["preferred"])
            }
          />
          <Button
            type="button"
            variant="secondary"
            aria-expanded={more}
            onClick={() => setMore(!more)}
            className="self-end"
          >
            More details
            <Icon name={more ? Icons.collapse : Icons.expand} inline />
          </Button>
          {/* `inert` sits outside: the fold keeps its children as last shown. */}
          <div inert={!more}>
            <AnimatedVisibility visible={more}>
              <View className="gap-4 pb-2">
                <TextRow field={COVER_FIELD} add={add} />
                <TextRow field={SYNONYMS_FIELD} add={add} />
                <View className="flex-row gap-3 *:flex-1">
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
                </View>
                <View className="flex-row gap-3 *:flex-1">
                  {COUNT_FIELDS.map((field) => (
                    <TextRow key={field.key} field={field} add={add} />
                  ))}
                </View>
                {DATE_FIELDS.map(({ key, label }) => (
                  <Field key={key} invalid={!!add.errors[key]}>
                    <Field.Label>{label}</Field.Label>
                    <View className="flex-row gap-2">
                      {DATE_PARTS.map(
                        ({ part, label: name, placeholder, length }) => (
                          <Input
                            key={part}
                            aria-label={`${label} ${name.toLowerCase()}`}
                            placeholder={placeholder}
                            inputMode="numeric"
                            maxLength={length}
                            value={add.form[key][part]}
                            onChange={(event) =>
                              add.set(key, {
                                ...add.form[key],
                                [part]: event.target.value,
                              })
                            }
                            className="flex-1"
                          />
                        ),
                      )}
                    </View>
                    <Field.Error match={!!add.errors[key]}>
                      {add.errors[key]}
                    </Field.Error>
                  </Field>
                ))}
                {MORE_FIELDS.map((field) => (
                  <TextRow key={field.key} field={field} add={add} />
                ))}
                <Field className="flex-row items-center justify-between">
                  <Field.Label>{LABELS.adult}</Field.Label>
                  <Switch
                    checked={add.form.adult}
                    onCheckedChange={(adult) => add.set("adult", adult)}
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
