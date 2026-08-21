/**
 * The field widgets, bound to a plain value rather than to a `DataRecord`.
 *
 * These exist because the same ten controls are needed in two different
 * bindings, and a second set would drift:
 *
 * - bound to a **record field** — the Data Sources record editor and the Content
 *   Fields *Sample* form. That binding lives in `record-bound.tsx`, which wraps
 *   each control below with {@link useRecordField}.
 * - bound to an **array element** — a repeatable field's rows, where the value is
 *   at `record.get('gallery')[i].caption` and there is no record field to address.
 *   `useRecordField` cannot reach it, so the row editor drives these controls
 *   directly.
 *
 * Splitting once means a control added here appears in both. Growing a separate
 * set for rows would mean every future control silently works in one place and
 * not the other — the failure being an input that is simply missing, which
 * nobody notices until a designer looks for it.
 *
 * The widget markup is unchanged from the record-bound versions these were
 * extracted from; only the source of `value`/`onChange` moved. Anything
 * type-preserving stays that way: {@link NumberControl} emits a real `number` and
 * {@link BooleanControl} a real `boolean`, because a bound value that arrives as
 * `"25"` or `"true"` breaks comparison and formatting downstream — and, in the
 * customer's form, fails validation outright.
 */

import { FC } from "react";
import { useEditorMaybe } from "@grapesjs/react";
import { Input } from "@repo/ui/components/ui/input";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { Switch } from "@repo/ui/components/ui/switch";
import { ImageIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  ColorPicker,
  ColorPickerAlpha,
  ColorPickerHue,
  ColorPickerPreview,
  ColorPickerSelection,
} from "@repo/ui/components/ui/shadcn-io/color-picker";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/ui/popover";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/ui/input-group";

/**
 * What every control takes.
 *
 * `schema` is the field's definition entry, read for presentation only
 * (`placeholder`, `options`) — never written.
 *
 * `onFocus`/`onBlur`/`onKeyDown` exist for the record binding, which uses them to
 * suppress inbound syncs while the designer is typing and to decide when the value
 * has settled enough to be written durably ([ADR 0033]). A row editor can ignore
 * them — but a control that renders a **text input and does not spread them** opts
 * itself out of commit-on-blur, and its edits will only land on the idle timer. If
 * you add a control, spread them.
 */
export type ValueControlProps<T> = {
  value: T;
  onChange: (next: T) => void;
  schema?: Record<string, unknown>;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (event: { key: string }) => void;
};

const placeholderOf = (schema: Record<string, unknown> | undefined, fallback: string) =>
  (schema?.placeholder as string) || fallback;

export const TextControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  schema,
  ...focus
}) => (
  <Input
    // The placeholder used to be the field's own value, which meant it could
    // never actually be seen. Use the designer's placeholder instead.
    placeholder={placeholderOf(schema, "Enter value...")}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    {...focus}
  />
);

export const TextareaControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  schema,
  ...focus
}) => (
  <Textarea
    rows={3}
    className="min-w-56"
    placeholder={placeholderOf(schema, "Enter value...")}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    {...focus}
  />
);

export const UrlControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  schema,
  ...focus
}) => (
  <Input
    type="url"
    inputMode="url"
    placeholder={placeholderOf(schema, "https://…")}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    {...focus}
  />
);

/**
 * A `number` field used to fall through to the text renderer, because the
 * registry had no `number` entry — so numeric fields stored strings.
 */
export const NumberControl: FC<ValueControlProps<number | "">> = ({
  value,
  onChange,
  schema,
  ...focus
}) => (
  <Input
    type="number"
    placeholder={placeholderOf(schema, "0")}
    value={value === "" ? "" : String(value)}
    // Store a real number, not the input's string, so bound values compare and
    // format as numbers downstream.
    onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
    {...focus}
  />
);

/** Stores a real boolean, so bound values are truthy/falsy rather than `"true"`. */
export const BooleanControl: FC<ValueControlProps<boolean>> = ({
  value,
  onChange,
}) => (
  <div className="flex h-9 items-center">
    <Switch checked={!!value} onCheckedChange={(v) => onChange(v)} />
  </div>
);

export const DateControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  ...focus
}) => (
  <Input
    type="date"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    {...focus}
  />
);

export const DateTimeControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  ...focus
}) => (
  <Input
    type="datetime-local"
    value={value}
    onChange={(e) => onChange(e.target.value)}
    {...focus}
  />
);

/**
 * Choices come from the field's own schema (`options`). With none declared this
 * degrades to a free-text input rather than an unusable empty dropdown.
 */
export const SelectControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  schema,
  ...focus
}) => {
  const options = Array.isArray(schema?.options)
    ? (schema.options as unknown[]).filter(
        (o): o is string => typeof o === "string",
      )
    : [];

  if (options.length === 0) {
    return (
      <Input
        placeholder="No choices defined — edit the field to add some"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...focus}
      />
    );
  }

  return (
    /**
     * ⚠️ `onBlur` on the trigger, because the focus props have nowhere else to go.
     *
     * A Radix `Select` renders no text input, so the `...focus` spread the
     * fallback `<Input>` above receives had no home here — and `commitOnFor`
     * classes `select` as `"blur"`. So a dropdown pick relied *entirely* on the
     * 1200 ms idle timer, and picking an option then immediately switching panels
     * lost the stored default. Wiring the trigger's blur gives it the same commit
     * point every other typed control has.
     */
    <Select value={value} onValueChange={(v) => onChange(v)}>
      <SelectTrigger className="w-full" {...focus}>
        <SelectValue placeholder="Choose…" />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

export const ColorControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  schema,
  ...focus
}) => (
  <ColorPicker value={value} onChange={(e) => onChange(e.toString())}>
    <Popover>
      <InputGroup>
        <InputGroupInput
          onChange={(e) => onChange(e.target.value)}
          value={value}
          // Was `record.get("placeholder")`, which read a *record field* named
          // "placeholder" rather than this field's schema metadata.
          placeholder={placeholderOf(schema, "none")}
          {...focus}
        />
        <PopoverTrigger asChild={true}>
          <InputGroupAddon align="inline-end">
            <InputGroupButton>
              <ColorPickerPreview />
            </InputGroupButton>
          </InputGroupAddon>
        </PopoverTrigger>
        <PopoverContent className="flex flex-col gap-2 p-2">
          <ColorPickerSelection className="h-20" />
          <div className="flex items-center gap-4">
            <ColorPickerPreview className="size-6" />
            <div className="grid grow gap-1">
              <ColorPickerHue />
              <ColorPickerAlpha />
            </div>
          </div>
        </PopoverContent>
      </InputGroup>
    </Popover>
  </ColorPicker>
);

/**
 * Picks an image URL, through the editor's own Asset Manager.
 *
 * `apps/web` replaces that manager with the full asset library (browse, upload,
 * team and platform scopes), so this one call gets a designer the real picker
 * without this package knowing anything about it.
 */
export const ImageControl: FC<ValueControlProps<string>> = ({
  value,
  onChange,
  ...focus
}) => {
  const editor = useEditorMaybe();

  const handleOpenAssets = () => {
    editor?.AssetManager.open({
      select(asset, complete) {
        onChange(asset.getSrc());
        if (complete) editor.AssetManager.close();
      },
    });
  };

  return (
    <InputGroup>
      <InputGroupInput
        placeholder="Image URL"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...focus}
      />
      <InputGroupButton onClick={handleOpenAssets} title="Choose from assets">
        <ImageIcon size={14} />
      </InputGroupButton>
    </InputGroup>
  );
};
