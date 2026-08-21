"use client";

import { FC, useCallback, useEffect, useRef, useState } from "react";
import { ContentFieldControl } from "../../content-fields";
import {
  BooleanControl,
  ColorControl,
  DateControl,
  DateTimeControl,
  ImageControl,
  NumberControl,
  SelectControl,
  TextControl,
  TextareaControl,
  UrlControl,
  type ValueControlProps,
} from "../DataSources/data-source-manager/fields/controls";
import { commitOnFor } from "../DataSources/data-source-manager/fields/commit-cadence";
import { useWriteCadence } from "../DataSources/data-source-manager/fields/use-write-cadence";

/**
 * One widget, chosen by control, driven by a plain value.
 *
 * Used for a repeatable field's cells, where there is no record field to bind to.
 * It is a thin dispatcher over the *same* widgets `FieldRegistry` wraps, so the
 * two surfaces cannot drift: a control added to `controls.tsx` and registered in
 * the registry needs one line here and appears in rows too.
 *
 * Values arrive from jsonb, so each branch coerces on the way in rather than
 * trusting the type — a row that predates a column's type change would otherwise
 * put a string into a number input and log a React warning at best.
 */
const CONTROLS: Record<
  ContentFieldControl,
  FC<ValueControlProps<never>> | undefined
> = {
  text: TextControl as never,
  textarea: TextareaControl as never,
  url: UrlControl as never,
  number: NumberControl as never,
  image: ImageControl as never,
  color: ColorControl as never,
  boolean: BooleanControl as never,
  date: DateControl as never,
  datetime: DateTimeControl as never,
  select: SelectControl as never,
  // A repeater cannot be a column — one level of nesting only — so there is
  // nothing to render and no sensible fallback.
  repeater: undefined,
};

export const SampleControl: FC<{
  control: ContentFieldControl;
  schema?: Record<string, unknown>;
  value: unknown;
  /**
   * `commit: false` — a keystroke: paint the canvas, persist nothing.
   * `commit: true` — the value has settled.
   *
   * The parent writes the **whole row array** either way, which is why this
   * matters more here than for a scalar field: every keystroke used to rewrite the
   * array *and* the schema, synchronously, with no debounce at all. It was the
   * worst offender in the Sample panel. [ADR 0033].
   */
  onChange: (next: unknown, mode?: { commit?: boolean }) => void;
}> = ({ control, schema, value, onChange }) => {
  const Control = CONTROLS[control] ?? (TextControl as never);
  // The same classification `FieldRegistry` uses, from the same place.
  const immediate = commitOnFor(control) === "change";

  const typed = coerce(control, value);

  /**
   * A local draft, for the same reason `StyleManager/fields/field-value.tsx` keeps
   * one: with the write debounced, the input has to show what was typed rather
   * than what is stored, or every character would appear and then vanish.
   *
   * `null` means "not editing" — the stored value shows through. That distinction
   * is what lets an undo, or a row reorder, reach a cell nobody is typing in.
   */
  const [draft, setDraft] = useState<unknown>(null);
  const dirty = useRef(false);

  const { schedule, commit, cancel } = useWriteCadence<unknown>({
    immediate,
    onLive: (next) => onChange(next, { commit: false }),
    onCommit: (next) => {
      dirty.current = false;
      setDraft(null);
      onChange(next, { commit: true });
    },
  });

  // A cell that is not being edited follows the store. Guarded on `dirty` rather
  // than on a value comparison, because a live write makes the store agree with
  // the draft while the durable write is still owed — see `use-write-cadence.ts`.
  useEffect(() => {
    if (!dirty.current) setDraft(null);
  }, [value]);

  const handleChange = useCallback(
    (next: unknown) => {
      if (immediate) {
        cancel();
        dirty.current = false;
        setDraft(null);
        onChange(next, { commit: true });
        return;
      }
      dirty.current = true;
      setDraft(next);
      schedule(next);
    },
    [immediate, cancel, onChange, schedule],
  );

  const flush = useCallback(() => {
    if (dirty.current) commit(draft);
  }, [commit, draft]);

  return (
    <Control
      value={(draft === null ? typed : draft) as never}
      onChange={handleChange as never}
      schema={schema}
      onBlur={flush}
      onKeyDown={(event) => {
        if (event.key === "Enter") flush();
      }}
    />
  );
};

/** jsonb in, the control's own type out. */
const coerce = (control: ContentFieldControl, value: unknown): unknown => {
  if (control === "boolean") return value === true;
  if (control === "number") return typeof value === "number" ? value : "";
  return typeof value === "string" ? value : "";
};
