"use client";

import { FC, useCallback } from "react";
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
  /**
   * A repeater cannot be a column — one level of nesting only.
   *
   * ⚠️ The lookup below **does** fall back to `TextControl` for an unknown
   * control, so a legacy `repeater` column would get a text input and `coerce`
   * would hand it `""` — typing a string over a column declared as an array. The
   * guard is in `readSubFields`, which drops nested repeaters on read, so this
   * entry is unreachable in practice. Stated because the previous note claimed
   * there was "no sensible fallback" while one was three lines away.
   */
  repeater: undefined,
};

export const SampleControl: FC<{
  control: ContentFieldControl;
  schema?: Record<string, unknown>;
  value: unknown;
  /**
   * Writes the whole row array. Always a **commit** — see below.
   *
   * The `mode` argument is still threaded so the signature matches
   * `setSampleValue`'s and a future caller can opt into the live channel, but
   * every write from here is durable.
   */
  onChange: (next: unknown, mode?: { commit?: boolean }) => void;
}> = ({ control, schema, value, onChange }) => {
  const Control = CONTROLS[control] ?? (TextControl as never);

  /**
   * ## ⚠️ A cell commits on every change, and keeps no draft
   *
   * It briefly had both — a local draft and the live/commit cadence
   * `useRecordField` uses. That was wrong twice over, and the reason is worth
   * keeping because the same reasoning will come up again.
   *
   * **The cost it was avoiding no longer exists.** The draft was added when one
   * keystroke in the Sample panel cost 259 ms, and [ADR 0033] found *all* of that
   * in listeners calling `editor.getProjectData()`. With those gone, a cell's
   * durable write measures ~0.03 ms — and it costs **nothing** in undo, because
   * data-source writes are not on the undo stack at all (measured: five commits,
   * stack unchanged at 2). So the debounce was buying a saving that had already
   * been made elsewhere.
   *
   * **And it bought two bugs.** A cell is identified by *(row index, column)* —
   * rows have no stable id — so a pending write and a structural change to the
   * array are conflicting edits with no correct resolution. Reorder a row while a
   * colour slider was mid-drag (a picker never blurs, so nothing flushed) and the
   * queued value landed on the row that had moved into that index, destroying its
   * neighbour. Removing the row instead lost the edit entirely, because the
   * cadence hook cancels on unmount. Both were silent.
   *
   * Committing immediately removes the overlap by construction rather than
   * racing it. The two-channel split stays where it earns its keep: a *scalar*
   * record field, which writes one key rather than rewriting an array.
   */
  const handleChange = useCallback(
    (next: unknown) => onChange(next, { commit: true }),
    [onChange],
  );

  return (
    <Control
      value={coerce(control, value) as never}
      onChange={handleChange as never}
      schema={schema}
    />
  );
};

/** jsonb in, the control's own type out. */
const coerce = (control: ContentFieldControl, value: unknown): unknown => {
  if (control === "boolean") return value === true;
  if (control === "number") return typeof value === "number" ? value : "";
  return typeof value === "string" ? value : "";
};
