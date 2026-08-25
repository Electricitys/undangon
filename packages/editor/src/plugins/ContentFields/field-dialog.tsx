"use client";

import { FC, useEffect, useRef } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import z from "zod";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import { Field, FieldLabel, FieldDescription } from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import { Switch } from "@repo/ui/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  coerceContentDefault,
  CONTENT_FIELD_CONTROLS,
  contentFieldControl,
  contentFieldNameFromLabel,
  ContentFieldDef,
  ContentSubFieldDef,
  isValidContentFieldName,
  SCALAR_CONTENT_FIELD_CONTROLS,
} from "../../content-fields";

const NAME_MESSAGE =
  "Use letters, numbers and underscores, starting with a letter. Not 'id'.";

const subFieldSchema = z.object({
  name: z.string().refine(isValidContentFieldName, { message: NAME_MESSAGE }),
  label: z.string().min(1, "Give the customer something to read."),
  control: z.string().min(1),
  required: z.boolean(),
});

const schema = z
  .object({
    name: z.string().refine(isValidContentFieldName, { message: NAME_MESSAGE }),
    label: z.string().min(1, "Give the customer something to read."),
    control: z.string().min(1),
    group: z.string().optional(),
    required: z.boolean(),
    halfWidth: z.boolean(),
    placeholder: z.string().optional(),
    helpText: z.string().optional(),
    default: z.string().optional(),
    options: z.string().optional(),
    // Repeater-only.
    fields: z.array(subFieldSchema),
    itemLabel: z.string().optional(),
    minItems: z.string().optional(),
    maxItems: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.control !== "repeater") return;

    if (!values.fields.length) {
      ctx.addIssue({
        code: "custom",
        path: ["fields"],
        message: "Add at least one column, or the customer has nothing to fill.",
      });
    }

    const seen = new Set<string>();
    values.fields.forEach((sub, index) => {
      if (seen.has(sub.name)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", index, "name"],
          message: "Two columns cannot share a name.",
        });
      }
      seen.add(sub.name);
    });

    const min = Number(values.minItems);
    const max = Number(values.maxItems);
    if (values.minItems && values.maxItems && min > max) {
      ctx.addIssue({
        code: "custom",
        path: ["maxItems"],
        message: "The maximum cannot be below the minimum.",
      });
    }
  });

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  name: "",
  label: "",
  control: "text",
  group: "",
  required: false,
  halfWidth: false,
  placeholder: "",
  helpText: "",
  default: "",
  options: "",
  fields: [],
  itemLabel: "",
  minItems: "",
  maxItems: "",
};

/** A positive integer from a text input, or `undefined` for blank/rubbish. */
const optionalCount = (raw?: string): number | undefined => {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
};

