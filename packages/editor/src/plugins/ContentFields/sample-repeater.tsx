"use client";

import { FC } from "react";
import { ChevronDownIcon, ChevronUpIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@repo/ui/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import {
  ContentFieldDef,
  normalizeRepeaterValue,
  repeaterRowDefaults,
} from "../../content-fields";
import { SampleControl } from "./sample-control";
import {
  rowsAppended,
  rowsMoved,
  rowsRemoved,
  rowsWithCell,
} from "./sample-values";

/**
 * Sample rows for one repeatable field.
 *
 * The columns cannot go through `fieldRendererFor` like a scalar field does: a
 * cell lives at `record.get('gallery')[i].caption`, and `useRecordField` binds to
 * a *record field*, which that is not. Rather than fake a `DataRecord` proxying
 * into the array — a cast the compiler cannot check, which would break the day a
 * renderer reached for a method the proxy lacks — the cells drive the same widgets
 * directly through {@link SampleControl}. That is the reason the controls were
 * split from their record binding in the first place.
 *
 * Rows are always re-read through `normalizeRepeaterValue`, so a stale row left
 * over from a since-removed column, or junk in the jsonb, cannot reach the inputs.
 */
export const SampleRepeaterField: FC<{
  field: ContentFieldDef;
  /** Current stored value for this field, straight off the record. */
  value: unknown;
  /**
   * Writes the whole array — the record and the field's default.
   *
   * `mode` is threaded so the signature matches `setSampleValue`'s, but every
   * write from this subtree is a **commit**: cells no longer debounce (see
   * `sample-control.tsx` for why), and structural changes never did.
   *
   * ⚠️ The previous version of this note claimed structural changes were safe
   * because they "immediately re-read the array from the record". That was the
   * assumption that failed: a debounced cell edit is *not yet in the record*, and
   * rows are keyed by index, so a reorder could commit a queued value onto the row
   * that had moved into that index. Committing cells immediately is what makes the
   * claim true rather than aspirational.
   */
  onChange: (
    rows: Record<string, unknown>[],
    mode?: { commit?: boolean },
  ) => void;
}> = ({ field, value, onChange }) => {
  const rows = normalizeRepeaterValue(field, value);
  const columns = field.fields ?? [];
  const noun = field.itemLabel?.trim() || "Item";

  // The floor is one row, not zero, and that is a correctness rule rather than a
  // nicety: an empty collection does not clear on the canvas — GrapesJS keeps the
  // template item and hides it with `display:none`, which then gets baked into the
  // saved stylesheet. Never letting the designer reach zero means the artifact is
  // never minted while they work. `withoutCollectionArtifacts` sweeps it on save
  // for the cases this cannot prevent.
  const floor = Math.max(1, field.minItems ?? 0);
  const atMin = rows.length <= floor;
  const atMax = field.maxItems !== undefined && rows.length >= field.maxItems;

  if (columns.length === 0) {
    return (
      <Field>
        <FieldLabel>{field.label}</FieldLabel>
        <FieldDescription>
          Add at least one column to this list in the Fields tab, then fill it in
          here.
        </FieldDescription>
      </Field>
    );
  }

  return (
    <Field>
      <div className="flex items-baseline gap-1">
        <FieldLabel className="grow">{field.label}</FieldLabel>
        <span className="text-muted-foreground text-xs">
          {rows.length}
          {field.maxItems !== undefined && ` / ${field.maxItems}`}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <div
            // Index is the identity here: rows have no id, and reordering is
            // explicit, so there is nothing stabler to key on.
            key={index}
            className="border-input flex flex-col gap-2 rounded-md border p-2"
          >
            <div className="flex items-center gap-1">
              <span className="grow text-xs font-medium">
                {noun} {index + 1}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={index === 0}
                onClick={() => onChange(rowsMoved(rows, index, -1))}
                title="Move up"
              >
                <ChevronUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={index === rows.length - 1}
                onClick={() => onChange(rowsMoved(rows, index, 1))}
                title="Move down"
              >
                <ChevronDownIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={atMin}
                onClick={() => onChange(rowsRemoved(rows, index))}
                title={
                  atMin
                    ? `Keep at least ${floor} — an empty list cannot preview`
                    : `Remove ${noun.toLowerCase()}`
                }
              >
                <XIcon />
              </Button>
            </div>

            {columns.map((column) => (
              <Field key={column.name}>
                <FieldLabel className="text-xs">{column.label}</FieldLabel>
                <SampleControl
                  control={column.control}
                  schema={column as unknown as Record<string, unknown>}
                  value={row[column.name]}
                  onChange={(next, mode) =>
                    onChange(
                      rowsWithCell(rows, index, column.name, next),
                      mode,
                    )
                  }
                />
              </Field>
            ))}
          </div>
        ))}
      </div>

      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={atMax}
        onClick={() => onChange(rowsAppended(rows, repeaterRowDefaults(field)))}
        title={atMax ? `At most ${field.maxItems} allowed` : undefined}
      >
        <PlusIcon />
        Add {noun.toLowerCase()}
      </Button>

      {field.helpText && <FieldDescription>{field.helpText}</FieldDescription>}
    </Field>
  );
};
