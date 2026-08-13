import { FC } from "react";
import { DataRecord } from "grapesjs";
import {
  ContentFieldControl,
  contentFieldControl,
  inferContentFieldControl,
} from "../../../../content-fields";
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
} from "./controls";
import { recordBound } from "./record-bound";
import { RepeaterField } from "./repeater-field";

export type DataRecordFieldBaseType = {
  record: DataRecord;
  name: string;
  /** The field's schema entry, for placeholder/options metadata. */
  schema?: Record<string, unknown>;
};

/**
 * One renderer per editable control. Keyed by **control**, not by GrapesJS
 * `type` — the previous registry mixed the two (`text | image | color`), so
 * `string` and `number` had no entry and both silently fell back to a text
 * input. `text` remains the fallback, but nothing legitimate needs it now.
 *
 * Each entry is a value-based widget from `controls.tsx` wrapped in the one
 * record binding (`record-bound.tsx`). The same widgets are driven directly, with
 * no record, by the Content Fields *Sample* row editor — a repeatable field's
 * columns live inside an array element, which `useRecordField` has no way to
 * address. Add a control in `controls.tsx`, register it here, and both surfaces
 * get it.
 */
export const FieldRegistry: Record<
  ContentFieldControl,
  FC<DataRecordFieldBaseType>
> = {
  text: recordBound(TextControl),
  textarea: recordBound(TextareaControl),
  url: recordBound(UrlControl),
  number: recordBound(NumberControl, { empty: "" }),
  image: recordBound(ImageControl),
  color: recordBound(ColorControl),
  boolean: recordBound(BooleanControl, { empty: false, debounceMs: 0 }),
  date: recordBound(DateControl),
  datetime: recordBound(DateTimeControl),
  select: recordBound(SelectControl),
  // The one entry that is not a bound control: an array has no single input, and
  // rows are edited in the Content Fields panel. See `repeater-field.tsx`.
  repeater: RepeaterField,
};

/** Renderer for a schema entry, tolerating legacy and unknown shapes. */
export const fieldRendererFor = (
  schema: Record<string, unknown> | undefined,
): FC<DataRecordFieldBaseType> => {
  const control = contentFieldControl(inferContentFieldControl(schema ?? {}));
  return FieldRegistry[control.value] ?? FieldRegistry.text;
};
