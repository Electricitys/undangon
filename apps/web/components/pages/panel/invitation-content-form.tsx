"use client";

import { FC, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCustomMutation } from "@refinedev/core";
import { toast } from "sonner";
import { ChevronDownIcon } from "lucide-react";
import {
  ContentFieldControl,
  ContentFieldDef,
  groupContentFields,
  normalizeRepeaterValue,
  readContentFields,
} from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/ui/collapsible";
import { Form } from "@repo/ui/components/ui/form";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Separator } from "@repo/ui/components/ui/separator";
import { cn } from "@repo/ui/lib/utils";
import { FormInput } from "@/components/pages/panel/form-input";
import type { FormInputProps } from "@/components/pages/panel/form-input/types";

/** Maps a designer's control choice onto a `FormInput` type. */
const CONTROL_TO_INPUT: Record<ContentFieldControl, FormInputProps["type"]> = {
  text: "input",
  textarea: "textarea",
  number: "number",
  date: "date",
  datetime: "datetime",
  select: "select",
  boolean: "switch",
  color: "color",
  // The full asset library rather than a preloaded dropdown, so a customer can
  // upload the photo they actually want without leaving the form.
  image: "asset",
  url: "input",
  repeater: "repeater",
};


/** A boolean is answered by existing; everything else needs a non-empty value. */
const isFilled = (field: ContentFieldDef, value: unknown): boolean => {
  if (field.control === "boolean") return value !== undefined && value !== null;
  // Checked before the `String(value)` fallback below, which would call an empty
  // array `""` but a one-empty-row array `"[object Object]"` — filled, wrongly.
  if (field.control === "repeater") {
    return Array.isArray(value) && value.length > 0;
  }
  if (typeof value === "number") return !Number.isNaN(value);
  return value !== undefined && value !== null && String(value).trim() !== "";
};

/**
 * Turns the designer's field list into a resolver, so `required` is enforced
 * rather than decorative.
 *
 * Built per field list rather than declared once: the shape is only known at
 * runtime, and the designer's `required` flag has until now been a `*` in a
 * label with nothing behind it — a customer could save a half-filled invitation
 * and only discover the gap on the published page.
 */
/**
 * The rule for one scalar control. Shared by top-level fields and by a
 * repeater's columns, so a `url` column is validated exactly as a `url` field
 * is — including the two-refine dance that keeps an empty optional link valid.
 */
const schemaForControl = (field: {
  control: ContentFieldControl;
  label: string;
  required?: boolean;
}): z.ZodTypeAny => {
  const requiredMessage = `${field.label} is required.`;

  switch (field.control) {
    case "boolean":
      return z.coerce.boolean();
    case "number": {
      const base = z.union([z.number(), z.literal("")]);
      return field.required
        ? base.refine((v) => typeof v === "number" && !Number.isNaN(v), {
            message: requiredMessage,
          })
        : base;
    }
    case "url":
      return z
        .string()
        .refine((v) => !field.required || v.trim() !== "", {
          message: requiredMessage,
        })
        // An empty optional link must stay valid; only validate what was typed.
        .refine((v) => v.trim() === "" || /^https?:\/\/|^\//.test(v.trim()), {
          message: "Enter a full link starting with http:// or https://",
        });
    default:
      return field.required
        ? z.string().trim().min(1, requiredMessage)
        : z.string();
  }
};

const buildSchema = (fields: ContentFieldDef[]) => {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const field of fields) {
    if (field.control === "repeater") {
      // Without this branch the array would fall through to `z.string()`,
      // fail silently, and `handleSubmit` would never fire — a Save button
      // that does nothing at all, with no error anywhere.
      const row = z.object(
        Object.fromEntries(
          (field.fields ?? []).map((sub) => [sub.name, schemaForControl(sub)]),
        ),
      );

      let list = z.array(row);
      if (field.minItems) {
        list = list.min(
          field.minItems,
          `Add at least ${field.minItems} ${(field.itemLabel ?? "item").toLowerCase()}${
            field.minItems === 1 ? "" : "s"
          }.`,
        );
      }
      if (field.maxItems !== undefined) {
        list = list.max(
          field.maxItems,
          `At most ${field.maxItems} allowed.`,
        );
      }
      shape[field.name] = list;
      continue;
    }

    shape[field.name] = schemaForControl(field);
  }

  // Unknown keys are stripped anyway when the payload is rebuilt below.
  return z.object(shape);
};

/**
 * The customer's side of the content-fields contract: a plain form built from
 * whatever the designer declared on the template.
 *
 * This is the point of the whole feature — a customer personalises their
 * invitation by filling in names, photos and dates, without having to drive a
 * drag-and-drop editor. Values are saved to `invitations.contentValues` and
 * merged into the reserved `content` data source at render time, so the
 * published page updates without touching the design.
 */
