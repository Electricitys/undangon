import { Control, FieldPath, FieldValues } from "react-hook-form";
import type { ContentSubFieldDef } from "@repo/editor/content-fields";
import type {
  BaseRecord,
  CrudFilter,
  CrudSort,
  MetaQuery,
} from "@refinedev/core";

export type Option = {
  label: string;
  value: string | number;
};

/**
 * Where a choice list comes from when the API owns it, rather than a closed
 * enum the client already knows (those stay literal `options`, see
 * `components/constants.ts`).
 *
 * The point is that a call site never hand-rolls `useList` + `.map()` + a
 * `loading` prop again: hand `FormInput` a `source` and it runs the query,
 * shows its own busy state, and resolves the stored value even when the record
 * behind it is not on the fetched page.
 */
export type OptionSource<TItem extends BaseRecord = BaseRecord> = {
  resource: string;
  /** Field used for the visible text, or a builder. Refine's default: `"title"`. */
  optionLabel?: (keyof TItem & string) | ((item: TItem) => string);
  /** Field stored as the form value. Refine's default: `"id"`. */
  optionValue?: (keyof TItem & string) | ((item: TItem) => string);
  filters?: CrudFilter[];
  sorters?: CrudSort[];
  /** Passed to the data provider — use it to project columns. */
  meta?: MetaQuery;
  /** @default 100 */
  pageSize?: number;
  /** Refetch with a server-side filter as the user types. Off by default. */
  searchable?: boolean;
};

/**
 * Static or fetched, never both and never neither — the `never` members are
 * what make TypeScript reject a call site that passes the wrong pair.
 */
export type Choices<TItem extends BaseRecord = BaseRecord> =
  | { options: Option[]; source?: never }
  | { options?: never; source: OptionSource<TItem> };

export type GeneralFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = {
  type: string;
  className?: string;
  label: string;
  helperText?: string;
  description?: string;
  name: TName;
  readOnly?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Renders the label's `*`. Enforcement belongs to the resolver, not here. */
  required?: boolean;
  // defaultValue?: string;
  placeholder?: string;
  // onChange?: (value: string | number) => void;
  // value: string;
  /**
   * The middle slot is react-hook-form's `TContext`, not a field name — it used
   * to be passed `TName`, which only ever type-checked because a bare
   * `useForm<T>()` leaves the context `any`. `FormInput` never reads the
   * context, so it stays deliberately open: an adapter that pins it (as
   * `@refinedev/react-hook-form` does, to `{}`) is still a valid control.
   */
  control: Control<TFieldValues, any, TTransformedValues>;
};
export type InputFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "input";
};
export type TextareaFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "textarea";
};
export type SelectFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "select";
} & Choices;
export type RadioFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "radio";
} & Choices;
export type FileFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "file";
};
export type TagsFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "tags";
} & Choices;
export type NumberFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "number";
};
export type DateFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "date" | "datetime";
};
export type ColorFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "color";
};
export type SwitchFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "switch";
};
/**
 * Picks an image through the full asset library (browse + upload), storing its
 * URL. Prefer this over `image`, which can only choose from a preloaded list.
 */
export type AssetFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "asset";
};
/** Selects an existing media URL. `options` are the user's library entries. */
export type ImageFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "image";
  options: Option[];
};

/**
 * A repeatable list: N rows, each a small form over `fields`.
 *
 * The odd one out in this union, and knowingly so — every other member is one
 * controlled input over one scalar, while this owns an array and renders a
 * `<FormInput>` per column per row. `form-input/index.tsx` therefore dispatches
 * it *before* the `FormField`/`FormControl` wrapper the others share.
 */
export type RepeaterFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  type: "repeater";
  fields: ContentSubFieldDef[];
  /** Singular noun for the add button and row headings. Defaults to "Item". */
  itemLabel?: string;
  minItems?: number;
  maxItems?: number;
};

/**
 * The union flattened into one optional-everything shape, for `FormInput`'s
 * dispatcher only. It reads members that exist on some variants and not others,
 * and a single cast here beats a `props as XFormInput` in every `case`.
 */
export type AnyFormInput<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> = GeneralFormInput<TFieldValues, TName, TTransformedValues> & {
  options?: Option[];
  source?: OptionSource;
};

export type FormInputProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
  TTransformedValues = TFieldValues,
> =
  | GeneralFormInput<TFieldValues, TName, TTransformedValues>
  | InputFormInput<TFieldValues, TName, TTransformedValues>
  | TextareaFormInput<TFieldValues, TName, TTransformedValues>
  | SelectFormInput<TFieldValues, TName, TTransformedValues>
  | RadioFormInput<TFieldValues, TName, TTransformedValues>
  | TagsFormInput<TFieldValues, TName, TTransformedValues>
  | FileFormInput<TFieldValues, TName, TTransformedValues>
  | NumberFormInput<TFieldValues, TName, TTransformedValues>
  | DateFormInput<TFieldValues, TName, TTransformedValues>
  | ColorFormInput<TFieldValues, TName, TTransformedValues>
  | SwitchFormInput<TFieldValues, TName, TTransformedValues>
  | AssetFormInput<TFieldValues, TName, TTransformedValues>
  | ImageFormInput<TFieldValues, TName, TTransformedValues>
  | RepeaterFormInput<TFieldValues, TName, TTransformedValues>;
