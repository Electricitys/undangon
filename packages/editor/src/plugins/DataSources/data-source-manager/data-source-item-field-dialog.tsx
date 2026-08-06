"use client";

import { FC, useEffect } from "react";
import { useForm } from "react-hook-form";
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
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import { Textarea } from "@repo/ui/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  CONTENT_FIELD_CONTROLS,
  contentFieldControl,
  inferContentFieldControl,
  isValidContentFieldName,
} from "../../../content-fields";

export type FieldDraft = {
  name: string;
  /** GrapesJS primitive, derived from the control. */
  type: string;
  control: string;
  label?: string;
  placeholder?: string;
  options?: string[];
};

const schema = z.object({
  name: z.string().refine(isValidContentFieldName, {
    message: "Letters, numbers and underscores, starting with a letter. Not 'id'.",
  }),
  control: z.string().min(1),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  options: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

/**
 * Create/edit a field on a data source.
 *
 * Replaces the two near-identical add/edit dialogs, which each offered
 * `string | number | color | image` as one "type" — a list that mixed GrapesJS
 * primitives with renderer names, so half the options had no renderer and the
 * other half were not valid primitives. Now the designer picks a *control* and
 * the primitive follows from it.
 */
export const DataSourceItemFieldDialog: FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing. */
  existing?: { name: string; schema: Record<string, unknown> };
  takenNames: string[];
  onSubmit: (draft: FieldDraft) => void;
}> = ({ open, onOpenChange, existing, takenNames, onSubmit }) => {
  const isEdit = !!existing;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", control: "text", label: "", placeholder: "", options: "" },
  });

  useEffect(() => {
    if (!open) return;
    if (existing) {
      const raw = existing.schema;
      form.reset({
        name: existing.name,
        control: inferContentFieldControl(raw),
        label: typeof raw.label === "string" ? raw.label : "",
        placeholder: typeof raw.placeholder === "string" ? raw.placeholder : "",
        options: Array.isArray(raw.options) ? (raw.options as string[]).join("\n") : "",
      });
    } else {
      form.reset({ name: "", control: "text", label: "", placeholder: "", options: "" });
    }
  }, [open, existing, form]);

  const control = form.watch("control");

  const handleSubmit = (values: FormValues) => {
    // Renaming would orphan every `<source>.<record>.<field>` binding already on
    // the canvas, so the name is the immutable identity of a field.
    if (!isEdit && takenNames.includes(values.name)) {
      form.setError("name", { message: "A field with that name already exists." });
      return;
    }

    const selected = contentFieldControl(values.control);

    onSubmit({
      name: values.name,
      type: selected.type,
      control: selected.value,
      ...(values.label?.trim() && { label: values.label.trim() }),
      ...(values.placeholder?.trim() && { placeholder: values.placeholder.trim() }),
      ...(selected.value === "select" && {
        options: (values.options ?? "")
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
      }),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit field" : "Create field"}</DialogTitle>
          <DialogDescription>
            Configure how this field is stored and edited.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <div className="flex flex-col gap-4">
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="ds-field-name">Name</FieldLabel>
              <Input
                id="ds-field-name"
                placeholder="brideName"
                readOnly={isEdit}
                disabled={isEdit}
                {...form.register("name")}
              />
              <FieldDescription>
                {form.formState.errors.name?.message ??
                  (isEdit
                    ? "Fixed after creation — renaming would break anything already bound to it."
                    : "Used in bindings, so it must be a plain identifier.")}
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ds-field-control">Type</FieldLabel>
              <Select
                value={control}
                onValueChange={(v) => form.setValue("control", v)}
              >
                <SelectTrigger id="ds-field-control">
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
              <FieldDescription>
                Stored as{" "}
                <span className="font-mono">
                  {contentFieldControl(control).type}
                </span>
                .
              </FieldDescription>
            </Field>

            {control === "select" && (
              <Field>
                <FieldLabel htmlFor="ds-field-options">Choices</FieldLabel>
                <Textarea
                  id="ds-field-options"
                  rows={4}
                  placeholder={"Morning\nAfternoon\nEvening"}
                  {...form.register("options")}
                />
                <FieldDescription>One per line.</FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="ds-field-label">Label</FieldLabel>
              <Input
                id="ds-field-label"
                placeholder="Bride's name"
                {...form.register("label")}
              />
              <FieldDescription>
                Optional. Shown as the column heading instead of the raw name.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="ds-field-placeholder">Placeholder</FieldLabel>
              <Input
                id="ds-field-placeholder"
                placeholder="Ayu"
                {...form.register("placeholder")}
              />
            </Field>
          </div>

          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit">{isEdit ? "Save field" : "Create field"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