export const InvitationContentForm: FC<{
  invitationId: string | number;
  /** The invitation's GrapesJS project, which carries the field definitions. */
  data: unknown;
  contentValues?: Record<string, unknown> | null;
  onSaved?: () => void;
}> = ({ invitationId, data, contentValues, onSaved }) => {
  const fields = useMemo(() => readContentFields(data), [data]);
  const schema = useMemo(() => buildSchema(fields), [fields]);

  const defaultValues = useMemo(() => {
    const values: Record<string, unknown> = {};
    for (const field of fields) {
      const stored = contentValues?.[field.name];
      if (field.control === "repeater") {
        // Normalised rather than trusted: `contentValues` is untyped jsonb, and
        // a stale row from a since-removed column would otherwise be handed to
        // `useFieldArray` as a field it has no input for.
        values[field.name] = normalizeRepeaterValue(
          field,
          stored ?? field.default ?? [],
        );
        continue;
      }
      values[field.name] =
        stored ?? field.default ?? (field.control === "boolean" ? false : "");
    }
    return values;
  }, [fields, contentValues]);

  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  // Re-seed when the record loads or the designer's field list changes.
  useEffect(() => {
    form.reset(defaultValues);
  }, [defaultValues, form]);

  // Watched so the meter tracks typing, not just the last save.
  const watched = form.watch();
  const filledCount = fields.filter((f) => isFilled(f, watched[f.name])).length;
  const missingRequired = fields.filter(
    (f) => f.required && !isFilled(f, watched[f.name]),
  ).length;

  const { mutateAsync, mutation } = useCustomMutation();

  const handleSubmit = async (values: Record<string, unknown>) => {
    // Only send declared fields, so a stale key from an earlier template version
    // cannot linger in the stored answers.
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      // The fallback has to match the field's own shape. A repeater defaulting
      // to `""` would be stored as a string, and GrapesJS' `getDataSourceItems`
      // spreads a non-array into an object — so a never-touched gallery would
      // publish one ghost row per character.
      const empty = field.control === "repeater" ? [] : "";
      payload[field.name] = values[field.name] ?? empty;
    }

    try {
      await mutateAsync({
        method: "patch",
        url: `/invitations/update-invitation/${invitationId}`,
        values: { contentValues: payload },
      });
      toast.success("Content saved", {
        richColors: true,
        description: "Your invitation has been updated.",
      });
      onSaved?.();
    } catch {
      toast.error("Could not save your content", {
        richColors: true,
        description: "Please try again.",
      });
    }
  };

  if (fields.length === 0) {
    return (
      <Empty className="py-12">
        <EmptyHeader>
          <EmptyTitle>Nothing to fill in</EmptyTitle>
          <EmptyDescription>
            This template doesn&apos;t define any content fields, so everything is
            edited directly in the designer.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  // Shared with the designer's Sample form, so the two cannot show the same
  // fields in a different order.
  const groups = groupContentFields(fields);

  const percent = Math.round((filledCount / fields.length) * 100);

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(handleSubmit)}
        className="flex max-w-xl flex-col gap-8"
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm font-medium">
              {filledCount} of {fields.length} filled
            </p>
            {missingRequired > 0 && (
              <p className="text-xs text-muted-foreground">
                {missingRequired} required field
                {missingRequired === 1 ? "" : "s"} still empty
              </p>
            )}
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                percent === 100 ? "bg-primary" : "bg-foreground/40",
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>

        {groups.map((group) => (
          <ContentFieldGroup
            key={group.name}
            name={group.name}
            fields={group.fields}
            control={form.control}
          />
        ))}

        <div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving..." : "Save content"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

const ContentFieldGroup: FC<{
  name: string;
  fields: ContentFieldDef[];
  control: ReturnType<typeof useForm<Record<string, unknown>>>["control"];
}> = ({ name, fields, control }) => {
  const [open, setOpen] = useState(true);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex flex-col gap-4">
      <div>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <h3 className="text-sm font-medium">{name}</h3>
            <ChevronDownIcon
              className={cn(
                "size-4 text-muted-foreground transition-transform",
                !open && "-rotate-90",
              )}
            />
          </button>
        </CollapsibleTrigger>
        <Separator className="mt-2" />
      </div>

      <CollapsibleContent className="flex flex-col gap-4">
        {fields.map((field) => (
          <FormInput
            key={field.name}
            // `FormInput`'s props are a discriminated union on `type`, and
            // `type` here is computed from the designer's schema at runtime.
            // TypeScript cannot narrow a dynamic discriminant, so the union
            // collapses to the base member and rejects `options`. The cast is
            // the narrowing we can prove but it cannot.
            {...({
              control,
              name: field.name,
              type: CONTROL_TO_INPUT[field.control],
              label: field.label,
              required: field.required,
              helperText: field.helpText,
              placeholder: field.placeholder,
              options: (field.options ?? []).map((o) => ({
                label: o,
                value: o,
              })),
              // Repeater-only, and inert for every other type.
              fields: field.fields ?? [],
              itemLabel: field.itemLabel,
              minItems: field.minItems,
              maxItems: field.maxItems,
              className: "w-full",
            } as FormInputProps<Record<string, unknown>>)}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
};