export const ContentFieldDialog: FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing; absent when creating. */
  field?: ContentFieldDef;
  /** Names already in use, for duplicate rejection. */
  takenNames: string[];
  onSubmit: (field: ContentFieldDef) => void;
}> = ({ open, onOpenChange, field, takenNames, onSubmit }) => {
  const isEdit = !!field;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });

  // Re-seed whenever the dialog opens, so switching between "add" and "edit
  // field X" never shows stale values from the previous open.
  useEffect(() => {
    if (!open) return;
    nameTouched.current = false;
    columnNameTouched.current = {};
    form.reset(
      field
        ? {
            name: field.name,
            label: field.label,
            control: field.control,
            group: field.group ?? "",
            required: field.required ?? false,
            halfWidth: field.span === "half",
            placeholder: field.placeholder ?? "",
            helpText: field.helpText ?? "",
            default:
              field.default === undefined || typeof field.default === "object"
                ? ""
                : String(field.default),
            options: field.options?.join("\n") ?? "",
            fields: (field.fields ?? []).map((sub) => ({
              name: sub.name,
              label: sub.label,
              control: sub.control,
              required: sub.required ?? false,
            })),
            itemLabel: field.itemLabel ?? "",
            minItems: field.minItems?.toString() ?? "",
            maxItems: field.maxItems?.toString() ?? "",
          }
        : EMPTY,
    );
  }, [open, field, form]);

  const control = form.watch("control");
  const isRepeater = control === "repeater";
  const columns = useFieldArray({ control: form.control, name: "fields" });
  /** Column names present when the dialog opened — those are the immutable ones. */
  const existingColumnNames = field?.fields?.map((sub) => sub.name) ?? [];

  /**
   * Whether the designer has taken the name over from the autofill.
   *
   * A **ref**, not react-hook-form's `dirtyFields`: `setValue` marks a field dirty
   * too, so the autofill's own writes would immediately switch itself off. Only a
   * keystroke in the name box counts, and clearing the box hands control back —
   * which is the natural way to say "go on then, derive it".
   */
  const nameTouched = useRef(false);
  // Keyed by `useFieldArray`'s row id, not by index: removing a column shifts
  // every index after it, which would hand one column's "leave my name alone"
  // flag to its neighbour.
  const columnNameTouched = useRef<Record<string, boolean>>({});

  const labelReg = form.register("label");
  const nameReg = form.register("name");

  /**
   * Label → field name, as the designer types.
   *
   * Only while *creating*: the name is the immutable identity of a field (the
   * input is `readOnly` when editing), because renaming would orphan every
   * `content.values.<name>` binding already placed on the canvas.
   *
   * Deduped against `takenNames` so the autofill can never propose a name the
   * submit handler is about to reject.
   */
  const fillNameFromLabel = (label: string) => {
    if (isEdit || nameTouched.current) return;
    form.setValue("name", contentFieldNameFromLabel(label, takenNames), {
      shouldValidate: form.formState.isSubmitted,
    });
  };

  const fillColumnNameFromLabel = (
    index: number,
    rowId: string,
    label: string,
  ) => {
    if (columnNameTouched.current[rowId]) return;
    // A saved column's name is immutable for the same reason a field's is.
    if (existingColumnNames.includes(form.getValues(`fields.${index}.name`))) return;
    const siblings = form
      .getValues("fields")
      .map((sub, i) => (i === index ? "" : sub.name))
      .filter(Boolean);
    form.setValue(
      `fields.${index}.name`,
      contentFieldNameFromLabel(label, siblings),
      { shouldValidate: form.formState.isSubmitted },
    );
  };

  const handleSubmit = (values: FormValues) => {
    // Renaming would orphan every `content.values.<name>` binding already placed
    // on the canvas, so the name is the immutable identity and only the label is
    // editable after creation.
    if (!isEdit && takenNames.includes(values.name)) {
      form.setError("name", { message: "A field with that name already exists." });
      return;
    }

    const selected = contentFieldControl(values.control);
    const repeater = selected.value === "repeater";

    onSubmit({
      name: values.name,
      type: selected.type,
      control: selected.value,
      label: values.label,
      ...(values.group?.trim() && { group: values.group.trim() }),
      ...(values.required && { required: true }),
      ...(values.placeholder?.trim() && { placeholder: values.placeholder.trim() }),
      ...(values.helpText?.trim() && { helpText: values.helpText.trim() }),
      // A repeater's sample rows are authored in the Sample tab, so this dialog
      // must **carry them through** rather than omit them: `upsert` replaces the
      // whole schema entry, so emitting no `default` here would silently destroy
      // a gallery's sample rows the first time someone re-labelled the field.
      // Scalars coerce, so a Number field stops storing the string "25".
      ...(repeater
        ? field?.default !== undefined && { default: field.default }
        : coerceContentDefault(selected.value, values.default) !== undefined && {
            default: coerceContentDefault(selected.value, values.default),
          }),
      ...(selected.value === "select" && {
        options: (values.options ?? "")
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
      }),
      ...(repeater && {
        fields: values.fields.map((sub) => {
          const subControl = contentFieldControl(sub.control);
          return {
            name: sub.name,
            type: subControl.type,
            control: subControl.value as ContentSubFieldDef["control"],
            label: sub.label,
            ...(sub.required && { required: true }),
          };
        }),
        ...(values.itemLabel?.trim() && { itemLabel: values.itemLabel.trim() }),
        ...(optionalCount(values.minItems) !== undefined && {
          minItems: optionalCount(values.minItems),
        }),
        ...(optionalCount(values.maxItems) !== undefined && {
          maxItems: optionalCount(values.maxItems),
        }),
      }),
      // The third of the three mappings `span` travels through (defaults, edit
      // reset, submit) — `upsert` replaces the whole schema entry, so missing
      // one silently strips the width off every edited field (the ADR 0010
      // whole-entry trap). Gated on the same rule `spanOf` renders by.
      ...(values.halfWidth &&
        !["repeater", "textarea", "image"].includes(selected.value) && {
          span: "half" as const,
        }),
      ...(field?.order !== undefined && { order: field.order }),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit field" : "Add content field"}</DialogTitle>
          <DialogDescription>
            Something the customer fills in. Bind an element to it from the
            element&apos;s Settings tab.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <div className="flex flex-col gap-4">
            <Field data-invalid={!!form.formState.errors.label}>
              <FieldLabel htmlFor="cf-label">Label</FieldLabel>
              <Input
                id="cf-label"
                placeholder="Bride's name"
                {...labelReg}
                onChange={(event) => {
                  labelReg.onChange(event);
                  fillNameFromLabel(event.target.value);
                }}
              />
              <FieldDescription>
                {form.formState.errors.label?.message ??
                  "What the customer sees above the input."}
              </FieldDescription>
            </Field>

            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="cf-name">Field name</FieldLabel>
              <Input
                id="cf-name"
                placeholder="brideName"
                className="font-mono"
                readOnly={isEdit}
                disabled={isEdit}
                {...nameReg}
                onChange={(event) => {
                  nameReg.onChange(event);
                  // Emptying it is how you ask for the autofill back.
                  nameTouched.current = event.target.value.length > 0;
                }}
              />
              <FieldDescription>
                {form.formState.errors.name?.message ??
                  (isEdit
                    ? "Fixed after creation — renaming would break elements already bound to it."
                    : `Filled in from the label. Used in bindings as content.values.${
                        form.watch("name") || "…"
                      }`)}
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="cf-control">Type</FieldLabel>
              <Select
                value={control}
                onValueChange={(v) => form.setValue("control", v)}
              >
                <SelectTrigger id="cf-control">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTENT_FIELD_CONTROLS.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {isRepeater && (
              <>
                <Field data-invalid={!!form.formState.errors.fields}>
                  <FieldLabel>Columns</FieldLabel>
                  <div className="flex flex-col gap-2">
                    {columns.fields.map((row, index) => {
                      // Immutable once saved, for the same reason a field's name
                      // is: every binding on the canvas is
                      // `{collectionId, path: <column name>}`, and a rename would
                      // orphan them all with no warning — the bound elements
                      // would simply go blank.
                      const locked = existingColumnNames.includes(
                        form.watch(`fields.${index}.name`),
                      );
                      return (
                        <div
                          key={row.id}
                          className="border-input flex flex-col gap-2 rounded-md border p-2"
                        >
                          <div className="flex items-center gap-2">
                            <Input
                              className="flex-1"
                              placeholder="Label, e.g. Caption"
                              {...form.register(`fields.${index}.label`, {
                                onChange: (event) =>
                                  fillColumnNameFromLabel(
                                    index,
                                    row.id,
                                    event.target.value,
                                  ),
                              })}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === 0}
                              onClick={() => columns.move(index, index - 1)}
                              aria-label="Move column up"
                            >
                              <ChevronUp className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === columns.fields.length - 1}
                              onClick={() => columns.move(index, index + 1)}
                              aria-label="Move column down"
                            >
                              <ChevronDown className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => columns.remove(index)}
                              aria-label="Remove column"
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              className="flex-1 font-mono text-xs"
                              placeholder="caption"
                              readOnly={locked}
                              disabled={locked}
                              {...form.register(`fields.${index}.name`, {
                                onChange: (event) => {
                                  columnNameTouched.current[row.id] =
                                    event.target.value.length > 0;
                                },
                              })}
                            />
                            <Select
                              value={form.watch(`fields.${index}.control`)}
                              onValueChange={(v) =>
                                form.setValue(`fields.${index}.control`, v)
                              }
                            >
                              <SelectTrigger className="w-40">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {SCALAR_CONTENT_FIELD_CONTROLS.map((c) => (
                                  <SelectItem key={c.value} value={c.value}>
                                    {c.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          {form.formState.errors.fields?.[index]?.name && (
                            <FieldDescription>
                              {form.formState.errors.fields[index]?.name?.message}
                            </FieldDescription>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-2 self-start"
                    onClick={() =>
                      columns.append({
                        name: "",
                        label: "",
                        control: "text",
                        required: false,
                      })
                    }
                  >
                    <Plus className="size-4" /> Add column
                  </Button>
                  <FieldDescription>
                    {form.formState.errors.fields?.message ??
                      "One row of the list. Bind an element inside the repeat to a column from its Settings tab."}
                  </FieldDescription>
                </Field>

                <Field>
                  <FieldLabel htmlFor="cf-item-label">Name for one row</FieldLabel>
                  <Input
                    id="cf-item-label"
                    placeholder="Photo"
                    {...form.register("itemLabel")}
                  />
                  <FieldDescription>
                    Used on the add button and each row&apos;s heading.
                  </FieldDescription>
                </Field>

                <div className="flex gap-4">
                  <Field className="flex-1">
                    <FieldLabel htmlFor="cf-min">Fewest rows</FieldLabel>
                    <Input id="cf-min" placeholder="0" {...form.register("minItems")} />
                  </Field>
                  <Field
                    className="flex-1"
                    data-invalid={!!form.formState.errors.maxItems}
                  >
                    <FieldLabel htmlFor="cf-max">Most rows</FieldLabel>
                    <Input id="cf-max" placeholder="12" {...form.register("maxItems")} />
                    <FieldDescription>
                      {form.formState.errors.maxItems?.message}
                    </FieldDescription>
                  </Field>
                </div>
              </>
            )}

            {control === "select" && (
              <Field>
                <FieldLabel htmlFor="cf-options">Choices</FieldLabel>
                <Textarea
                  id="cf-options"
                  rows={4}
                  placeholder={"Morning\nAfternoon\nEvening"}
                  {...form.register("options")}
                />
                <FieldDescription>One per line.</FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="cf-group">Section</FieldLabel>
              <Input id="cf-group" placeholder="Couple" {...form.register("group")} />
              <FieldDescription>
                Optional heading that groups related fields in the customer form.
              </FieldDescription>
            </Field>

            {/* A repeater's sample is a set of rows, which is a table rather than
                a box — so it is authored in the Sample tab instead. */}
            {isRepeater ? (
              <FieldDescription>
                Fill this list with sample rows in the <strong>Sample</strong> tab.
                Whatever you put there is what a customer&apos;s invitation starts
                with.
              </FieldDescription>
            ) : (
              <Field>
                <FieldLabel htmlFor="cf-default">Placeholder value</FieldLabel>
                {/* Typed to the control, so the value the designer sees is the
                    value that gets stored. A free-text box here is what let a
                    Number field ship the string "25" — which the customer's form
                    then refused to submit, with no error shown. */}
                {control === "boolean" ? (
                  <Select
                    value={form.watch("default") || ""}
                    onValueChange={(v) => form.setValue("default", v)}
                  >
                    <SelectTrigger id="cf-default">
                      <SelectValue placeholder="No preference" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">Yes</SelectItem>
                      <SelectItem value="false">No</SelectItem>
                    </SelectContent>
                  </Select>
                ) : control === "select" ? (
                  <Select
                    value={form.watch("default") || ""}
                    onValueChange={(v) => form.setValue("default", v)}
                  >
                    <SelectTrigger id="cf-default">
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {(form.watch("options") ?? "")
                        .split("\n")
                        .map((o) => o.trim())
                        .filter(Boolean)
                        .map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="cf-default"
                    type={
                      control === "number"
                        ? "number"
                        : control === "date"
                          ? "date"
                          : control === "datetime"
                            ? "datetime-local"
                            : control === "color"
                              ? "color"
                              : control === "url"
                                ? "url"
                                : "text"
                    }
                    placeholder={control === "number" ? "2" : "Ayu"}
                    {...form.register("default")}
                  />
                )}
                <FieldDescription>
                  Shown on the canvas while you design, and until the customer
                  fills the field in.
                </FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="cf-help">Hint</FieldLabel>
              <Input
                id="cf-help"
                placeholder="As it should appear on the invitation"
                {...form.register("helpText")}
              />
            </Field>

            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="cf-required">Required</FieldLabel>
              <Switch
                id="cf-required"
                checked={form.watch("required")}
                onCheckedChange={(v) => form.setValue("required", v)}
              />
            </div>

            {/* Long text, images and lists always render full width — half a
                grid cell cannot hold them — so the switch is hidden rather than
                offered and ignored. */}
            {!["repeater", "textarea", "image"].includes(control) && (
              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel htmlFor="cf-half-width">Half width</FieldLabel>
                  <Switch
                    id="cf-half-width"
                    checked={form.watch("halfWidth")}
                    onCheckedChange={(v) => form.setValue("halfWidth", v)}
                  />
                </div>
                <FieldDescription>
                  Shares a row with the next half-width field — two short answers
                  side by side, like the couple&apos;s names.
                </FieldDescription>
              </Field>
            )}
          </div>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit">{isEdit ? "Save field" : "Add field"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
