"use client";

import { FC } from "react";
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
  // A repeater cannot be a column — one level of nesting only — so there is
  // nothing to render and no sensible fallback.
  repeater: undefined,
};

export const SampleControl: FC<{
  control: ContentFieldControl;
  schema?: Record<string, unknown>;
  value: unknown;
  onChange: (next: unknown) => void;
}> = ({ control, schema, value, onChange }) => {
  const Control = CONTROLS[control] ?? (TextControl as never);

  const typed =
    control === "boolean"
      ? value === true
      : control === "number"
        ? typeof value === "number"
          ? value
          : ""
        : typeof value === "string"
          ? value
          : "";

  return (
    <Control
      value={typed as never}
      onChange={onChange as never}
      schema={schema}
    />
  );
};
