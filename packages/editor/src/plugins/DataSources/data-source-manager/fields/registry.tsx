import { FC } from "react";
import { DataRecord } from "grapesjs";
import {
  ContentFieldControl,
  contentFieldControl,
  inferContentFieldControl,
} from "../../../../content-fields";
import { TextField, TextareaField, UrlField } from "./text-field";
import { NumberField } from "./number-field";
import { ImageField } from "./image-field";
import { ColorField } from "./color-field";
import {
  BooleanField,
  DateField,
  DateTimeField,
  SelectField,
} from "./choice-field";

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
 */
export const FieldRegistry: Record<
  ContentFieldControl,
  FC<DataRecordFieldBaseType>
> = {
  text: TextField,
  textarea: TextareaField,
  url: UrlField,
  number: NumberField,
  image: ImageField,
  color: ColorField,
  boolean: BooleanField,
  date: DateField,
  datetime: DateTimeField,
  select: SelectField,
};

/** Renderer for a schema entry, tolerating legacy and unknown shapes. */
export const fieldRendererFor = (
  schema: Record<string, unknown> | undefined,
): FC<DataRecordFieldBaseType> => {
  const control = contentFieldControl(inferContentFieldControl(schema ?? {}));
  return FieldRegistry[control.value] ?? TextField;
};
