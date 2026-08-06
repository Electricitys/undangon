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
import {
  CONTENT_FIELD_CONTROLS,
  contentFieldControl,
  ContentFieldDef,
  isValidContentFieldName,
} from "../../content-fields";

const schema = z.object({
  name: z.string().refine(isValidContentFieldName, {
    message:
      "Use letters, numbers and underscores, starting with a letter. Not 'id'.",
  }),
  label: z.string().min(1, "Give the customer something to read."),
  control: z.string().min(1),
  group: z.string().optional(),
  required: z.boolean(),
  placeholder: z.string().optional(),
  helpText: z.string().optional(),
  default: z.string().optional(),
  options: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  name: "",
  label: "",
  control: "text",
  group: "",
  required: false,
  placeholder: "",
  helpText: "",
  default: "",
  options: "",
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
    form.reset(
      field
        ? {
            name: field.name,
            label: field.label,
            control: field.control,
            group: field.group ?? "",
            required: field.required ?? false,
            placeholder: field.placeholder ?? "",
            helpText: field.helpText ?? "",
            default: field.default === undefined ? "" : String(field.default),
            options: field.options?.join("\n") ?? "",
          }
        : EMPTY,
    );
  }, [open, field, form]);

  const control = form.watch("control");

  const handleSubmit = (values: FormValues) => {
    // Renaming would orphan every `content.values.<name>` binding already placed
    // on the canvas, so the name is the immutable identity and only the label is
    // editable after creation.
    if (!isEdit && takenNames.includes(values.name)) {
      form.setError("name", { message: "A field with that name already exists." });
      return;
    }

    const selected = contentFieldControl(values.control);

    onSubmit({
      name: values.name,
      type: selected.type,
      control: selected.value,
      label: values.label,
      ...(values.group?.trim() && { group: values.group.trim() }),
      ...(values.required && { required: true }),
      ...(values.placeholder?.trim() && { placeholder: values.placeholder.trim() }),
      ...(values.helpText?.trim() && { helpText: values.helpText.trim() }),
      ...(values.default?.trim() && { default: values.default.trim() }),
      ...(selected.value === "select" && {
        options: (values.options ?? "")
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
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
                {...form.register("label")}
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
                readOnly={isEdit}
                disabled={isEdit}
                {...form.register("name")}
              />
              <FieldDescription>
                {form.formState.errors.name?.message ??
                  (isEdit
                    ? "Fixed after creation — renaming would break elements already bound to it."
                    : `Used in bindings as content.values.${form.watch("name") || "…"}`)}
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

            {control === "select" && (
              <Field>
                <FieldLabel htmlFor="cf-options">Choices</FieldLabel>
                <textarea
                  id="cf-options"
                  rows={4}
                  className="border-input bg-transparent rounded-md border px-3 py-2 text-sm shadow-xs"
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

            <Field>
              <FieldLabel htmlFor="cf-default">Placeholder value</FieldLabel>
              <Input
                id="cf-default"
                placeholder="Ayu"
                {...form.register("default")}
              />
              <FieldDescription>
                Shown on the canvas while you design, and until the customer fills
                the field in.
              </FieldDescription>
            </Field>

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
