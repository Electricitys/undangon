"use client";

import { FC, ReactNode } from "react";
import * as z from "zod";
import {
  ContentFieldControl,
  ContentFieldDef,
  normalizeRepeaterValue,
  spanOf,
} from "@repo/editor/content-fields";
import { cn } from "@repo/ui/lib/utils";

/**
 * The content form's shared half — everything both surfaces that render a
 * customer's content form must agree on: validation, default seeding, the
 * completion arithmetic and the width grid.
 *
 * Two surfaces render it: the panel's Content tab
 * (`components/pages/panel/invitation-content-form.tsx`) and the anonymous
 * onboarding wizard (`components/pages/start/`). What they must NOT share is
 * the inputs themselves — the panel's `FormInput` dispatcher statically pulls
 * Refine's `useSelect` and the authed asset library, neither of which exists on
 * a public page — so {@link ContentGroupFields} takes the field renderer as a
 * prop and owns only the arrangement. Validation, defaults, grouping and spans
 * are decided here once; which `<input>` paints them is the caller's business.
 */

/**
 * The rule for one scalar control. Shared by top-level fields and by a
 * repeater's columns, so a `url` column is validated exactly as a `url` field
 * is — including the two-refine dance that keeps an empty optional link valid.
 */
export const schemaForControl = (field: {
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

/**
 * The designer's field list as a zod resolver, so `required` is enforced
 * rather than decorative. Takes any field list, which is what makes a per-step
 * schema free: hand it one group's fields and it validates just that step.
 */
export const buildContentSchema = (fields: ContentFieldDef[]) => {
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
        list = list.max(field.maxItems, `At most ${field.maxItems} allowed.`);
      }
      shape[field.name] = list;
      continue;
    }

    shape[field.name] = schemaForControl(field);
  }

  // Unknown keys are stripped anyway when the payload is rebuilt on submit.
  return z.object(shape);
};

/** A boolean is answered by existing; everything else needs a non-empty value. */
export const isFilled = (field: ContentFieldDef, value: unknown): boolean => {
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
 * Form default values: stored answers over designer defaults, each coerced to
 * the shape its input expects. `stored` is untyped jsonb, so a repeater's rows
 * are normalised rather than trusted — a stale row from a since-removed column
 * would otherwise be handed to `useFieldArray` as a field it has no input for.
 */
export const contentFormDefaults = (
  fields: ContentFieldDef[],
  stored?: Record<string, unknown> | null,
): Record<string, unknown> => {
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const value = stored?.[field.name];
    if (field.control === "repeater") {
      values[field.name] = normalizeRepeaterValue(
        field,
        value ?? field.default ?? [],
      );
      continue;
    }
    values[field.name] =
      value ?? field.default ?? (field.control === "boolean" ? false : "");
  }
  return values;
};

/** The meter's two numbers, from live (watched) values. */
export const completionOf = (
  fields: ContentFieldDef[],
  values: Record<string, unknown>,
): { filled: number; missingRequired: number } => ({
  filled: fields.filter((f) => isFilled(f, values[f.name])).length,
  missingRequired: fields.filter((f) => f.required && !isFilled(f, values[f.name]))
    .length,
});

/** The completion meter — the same bar on the panel form and the wizard. */
export const ContentCompletionMeter: FC<{
  fields: ContentFieldDef[];
  values: Record<string, unknown>;
}> = ({ fields, values }) => {
  const { filled, missingRequired } = completionOf(fields, values);
  const percent = fields.length
    ? Math.round((filled / fields.length) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm font-medium">
          {filled} of {fields.length} filled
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
  );
};

/**
 * One group's fields, arranged: a two-column grid on `sm:`, single column on
 * mobile, each field spanning both columns unless the designer marked it half
 * width (`spanOf` owns the coercion, so a stale span on a textarea cannot
 * squeeze it). The heading is the caller's — the panel wraps a Collapsible, the
 * wizard a step header — and so is the input itself, injected as `renderField`
 * because the two surfaces cannot share widget code (see module doc).
 */
export const ContentGroupFields: FC<{
  fields: ContentFieldDef[];
  renderField: (field: ContentFieldDef) => ReactNode;
}> = ({ fields, renderField }) => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    {fields.map((field) => (
      <div
        key={field.name}
        className={cn("min-w-0", spanOf(field) === "full" && "sm:col-span-2")}
      >
        {renderField(field)}
      </div>
    ))}
  </div>
);
