"use client";

import { FieldPath, FieldValues, useFieldArray } from "react-hook-form";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import {
  ContentSubFieldDef,
  repeaterRowDefaults,
} from "@repo/editor/content-fields";
import { Button } from "@repo/ui/components/ui/button";
import { FormMessage } from "@repo/ui/components/ui/form";
import { Label } from "@repo/ui/components/ui/label";
import { FormInput } from "./index";
import type { FormInputProps, RepeaterFormInput } from "./types";

/**
 * The customer's editor for a repeatable field: N rows, each a small form over
 * the columns the designer declared.
 *
 * Reorder is up/down buttons rather than drag. It matches the idiom the
 * designer's Content Fields panel already uses, it is keyboard-accessible with
 * no extra work, and a gallery is typically six photos. `@dnd-kit/*` is already
 * a dependency of this app if drag-reorder is ever wanted.
 */

/** A designer's column control → the input that edits it. Mirrors the parent form's map. */
const SUB_CONTROL_TO_INPUT: Record<
  ContentSubFieldDef["control"],
  FormInputProps["type"]
> = {
  text: "input",
  textarea: "textarea",
  number: "number",
  date: "date",
  datetime: "datetime",
  select: "select",
  boolean: "switch",
  color: "color",
  image: "asset",
  url: "input",
};

export const RepeaterInput = <
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  label,
  description,
  helperText,
  required,
  fields: columns,
  itemLabel,
  minItems,
  maxItems,
}: RepeaterFormInput<TFieldValues, TName, TFieldValues>) => {
  const rows = useFieldArray({
    control,
    // `useFieldArray` types `name` against the array-valued paths of
    // `TFieldValues`; here the shape is only known at runtime, from the
    // designer's schema.
    name: name as never,
  });

  const noun = itemLabel?.trim() || "Item";
  const atMax = maxItems !== undefined && rows.fields.length >= maxItems;
  const atMin = minItems !== undefined && rows.fields.length <= minItems;

  const addRow = () =>
    rows.append(
      repeaterRowDefaults({
        name: String(name),
        type: "json",
        control: "repeater",
        label,
        fields: columns,
      }) as never,
    );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline gap-1">
        <Label className="grow">
          {label}
          {required && <span className="text-destructive"> *</span>}
        </Label>
        <span className="text-muted-foreground text-xs">
          {rows.fields.length}
          {maxItems !== undefined && ` / ${maxItems}`}
        </span>
      </div>

      {description && (
        <p className="text-muted-foreground text-sm">{description}</p>
      )}

      {columns.length === 0 ? (
        <p className="text-muted-foreground border-input rounded-md border border-dashed px-3 py-4 text-center text-sm">
          The designer has not finished setting this list up yet.
        </p>
      ) : (
        <>
          {rows.fields.map((row, index) => (
            <div
              key={row.id}
              className="border-input flex flex-col gap-3 rounded-md border p-3"
            >
              <div className="flex items-center gap-1">
                <span className="grow text-sm font-medium">
                  {noun} {index + 1}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === 0}
                  onClick={() => rows.move(index, index - 1)}
                  aria-label={`Move ${noun} ${index + 1} up`}
                >
                  <ChevronUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={index === rows.fields.length - 1}
                  onClick={() => rows.move(index, index + 1)}
                  aria-label={`Move ${noun} ${index + 1} down`}
                >
                  <ChevronDown className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={atMin}
                  onClick={() => rows.remove(index)}
                  aria-label={`Remove ${noun} ${index + 1}`}
                  title={
                    atMin
                      ? `At least ${minItems} required`
                      : `Remove ${noun} ${index + 1}`
                  }
                >
                  <X className="size-4" />
                </Button>
              </div>

              {columns.map((column) => (
                <FormInput
                  key={column.name}
                  // Same cast as the parent form, for the same reason: `type` is
                  // computed from the designer's schema at runtime, and
                  // TypeScript cannot narrow a discriminated union on a dynamic
                  // discriminant — so the union collapses to its base member and
                  // rejects `options`.
                  {...({
                    control,
                    // Dotted path into the row, which is how `useFieldArray`
                    // addresses a column.
                    name: `${String(name)}.${index}.${column.name}`,
                    type: SUB_CONTROL_TO_INPUT[column.control],
                    label: column.label,
                    required: column.required,
                    placeholder: column.placeholder,
                    helperText: column.helpText,
                    options: (column.options ?? []).map((option) => ({
                      label: option,
                      value: option,
                    })),
                    className: "w-full",
                  } as FormInputProps<TFieldValues, TName, TFieldValues>)}
                />
              ))}
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            disabled={atMax}
            onClick={addRow}
            title={atMax ? `At most ${maxItems} allowed` : undefined}
          >
            <Plus className="size-4" /> Add {noun.toLowerCase()}
          </Button>
        </>
      )}

      {helperText && (
        <p className="text-muted-foreground text-xs">{helperText}</p>
      )}
      {/* Row-count violations (`min`/`max`) attach to the array itself. */}
      <FormMessage />
    </div>
  );
};
