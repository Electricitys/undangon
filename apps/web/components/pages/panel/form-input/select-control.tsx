import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@repo/ui/components/ui/empty";
import { Spinner } from "@repo/ui/components/ui/spinner";
import { Options, type ResolvedOptions } from "./option-source";
import type { Choices } from "./types";

export type SelectControlProps = Choices & {
  value: string | number | null | undefined;
  onChange: (value: string) => void;
  /** Heading above the option list. */
  label?: string;
  placeholder?: string;
  disabled?: boolean;
};

export const SelectControl = ({
  value,
  onChange,
  label,
  placeholder,
  disabled,
  ...choices
}: SelectControlProps) => (
  <Options {...choices} selected={value ?? undefined}>
    {({ options, loading }) => (
      <SelectBody
        options={options}
        loading={loading}
        value={value}
        onChange={onChange}
        label={label}
        placeholder={placeholder}
        disabled={disabled}
      />
    )}
  </Options>
);

const SelectBody = ({
  options,
  loading,
  value,
  onChange,
  label,
  placeholder,
  disabled,
}: Pick<ResolvedOptions, "options" | "loading"> &
  Omit<SelectControlProps, "options" | "source">) => {
  // `value` is required rather than `defaultValue`: without it the trigger never
  // reflects a `form.reset(...)`, so every edit form silently showed an empty
  // dropdown over a real stored value.
  const current = value == null || value === "" ? "" : String(value);

  // Radix renders the trigger's text from the matching `SelectItem`, so a value
  // whose record is not in `options` reads as "nothing selected". That happens
  // routinely on the way in: the record lands before its option list does, and a
  // source keyed on something other than the id can't be back-filled by
  // `useSelect`'s `defaultValue` lookup either. Carrying the raw value as its own
  // item keeps the field honest until the real label arrives.
  const unmatched =
    current !== "" &&
    !options.some((option) => String(option.value) === current);

  return (
    <Select value={current} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="w-full">
        {loading && !current ? (
          <span className="flex items-center gap-2 text-muted-foreground">
            <Spinner className="size-4" />
            Loading…
          </span>
        ) : (
          <SelectValue placeholder={placeholder} />
        )}
      </SelectTrigger>
      <SelectContent>
        {options.length > 0 || unmatched ? (
          <SelectGroup>
            {label && <SelectLabel>{label}</SelectLabel>}
            {unmatched && (
              <SelectItem value={current}>
                {loading ? "Loading…" : current}
              </SelectItem>
            )}
            {options.map(({ label: optionLabel, value: optionValue }) => (
              <SelectItem key={optionValue} value={String(optionValue)}>
                {optionLabel}
              </SelectItem>
            ))}
          </SelectGroup>
        ) : (
          <SelectGroup>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{loading ? "Loading" : "Empty"}</EmptyTitle>
                <EmptyDescription>
                  {loading ? "Fetching options…" : "No data found"}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </SelectGroup>
        )}
      </SelectContent>
    </Select>
  );
};
